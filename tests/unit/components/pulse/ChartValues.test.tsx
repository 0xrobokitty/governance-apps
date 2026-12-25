import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ChartValues } from "@/app/pulse/ChartValues";

describe("chart table", () => {
  it("shows measured zero, a missing day and the individual stacked components", async () => {
    render(<ChartValues title="Components" dates={["2026-11-01", "2026-11-02", "2026-11-03"]}
      series={[
        { label: "Daily", color: "blue", values: [0, null, 5] },
        { label: "Component", color: "red", values: [4, null, 9], floor: [0, null, 5] },
      ]} format={String} />);
    expect(screen.queryByRole("table")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /View data/ }));
    const rows = within(await screen.findByRole("table")).getAllByRole("row");
    expect(within(rows[1]).getByRole("rowheader")).toHaveTextContent("3 Nov 2026");
    expect(within(rows[1]).getAllByRole("cell")[1]).toHaveTextContent("4");
    expect(within(rows[2]).getAllByText("No observation")).toHaveLength(2);
    expect(within(rows[3]).getByText("0")).toBeVisible();
  });
});
