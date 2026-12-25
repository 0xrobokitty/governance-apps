"use client";

import { useState } from "react";
import { LlyfiTokenState } from "@/lib/clients/veyfi";
import { Tabs } from "@/components/ui/Tabs";
import { veyfiCopy as copy } from "../messages";
import { LlyfiStakeTab } from "./tabs/LlyfiStakeTab";
import { LlyfiUnstakeTab } from "./tabs/LlyfiUnstakeTab";
import { LlyfiTradeTab } from "./tabs/LlyfiTradeTab";
import { LlyfiInfoTab } from "./tabs/LlyfiInfoTab";
import { ReadyBadge, StreamingBadge } from "@/components/domain/Badges";
import { useEpochCountdown } from "@/lib/hooks/useEpochCountdown";

type TabId = "stake" | "unstake" | "trade" | "info";

export function LlyfiRowCockpit({ token }: { token: LlyfiTokenState }) {
  const [activeTab, setActiveTab] = useState<TabId>(token.cooldownBalance > 0n ? "unstake" : "stake");
  const tradeEnabled = token.redemption.enabled;
  const tradeUnavailableTooltip = (
    <span className="block max-w-[240px] text-left text-neutral-700">
      {copy.manage.cockpit.tabs.tradeUnavailableTooltip}
    </span>
  );

  const hasStreaming = token.cooldownBalance > 0n;
  const { isComplete } = useEpochCountdown(token.cooldown?.endsAt);

  let unstakeBadge = null;
  if (hasStreaming) {
    unstakeBadge = isComplete ? (
      <ReadyBadge className="text-disco-600" />
    ) : (
      <StreamingBadge className="text-disco-600" />
    );
  }

  return (
    <div className="min-w-0 space-y-4">
      <Tabs
        activeTab={activeTab}
        onChange={(id) => setActiveTab(id as TabId)}
        variant="line"
        className="flex-wrap gap-x-4 gap-y-0"
        aria-label={token.name}
        tabs={[
          { id: "stake", label: copy.manage.cockpit.tabs.stake },
          {
            id: "unstake",
            label: copy.manage.cockpit.tabs.unstake,
            badge: unstakeBadge,
          },
          {
            id: "trade",
            label: copy.manage.cockpit.tabs.trade,
            disabled: !tradeEnabled,
            tooltip: !tradeEnabled ? tradeUnavailableTooltip : undefined,
            tooltipSide: "bottom",
          },
          {
            id: "info",
            label: copy.manage.cockpit.tabs.info,
          },
        ]}
      />

      {!tradeEnabled && <p className="text-sm text-neutral-600">{copy.manage.row.unavailable}</p>}
      <div>
        {activeTab === "stake" && <LlyfiStakeTab token={token} />}
        {activeTab === "unstake" && <LlyfiUnstakeTab token={token} />}
        {activeTab === "trade" && <LlyfiTradeTab token={token} />}
        {activeTab === "info" && <LlyfiInfoTab token={token} />}
      </div>
    </div>
  );
}
