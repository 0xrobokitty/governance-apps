"use client";

import { useIdentity } from "@/state/identity";
import { veyfiCopy as copy } from "../messages";
import { MigrationCard } from "./MigrationCard";
import { InventoryCard } from "./InventoryCard";
import { LlyfiTokenTable } from "./LlyfiTokenTable";
import { VeyfiRewardsCard } from "./VeyfiRewardsCard";

type VeyfiCockpitProps = {
  hostname?: string | null;
};

export function VeyfiCockpit({ hostname }: VeyfiCockpitProps) {
  const { address, isWrongNetwork } = useIdentity();
  return (
    <div key={address} className="space-y-6">
      {isWrongNetwork ? (
        <p role="status" className="text-sm text-amber-800">{copy.manage.row.network}</p>
      ) : address && <MigrationCard />}
      <LlyfiTokenTable />
      <VeyfiRewardsCard hostname={hostname} />
      <details className="group rounded-box border border-border bg-surface">
        <summary className="cursor-pointer px-4 py-3 font-semibold">{copy.inventory.title}</summary>
        <InventoryCard />
      </details>
    </div>
  );
}
