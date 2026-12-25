"use client";

import Link from "next/link";
import { veyfiCopy as copy } from "../messages";
import { resolveGovernanceAppPathHref } from "@/lib/governance-links";

type VeyfiRewardsCardProps = {
  hostname?: string | null;
};

export function VeyfiRewardsCard({ hostname }: VeyfiRewardsCardProps) {
  const styfiHref = resolveGovernanceAppPathHref("styfi", "/?focus=rewards", hostname);

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4">
      <p className="text-sm text-neutral-600">{copy.rewards.helper}</p>
      <Link href={styfiHref} className="py-3 text-sm font-semibold text-yearn-blue underline underline-offset-4">
        {copy.rewards.linkCta}
      </Link>
    </div>
  );
}
