export const homeCopy = {
  title: "Yearn governance",
  description: "Manage positions, vote on proposals and follow Yearn’s finances.",
} as const;

export const governanceShellCopy = {
  directory: {
    title: "Yearn DAO",
    navigationLabel: "Explore Yearn DAO",
    currentApp: "Current app",
    sourceLabel: "View source on GitHub",
    sourceHref: "https://github.com/yearn/governance-apps",
    sourceNote: "Open source. Built by Yearn contributors.",
    groups: [
      {
        title: "Positions",
        links: [
          { app: "styfi", path: "/", label: "Stake YFI", description: "Stake with stYFI or stYFIx and claim rewards" },
          { app: "veyfi", path: "/", label: "veYFI & Liquid Lockers", description: "Manage locks and trade locker tokens" },
          { app: "yeth", path: "/", label: "yETH recovery", description: "View your claim and compare exit options" },
        ],
      },
      {
        title: "DAO",
        links: [
          { app: "dao", path: "/", label: "Voting & Proposals", description: "Read, vote on or create DAO proposals" },
        ],
      },
      {
        title: "Contributors",
        links: [
          { app: "teams", path: "/", label: "Team Finances", description: "Review budgets, funding and bonuses" },
          { app: "ybc", path: "/", label: "Yearn Builder's Collective", description: "Check YBC voting power and membership proposals" },
        ],
      },
      {
        title: "Reports",
        links: [
          { app: "treasury", path: "/", label: "Treasury", description: "Explore assets, loans and spending" },
          { app: "pulse", path: "/", label: "Pulse", description: "Track protocol trends and data coverage" },
        ],
      },
    ],
  },
  voting: {
    title: "Voting is open",
    count: (count: number) => count === 1 ? "1 proposal awaits your vote." : `${count} proposals await your vote.`,
    closes: (remaining: string, multipleDeadlines: boolean) =>
      `${multipleDeadlines ? "Next vote closes" : "Closes"} in ${remaining}`,
    remaining: (seconds: number) => {
      const minutes = Math.max(1, Math.ceil(seconds / 60));
      if (minutes < 60) return `${minutes} ${minutes === 1 ? "minute" : "minutes"}`;
      const hours = Math.floor(minutes / 60);
      if (hours < 24) return `${hours} ${hours === 1 ? "hour" : "hours"}`;
      const days = Math.floor(hours / 24);
      return `${days} ${days === 1 ? "day" : "days"}`;
    },
    review: "Review proposals",
    dismiss: "Dismiss this voting period",
  },
} as const;
