import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  YbcPageClient,
  YbcPageContent,
  YbcPageErrorState,
  YbcPageLoadingState,
} from "@/app/ybc/YbcPageClient";
import {
  YBC_MEMBER_ALIASES_STORAGE_KEY,
  YBC_MEMBER_ALIASES_VERSION,
} from "@/app/ybc/memberAliases";
import { ybcCopy } from "@/app/ybc/messages";
import {
  createMockYbcClient,
  type YbcPrototypeScenarioId,
} from "@/lib/clients/ybc";
import { resetYbcMockStore } from "@/lib/clients/ybc/store";
import { renderWithProviders } from "@/tests/test-utils";

async function getScenarioData(scenarioId: YbcPrototypeScenarioId) {
  const client = createMockYbcClient({ latencyMs: 0 });
  const state = await client.getPageState({ scenarioId });
  return state.data;
}

function installHashScrollMock() {
  const scrollIntoView = vi.fn();
  const originalScrollIntoView = HTMLElement.prototype.scrollIntoView;
  const originalRequestAnimationFrame = window.requestAnimationFrame;

  Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
    configurable: true,
    value: scrollIntoView,
  });
  window.requestAnimationFrame = ((callback: FrameRequestCallback) =>
    window.setTimeout(() => callback(performance.now()), 0)) as typeof window.requestAnimationFrame;

  return {
    scrollIntoView,
    restore: () => {
      if (originalScrollIntoView) {
        Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
          configurable: true,
          value: originalScrollIntoView,
        });
      } else {
        Reflect.deleteProperty(HTMLElement.prototype, "scrollIntoView");
      }
      window.requestAnimationFrame = originalRequestAnimationFrame;
    },
  };
}

async function dispatchYbcHash(hash: string, scrollIntoView: ReturnType<typeof vi.fn>) {
  scrollIntoView.mockClear();

  act(() => {
    window.history.replaceState(null, "", `/ybc#${hash}`);
    window.dispatchEvent(new Event("hashchange"));
  });

  await waitFor(() => {
    expect(scrollIntoView).toHaveBeenCalled();
  });
}

