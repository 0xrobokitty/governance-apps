const redemptionRequirementsTooltip =
  "Available once redemption requirements are met.";

export const veyfiCopy = {
  page: {
    title: "Locks and liquid lockers",
    description:
      "Manage your legacy veYFI boost, stake liquid lockers (LLYFI) for rewards, or redeem for YFI.",
    stats: {
      migrated: { label: "Migrated veYFI" },
      boost: { label: "Max Boost" },
      staked: { label: "LLYFI Staked" },
    },
    connectBanner: {
      title: "Wallet not connected",
      body: "Connect your wallet to manage your LLYFI positions.",
      cta: "Connect wallet",
    },
  },
  migration: {
    legacy: {
      title: "Your legacy lock",
      description: "Register your veYFI lock to earn staking rewards. The reward boost declines over time.",
      cta: "Review migration",
      confirm: "Migrate veYFI",
      terms: "Migration registers the lock with the reward distributor. It does not withdraw your YFI.",
      date: "Snapshot unlock date",
      unavailable: "This lock is not eligible for migration.",
    },
    boost: {
      title: "veYFI Boost Active",
      description:
        "Your lock is registered for rewards. The boost decreases towards 1×.",
      manageLink: "Manage legacy lock",
      stats: {
        unlockDate: "Unlock date",
        amount: "Lock amount",
        currentBoost: "Current Boost",
        effectiveApr: "Your Effective APR",
        effectiveAprEpoch1: "Next Epoch APR",
        baseApr: "Base stYFI APR",
        baseAprEpoch1: "Epoch 1 APR",
      },
      timeline: {
        start: "Max (2.0x)",
        end: "Min (1.0x)",
      },
    },
  },
  inventory: {
    title: "Protocol inventory and fees",
    subtitle:
      "Each trade also depends on the token’s remaining capacity and your wallet balance.",
    unavailableTooltip: redemptionRequirementsTooltip,
  },
  manage: {
    title: "Liquid lockers",
    columns: {
      asset: "Asset",
      backing: "YFI backing",
      ratio: "Staked ratio",
      apr: "Effective APR",
      aprEpoch1: "Next Epoch APR",
      deposits: "Your position",
    },
    unavailable: "Locker data unavailable. Refresh to try again.",
    loading: "Loading balances…",
    balanceError: "We couldn’t verify your balances. Refresh to try again.",
    row: {
      adjust: "Manage",
      collapse: "Close",
      details: "How the rate is calculated",
      active: "Active",
      unstaking: "Unstaking",
      ready: "Ready to withdraw",
      subset: "Included in unstaking",
      wallet: "In wallet",
      unknown: "Unavailable",
      stakeAmount: "Amount to stake",
      approval: "Approval allows this amount. Confirm the stake separately.",
      tradeApproval: "Approval allows this amount. Confirm the trade separately.",
      tradeAmount: (symbol: string) => `Amount to spend in ${symbol}`,
      tradeLimit: "Trade limit",
      maxTrade: "Max trade",
      insufficientInventory: "Insufficient protocol inventory",
      estimate: "Estimated output",
      tradeWarning: "No minimum output is set. The amount can change before execution.",
      tooSmall: "Amount is too small to receive any tokens.",
      network: "Switch to Ethereum Mainnet to manage your positions.",
      unavailable: "Trading is unavailable for this locker.",
      boostLabel: (val: string) => `${val} boost`,
      connectWalletLabel: "Connect wallet",
      wrongNetworkLabel: "Wrong network",
      boostedBaseLabel: (val: string) => `${val} Boosted Base`,
      tooltips: {
        supply: (staked: string, total: string) => `Total Supply: ${total}`,
        ratio:
          "Ratio of total supply that is currently staked. Lower ratio results in higher effective yield.",
        apr: {
          base: "Base stYFI APR",
          baseEpoch1: "Epoch 1 APR",
          boost: "veYFI Boost",
          boostedBase: "Boosted Base",
          ratio: "Staked Ratio",
          effective: "Effective APR",
          effectiveEpoch1: "Next Epoch APR",
        },
      },
    },
    cockpit: {
      tabs: {
        stake: "Stake",
        unstake: "Unstake",
        trade: "Trade",
        info: "Info",
        tradeUnavailableTooltip: redemptionRequirementsTooltip,
      },
    },
    trade: {
      mint: {
        label: "Mint (YFI → LLYFI)",
        description: "Convert YFI to LLYFI 1:1. No fee.",
        cta: "Mint LLYFI",
        insufficientYfi: "Insufficient YFI",
      },
      redeem: {
        label: "Redeem (LLYFI → YFI)",
        description: "Redeem LLYFI for YFI. Subject to caps and exit fee.",
        cta: "Redeem YFI",
        insufficientLlyfi: "Insufficient LLYFI",
        capExceeded: "Cap exceeded",
        feeNote: (fee: string) => `Includes ${fee} exit fee`,
      },
    },
  },
  rewards: {
    title: "Rewards",
    headline: "Claim your yvUSDC",
    amountLabel: "Total Claimable",
    linkCta: "View rewards in stYFI",
    claimCta: "Claim here",
    helper:
      "Claim rewards from all your governance positions together.",
    empty: "No rewards pending.",
  },
} as const;
