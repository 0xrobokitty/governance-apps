"use client";

import { GovernanceDirectory } from "./_shared/GovernanceDirectory";
import { governanceDirectory } from "./_shared/directory";
import { homeCopy } from "./messages";
import { ConnectButton } from "@/web3/wallet-ui";
import { useHostname } from "@/lib/hooks/useHostname";

export default function Home() {
  const groups = governanceDirectory(useHostname());

  return (
    <div className="container mx-auto max-w-5xl px-4 py-8 md:px-6 md:py-14">
      <h1 className="text-3xl font-semibold tracking-tight md:text-4xl">{homeCopy.title}</h1>
      <p className="mt-2 text-pretty text-text-secondary">{homeCopy.description}</p>
      <div className="mt-4 md:hidden"><ConnectButton /></div>
      <GovernanceDirectory groups={groups} />
    </div>
  );
}