describe("YbcPageClient", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", "/");
    window.localStorage.clear();
    resetYbcMockStore({ scenarioId: "observer" });
  });

  it("renders the loading state while the mock overview is resolving", () => {
    render(<YbcPageLoadingState />);

    expect(screen.getByText(ybcCopy.page.loadingTitle)).toBeInTheDocument();
    expect(screen.getByText(ybcCopy.page.loadingBody)).toBeInTheDocument();
  });

  it("renders an explicit error state when the mock state cannot be loaded", () => {
    const onRetry = vi.fn();
    render(<YbcPageErrorState onRetry={onRetry} />);

    expect(screen.getByText(ybcCopy.page.errorTitle)).toBeInTheDocument();
    expect(screen.getByText(ybcCopy.page.errorBody)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: ybcCopy.page.retryCta }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it("separates personal and pooled DAO power without an observer card", async () => {
    const data = await getScenarioData("observer");
    render(<YbcPageContent data={data} />);
    expect(screen.getByRole("heading", { name: ybcCopy.app.displayLabel, level: 1 })).toBeVisible();
    expect(screen.getByRole("button", { name: "About observer access" })).toBeVisible();
    expect(screen.getByText("16,180")).toBeVisible();
    expect(screen.getByText("40.45%")).toBeVisible();
    expect(screen.getByText("40,000")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: ybcCopy.overview.barLabel }));
    expect(screen.getByText(/6,180 · 15.45%/)).toBeVisible();
    expect(screen.getByText(/10,000 · 25%/)).toBeVisible();
    expect(screen.queryByRole("heading", { name: "Observer view" })).not.toBeInTheDocument();
    expect(screen.getByRole("tabpanel", { name: "Proposals" })).toBeVisible();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Members" }));
    expect(screen.getByRole("table", { name: "Members" })).toBeVisible();
    expect(screen.queryByRole("article")).not.toBeInTheDocument();
  });

  it("opens and focuses a proposal from a Telegram deep link", async () => {
    const data = await getScenarioData("observer");
    const proposal = data.proposals.items.at(-1)!;
    const proposalNumber = proposal.id.replace(/^YBC-/, "");
    const { scrollIntoView, restore } = installHashScrollMock();
    window.history.replaceState(null, "", `/ybc?proposal=${proposalNumber}#proposals`);

    try {
      const { container, rerender } = render(<YbcPageContent data={data} />);
      const card = container.querySelector(`#ybc-proposal-${proposal.id}`);
      expect(card).toHaveAttribute("data-focused", "true");
      expect(card?.querySelector("details")).toHaveAttribute("open");
      await waitFor(() => expect(scrollIntoView).toHaveBeenCalled());
      scrollIntoView.mockClear();
      const proposals = { ...data.proposals, items: data.proposals.items.map(item => ({ ...item })) };
      rerender(<YbcPageContent data={{ ...data, proposals }} />);
      await act(async () => { await new Promise(resolve => requestAnimationFrame(resolve)); });
      expect(scrollIntoView).not.toHaveBeenCalled();
    } finally {
      restore();
    }
  });

  it("removes an invalid proposal deep link without losing the section hash", async () => {
    const data = await getScenarioData("observer");
    window.history.replaceState(null, "", "/ybc?proposal=999999#proposals");

    render(<YbcPageContent data={data} />);

    await waitFor(() => {
      expect(window.location.search).toBe("");
      expect(window.location.hash).toBe("#proposals");
    });
  });

  it("falls invalid proposal links back to the proposals section", async () => {
    const data = await getScenarioData("observer");
    window.history.replaceState(null, "", "/ybc?keep=yes&proposal=invalid#overview");

    render(<YbcPageContent data={data} />);

    await waitFor(() => {
      expect(window.location.search).toBe("?keep=yes");
      expect(window.location.hash).toBe("#proposals");
    });
  });

  it("edits local member names without hiding the canonical address", async () => {
    const user = userEvent.setup();
    const data = await getScenarioData("observer");
    const member = data.roster.members[0]!;

    render(<YbcPageContent data={data} />);
    fireEvent.click(screen.getByRole("tab", { name: "Members" }));

    expect(screen.queryByText("ENS", { exact: true })).not.toBeInTheDocument();
    expect(
      screen.queryByText("Generated", { exact: true })
    ).not.toBeInTheDocument();

    const editButton = screen
      .getAllByRole("button", { name: /^Edit name:/i })
      .find((button) => button.closest("tr"))!;
    const memberRow = editButton.closest("tr")!;
    const originalEditButtonName = editButton.getAttribute("aria-label")!;
    const addressLinkName =
      `View Ethereum address ${member.address} on Etherscan`;

    expect(editButton).toHaveClass("group/name");
    expect(editButton).toHaveClass("min-h-10");
    expect(editButton).toHaveClass("min-w-10");
    expect(editButton).toHaveClass("font-bold");
    expect(editButton).toHaveAttribute("title", ybcCopy.members.alias.edit);
    const editIcon = editButton.querySelector("svg")!;
    expect(editIcon).not.toBeNull();
    expect(editIcon).toHaveClass(
      "text-text-tertiary",
      "opacity-0",
      "transition-opacity",
      "duration-150",
      "ease-out",
      "[@media(pointer:fine)]:group-hover/name:opacity-100",
      "group-focus-visible/name:opacity-100"
    );
    expect(editIcon).not.toHaveClass(
      "blur-[4px]",
      "scale-[0.25]",
      "transition-[filter,opacity,scale]"
    );
    expect(editButton).toHaveTextContent(
      originalEditButtonName.replace(`${ybcCopy.members.alias.edit}: `, "")
    );
    const addressLink = within(memberRow).getByRole("link", {
      name: addressLinkName,
    });
    expect(addressLink).toBeInTheDocument();
    expect(addressLink.parentElement?.parentElement).toBe(editButton.parentElement);
    expect(editButton.parentElement).toHaveClass("gap-x-2", "gap-y-0");

    await user.click(
      within(editButton).getByText(
        originalEditButtonName.replace(`${ybcCopy.members.alias.edit}: `, "")
      )
    );
    const input = within(memberRow).getByRole("textbox", {
      name: ybcCopy.members.alias.fieldLabel,
    }) as HTMLInputElement;

    expect(input).toHaveFocus();
    expect(input.selectionStart).toBe(0);
    expect(input.selectionEnd).toBe(input.value.length);
    expect(
      within(memberRow).getByRole("link", { name: addressLinkName })
    ).toBeInTheDocument();

    fireEvent.change(input, { target: { value: "Local Alice" } });
    fireEvent.click(
      within(memberRow).getByRole("button", {
        name: ybcCopy.members.alias.save,
      })
    );

    await waitFor(() => {
      expect(within(memberRow).getByText("Local Alice")).toBeInTheDocument();
      expect(
        within(memberRow).getByRole("button", {
          name: "Edit name: Local Alice",
        })
      ).toHaveFocus();
    });
    expect(
      within(memberRow).queryByText("Local", { exact: true })
    ).not.toBeInTheDocument();

    const storedAliases = JSON.parse(
      window.localStorage.getItem(YBC_MEMBER_ALIASES_STORAGE_KEY) ?? "null"
    ) as {
      aliases: Record<string, string>;
      version: number;
    };
    expect(storedAliases).toEqual({
      aliases: {
        [member.address.toLowerCase()]: "Local Alice",
      },
      version: YBC_MEMBER_ALIASES_VERSION,
    });

    const renamedEditButton = within(memberRow).getByRole("button", {
      name: "Edit name: Local Alice",
    });
    renamedEditButton.focus();
    await user.keyboard("{Enter}");
    fireEvent.click(
      within(memberRow).getByRole("button", {
        name: ybcCopy.members.alias.cancel,
      })
    );
    await waitFor(() => {
      expect(
        within(memberRow).getByRole("button", {
          name: "Edit name: Local Alice",
        })
      ).toHaveFocus();
    });

    within(memberRow)
      .getByRole("button", { name: "Edit name: Local Alice" })
      .focus();
    await user.keyboard(" ");
    fireEvent.keyDown(
      within(memberRow).getByRole("textbox", {
        name: ybcCopy.members.alias.fieldLabel,
      }),
      { key: "Escape" }
    );
    await waitFor(() => {
      expect(
        within(memberRow).getByRole("button", {
          name: "Edit name: Local Alice",
        })
      ).toHaveFocus();
    });

    fireEvent.click(
      within(memberRow).getByRole("button", {
        name: "Edit name: Local Alice",
      })
    );
    fireEvent.click(
      within(memberRow).getByRole("button", {
        name: ybcCopy.members.alias.reset,
      })
    );

    await waitFor(() => {
      expect(within(memberRow).queryByText("Local Alice")).not.toBeInTheDocument();
      expect(
        within(memberRow).getByRole("button", {
          name: originalEditButtonName,
        })
      ).toHaveFocus();
    });
    const resetAliases = JSON.parse(
      window.localStorage.getItem(YBC_MEMBER_ALIASES_STORAGE_KEY) ?? "null"
    ) as { aliases: Record<string, string> };
    expect(resetAliases.aliases[member.address.toLowerCase()]).toBeUndefined();
  });

  it("clears all browser-local member names", async () => {
    const data = await getScenarioData("observer");
    const member = data.roster.members[0]!;
    window.localStorage.setItem(
      YBC_MEMBER_ALIASES_STORAGE_KEY,
      JSON.stringify({
        version: YBC_MEMBER_ALIASES_VERSION,
        aliases: {
          [member.address.toLowerCase()]: "Local Alice",
        },
      })
    );

    render(<YbcPageContent data={data} />);
    fireEvent.click(screen.getByRole("tab", { name: "Members" }));

    const clearButton = await screen.findByRole("button", {
      name: ybcCopy.members.alias.clearAll,
    });
    expect(screen.getAllByText("Local Alice").length).toBeGreaterThan(0);

    fireEvent.click(clearButton);

    await waitFor(() => {
      expect(
        window.localStorage.getItem(YBC_MEMBER_ALIASES_STORAGE_KEY)
      ).toBeNull();
    });
    expect(screen.queryByText("Local Alice")).not.toBeInTheDocument();
  });

  it("keeps a visible-only alias consistent across viewer and proposal surfaces", async () => {
    const visibleOnlyAddress =
      "0x9999999999999999999999999999999999999999";
    const data = await getScenarioData("observer");
    data.me.address = visibleOnlyAddress;
    data.proposals.items[0]!.targetAccount = visibleOnlyAddress;
    expect(
      data.roster.members.some(
        (member) =>
          member.address.toLowerCase() === visibleOnlyAddress.toLowerCase()
      )
    ).toBe(false);
    window.localStorage.setItem(
      YBC_MEMBER_ALIASES_STORAGE_KEY,
      JSON.stringify({
        version: YBC_MEMBER_ALIASES_VERSION,
        aliases: {
          [visibleOnlyAddress]: "Proposal guest",
        },
      })
    );

    render(<YbcPageContent data={data} />);

    fireEvent.click(within(screen.getByRole("article", { name: /YBC-8/ })).getByText("Details"));
    await waitFor(() => {
      expect(screen.getByText("Proposal guest")).toBeInTheDocument();
    });
    expect(
      screen
        .getAllByRole("article")
        .some((article) => article.textContent?.includes("Proposal guest"))
    ).toBe(true);
    expect(
      screen.getAllByRole("link", {
        name:
          `View Ethereum address ${visibleOnlyAddress} on Etherscan`,
      }).length
    ).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText("Local", { exact: true })).not.toBeInTheDocument();
  });

  it("loads the saved YBC member view", async () => {
    const data = await getScenarioData("observer");
    window.localStorage.setItem("yearn.ybc.members.view", "visual");

    render(<YbcPageContent data={data} />);
    fireEvent.click(screen.getByRole("tab", { name: "Members" }));

    await waitFor(() => {
      expect(screen.queryByRole("table")).not.toBeInTheDocument();
    });
    expect(screen.getByRole("button", { name: "Distribution" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
  });

  it("keeps personal access compact and member activation in the member tab", async () => {
    const data = await getScenarioData("member-ramping");
    render(<YbcPageContent data={data} />);
    expect(screen.getByRole("button", { name: "About member access" })).toBeVisible();
    fireEvent.click(screen.getByRole("tab", { name: "Members" }));
    const row = screen.getByRole("table").querySelector('[data-member-address="' + data.me.address + '"]') as HTMLElement;
    expect(within(row).getByText("250")).toBeVisible();
    expect(within(row).getByText("→ 500")).toBeVisible();
    expect(within(row).getByText(ybcCopy.members.states.you)).toBeVisible();
    expect(within(row).queryByRole("progressbar")).not.toBeInTheDocument();
  });

  it("links straight to stYFI rewards across host surfaces", async () => {
    const data = await getScenarioData("member-matured");
    const { rerender } = render(<YbcPageContent data={data} hostname="app.dao-ops.com" />);
    fireEvent.click(screen.getByRole("tab", { name: "Rewards" }));
    expect(screen.getByRole("heading", { name: ybcCopy.rewardHandoff.title })).toBeVisible();
    expect(screen.getByRole("link", { name: ybcCopy.rewardHandoff.cta })).toHaveAttribute("href", "/styfi?focus=rewards");
    rerender(<YbcPageContent data={data} hostname="ybc-beta.dao-ops.com" />);
    expect(screen.getByRole("link", { name: ybcCopy.rewardHandoff.cta })).toHaveAttribute("href", "https://styfi-beta.dao-ops.com/?focus=rewards");
    rerender(<YbcPageContent data={data} hostname="ybc.yearn.fi" />);
    expect(screen.getByRole("link", { name: ybcCopy.rewardHandoff.cta })).toHaveAttribute("href", "https://styfi.yearn.fi/?focus=rewards");
    expect(screen.queryByText("Epoch 10")).not.toBeInTheDocument();
  });



  it("lets observers reach their shared rewards without claiming YBC membership", async () => {
    const data = await getScenarioData("observer");
    render(<YbcPageContent data={data} />);
    fireEvent.click(screen.getByRole("tab", { name: "Rewards" }));
    expect(screen.getByRole("link", { name: ybcCopy.rewardHandoff.cta })).toHaveAttribute("href", "/styfi?focus=rewards");
    expect(screen.queryByText("Claimable on shared route")).not.toBeInTheDocument();
  });

  it("renders the empty members state when no roster data is seeded", async () => {
    const data = await getScenarioData("empty");

    render(<YbcPageContent data={data} />);
    fireEvent.click(screen.getByRole("tab", { name: "Members" }));

    expect(screen.getByText(ybcCopy.members.states.emptyTitle)).toBeInTheDocument();
    expect(screen.getByText(ybcCopy.members.states.emptyBody)).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });



  it("keeps the operator panel hidden for non-operator perspectives", async () => {
    const data = await getScenarioData("observer");

    render(<YbcPageContent data={data} />);

    expect(
      screen.queryByText(ybcCopy.operatorPanel.operatorsTitle)
    ).not.toBeInTheDocument();
    expect(screen.queryByText("Mock MVP scope")).not.toBeInTheDocument();
  });

  it("preserves YBC member, proposal, and reward hash links", async () => {
    const hashScroll = installHashScrollMock();
    const data = await getScenarioData("observer");

    try {
      window.history.replaceState(null, "", "/ybc#members");
      render(<YbcPageContent data={data} />);

      expect(document.getElementById("members")).not.toBeNull();
      expect(
        screen.getByRole("heading", {
          name: ybcCopy.memberOverview.title,
          level: 2,
        })
      ).toBeInTheDocument();
      await waitFor(() => {
        expect(hashScroll.scrollIntoView).toHaveBeenCalled();
      });

      await dispatchYbcHash("proposals", hashScroll.scrollIntoView);
      expect(document.getElementById("proposals")).not.toBeNull();
      expect(
        screen.getByRole("heading", {
          name: ybcCopy.proposalBoard.title,
          level: 2,
        })
      ).toBeInTheDocument();

      await dispatchYbcHash("rewards", hashScroll.scrollIntoView);
      expect(document.getElementById("rewards")).not.toBeNull();
      expect(
        screen.getByRole("heading", {
          name: ybcCopy.rewardHandoff.title,
          level: 2,
        })
      ).toBeInTheDocument();
    } finally {
      hashScroll.restore();
    }
  });

  it("keeps the YBC admin hash scoped to operator viewers", async () => {
    const hashScroll = installHashScrollMock();
    const observerData = await getScenarioData("observer");

    try {
      window.history.replaceState(null, "", "/ybc#admin");
      render(<YbcPageContent data={observerData} />);

      await waitFor(() => {
        expect(screen.getByRole("heading", { name: ybcCopy.proposalBoard.title })).toBeInTheDocument();
      });
      expect(document.getElementById("admin")).toBeNull();
      expect(screen.queryByText(ybcCopy.operatorPanel.operatorsTitle)).not.toBeInTheDocument();
      expect(hashScroll.scrollIntoView).not.toHaveBeenCalled();
    } finally {
      hashScroll.restore();
    }
  });

  it("opens the YBC admin hash for operator viewers", async () => {
    const hashScroll = installHashScrollMock();
    const operatorData = await getScenarioData("operator-admin");

    try {
      window.history.replaceState(null, "", "/ybc#admin");
      render(<YbcPageContent data={operatorData} />);

      expect(document.getElementById("admin")).not.toBeNull();
      expect(
        await screen.findByText(ybcCopy.operatorPanel.operatorsTitle)
      ).toBeInTheDocument();
      await waitFor(() => {
        expect(hashScroll.scrollIntoView).toHaveBeenCalled();
      });
    } finally {
      hashScroll.restore();
    }
  });

  it("keeps results visible in compact rows and separates active proposals from history", async () => {
    const user = userEvent.setup();
    renderWithProviders(<YbcPageClient scenarioOverride="member-ramping" latencyMs={0} />);
    await screen.findByRole("heading", { name: ybcCopy.proposalBoard.title, level: 2 });
    const active = screen.getByRole("article", { name: /YBC-7/i });
    expect(active).not.toHaveAttribute("open");
    expect(within(active).getAllByText("55% Yea")[0]).toBeVisible();
    expect(within(active).getByText("You haven’t voted")).toBeVisible();
    expect(screen.queryByRole("article", { name: /YBC-4/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: ybcCopy.proposalBoard.newProposal }));
    expect(screen.getByRole("tab", { name: "Add member" })).toHaveAttribute("aria-selected", "true");
    await user.click(screen.getByRole("tab", { name: "Remove member" }));
    expect(screen.getByRole("button", { name: ybcCopy.proposalBoard.proposeExpulsionCta })).toBeVisible();

    await user.click(screen.getByRole("tab", { name: /History/ }));
    const expired = screen.getByRole("article", { name: /YBC-4/i });
    expect(expired).not.toHaveAttribute("open");
    await user.click(within(expired).getByText("Details"));
    expect(expired).toHaveAttribute("open");
    expect(within(expired).getByText(/Start a new proposal instead/i)).toBeVisible();
    expect(within(expired).queryByRole("button", { name: /Vote yea|Execute proposal/ })).not.toBeInTheDocument();
  });

  it("moves empty-board coverage into the debug panel", async () => {
    renderWithProviders(<YbcPageClient scenarioOverride="member-ramping" latencyMs={0} />);

    await screen.findByRole("button", {
      name: /debug/i,
    });

    fireEvent.click(screen.getByRole("button", { name: /debug/i }));
    fireEvent.click(screen.getByRole("button", { name: "Empty board" }));

    expect(screen.queryByRole("article")).not.toBeInTheDocument();
    expect(screen.getByText(ybcCopy.proposalBoard.emptyTitle)).toBeInTheDocument();
    expect(screen.getByText(ybcCopy.proposalBoard.emptyBody)).toBeInTheDocument();
    expect(screen.getByText(ybcCopy.proposalBoard.emptyHint)).toBeInTheDocument();
  });

  it("surfaces rejected proposal callbacks without an unhandled promise", async () => {
    const data = await getScenarioData("member-ramping");
    const createProposal = vi
      .fn()
      .mockRejectedValue(new Error("Proposal preparation failed."));
    render(
      <YbcPageContent
        data={data}
        createProposal={createProposal}
        proposalTargetRequired
      />
    );

    fireEvent.click(screen.getByRole("button", { name: ybcCopy.proposalBoard.newProposal }));
    fireEvent.change(
      screen.getByLabelText(ybcCopy.proposalBoard.targetLabel),
      {
        target: {
          value: "0x4444444444444444444444444444444444444444",
        },
      }
    );
    fireEvent.click(
      screen.getByRole("button", {
        name: ybcCopy.proposalBoard.proposeAdditionCta,
      })
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Proposal preparation failed."
    );
  });

  it("supports propose, retract, vote and execute with a persistent voting record", async () => {
    const user = userEvent.setup();
    renderWithProviders(<YbcPageClient scenarioOverride="member-ramping" latencyMs={0} />);
    await user.click(await screen.findByRole("button", { name: ybcCopy.proposalBoard.newProposal }));
    await user.click(screen.getByRole("button", { name: ybcCopy.proposalBoard.proposeAdditionCta }));
    expect(screen.getByRole("article", { name: /YBC-9/i })).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: /^All/ }));

    const discussion = screen.getByRole("article", { name: /YBC-8/i });
    await user.click(within(discussion).getByText("Details"));
    await user.click(within(discussion).getByRole("button", { name: "Retract proposal" }));
    expect(within(discussion).getAllByText("Retracted")[0]).toBeVisible();

    const voting = screen.getByRole("article", { name: /YBC-7/i });
    await user.click(within(voting).getByText("Details"));
    expect(within(voting).queryByText("No further actions are available.")).not.toBeInTheDocument();
    const review = within(voting).getByRole("button", { name: "Review vote" });
    expect(review).toBeDisabled();
    await user.click(within(voting).getByRole("radio", { name: "Nay" }));
    await user.click(review);
    const first = await screen.findByRole("dialog", { name: "Confirm your vote" });
    expect(within(first).getByText("Nay · Oppose this change")).toBeVisible();
    await user.click(within(first).getByRole("button", { name: "Change vote" }));
    expect(within(voting).getByText("You haven’t voted")).toBeVisible();
    await user.click(within(voting).getByRole("radio", { name: "Yea" }));
    await user.click(review);
    const confirmation = await screen.findByRole("dialog", { name: "Confirm your vote" });
    expect(within(confirmation).getByText("Yea · Support this change")).toBeVisible();
    await user.click(within(confirmation).getByRole("button", { name: "Vote yea" }));
    expect(within(voting).getByText("You voted yea")).toBeVisible();
    expect(within(voting).getByText(/Your yea vote is recorded/)).toBeVisible();
    expect(within(voting).queryByRole("button", { name: "Vote yea" })).not.toBeInTheDocument();
    expect(within(voting).getByRole("table", { name: "Voting record" })).toBeVisible();

    const ready = screen.getByRole("article", { name: /YBC-6/i });
    await user.click(within(ready).getByText("Details"));
    await user.click(within(ready).getByRole("button", { name: "Execute proposal" }));
    expect(within(ready).getAllByText("Executed").length).toBeGreaterThan(0);
  });

  it("moves operator coverage into the debug panel", async () => {
    renderWithProviders(<YbcPageClient scenarioOverride="observer" latencyMs={0} />);

    await screen.findByRole("button", {
      name: /debug/i,
    });

    fireEvent.click(screen.getByRole("button", { name: /debug/i }));
    fireEvent.click(screen.getAllByRole("button", { name: "Operator" })[0]);

    fireEvent.click(await screen.findByRole("tab", { name: "Operator" }));
    await screen.findByText(ybcCopy.operatorPanel.operationsTitle);

    expect(
      screen.queryByText(ybcCopy.operatorPanel.accessCard.title)
    ).not.toBeInTheDocument();
    expect(screen.getByText(ybcCopy.operatorPanel.operatorsTitle)).toBeInTheDocument();
    expect(screen.getByText(ybcCopy.operatorPanel.hooksTitle)).toBeInTheDocument();
    expect(
      screen.getByText(ybcCopy.operatorPanel.rewardStatus.funded)
    ).toBeInTheDocument();
    expect(screen.getAllByText("bobby-ybc.eth").length).toBeGreaterThan(0);
    expect(screen.getAllByText(ybcCopy.operatorPanel.roles.you).length).toBeGreaterThan(0);
    expect(
      screen.getAllByRole("link", {
        name:
          "View Ethereum address 0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb on Etherscan",
      }).length
    ).toBeGreaterThan(0);

    fireEvent.click(
      screen.getByRole("button", {
        name: ybcCopy.operatorPanel.operations.addMember.cta,
      })
    );

    expect(
      screen.getByRole("article", {
        name: /YBC-9/i,
      })
    ).toBeInTheDocument();
  });

  it("can seed the empty-board scenario with a new mock proposal", async () => {
    renderWithProviders(<YbcPageClient scenarioOverride="member-ramping" latencyMs={0} />);

    await screen.findByRole("button", {
      name: /debug/i,
    });

    fireEvent.click(screen.getByRole("button", { name: /debug/i }));
    fireEvent.click(screen.getByRole("button", { name: "Empty board" }));
    fireEvent.click(screen.getByRole("button", { name: ybcCopy.proposalBoard.newProposal }));
    fireEvent.click(
      screen.getByRole("button", {
        name: ybcCopy.proposalBoard.proposeAdditionCta,
      })
    );

    expect(
      screen.getByRole("article", {
        name: /YBC-1/i,
      })
    ).toBeInTheDocument();
  });
});
