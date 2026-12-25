export const appCopy = {
  nav: {
    items: [{ label: "stYFI", href: "/styfi", variant: "primary" as const }],
  },
  header: {
    epoch: {
      label: "Epoch",
      withNumber: (epoch: number | string) => `Epoch ${epoch}`,
      remainingSuffix: "remaining",
      fallbackRemaining: "--",
    },
  },
} as const;

export const crossAppNudgeCopy = {
  shared: {
    cta: {
      toVeyfi: "Manage locks and tokens",
      toStyfi: "Compare staking options",
    },
  },
  styfiPage: {
    migration: {
      title: "Legacy veYFI lock detected",
      body: (legacyAmount: string) =>
        `${legacyAmount} veYFI is eligible for migration. Migrate and earn boosted rewards.`,
    },
    unstakedLlyfi: {
      title: "Locker tokens in your wallet",
      body: (tokenList: string) => `In wallet: ${tokenList}. Stake to earn rewards.`,
      fallback: "Stake your liquid locker positions to earn rewards.",
    },
  },
  veyfiPage: {
    unstakedYfi: {
      title: "YFI available to stake",
      body: (yfiAmount: string) =>
        `${yfiAmount} YFI in your wallet. Stake with stYFIx to delegate voting to YBC, or choose stYFI to vote yourself.`,
    },
  },
} as const;
