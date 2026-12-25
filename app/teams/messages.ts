import type { BadgeProps } from "@/components/ui/Badge";
import type {
  BucketStatus,
  BonusPeriodStatus,
  FundingApprovalStatus,
  PeriodFinalizationStatus,
  RevenueTokenAdminStatus,
  TeamBonusStatus,
  TeamLifecycleStatus,
  TeamFundingSummaryState,
  TeamMigrationReadiness,
  TeamReadOnlyReason,
  TeamsRegistryStatus,
  TeamsViewerRole,
} from "@/lib/clients/teams";

type StatusCopy = {
  label: string;
  variant: BadgeProps["variant"];
};

export const teamsCopy = {
  app: {
    slug: "teams",
    routeKey: "/teams",
    displayLabel: "Team Finances",
    betaHost: "teams-beta.dao-ops.com",
    productionHost: "teams.yearn.fi",
  },
  page: {
    title: "Team Finances",
    description:
      "Review each team's revenue, costs, funding, bonus, and status.",
    refreshing: "Refreshing Teams data",
    pendingTransaction: "Waiting for execution. Check the submission in your wallet before trying again.",
    staleBody: "Team finances may be out of date. Retry to check the latest balances and permissions.",
    lastUpdated: "Last updated",
    unavailableTitle: "Teams snapshot unavailable",
    unavailableBody:
      "No Teams data is shown because a canonical mainnet snapshot could not be verified.",
    retryCta: "Retry",
    retrying: "Retrying",
  },
  navigation: {
    directory: "Teams",
    workspace: "Team sections",
    hierarchy: "Teams hierarchy",
    verifying: "Permissions unverified",
    sections: { overview: "Overview", funding: "Funding", revenue: "Revenue", bonus: "Bonus" },
    admin: "Admin",
    backToDirectory: "All teams",
    selectTeamFirst: "Select a team from the directory first.",
  },
  stats: {
    currentPeriod: "Current period",
    activeTeams: "Active",
    retiringTeams: "Retiring",
    retiredTeams: "Retired",
    viewerRole: "Your role",
  },
  financialData: {
    unavailableValue: "--",
    unavailableTitle: "Financial data unavailable",
    unavailableBody:
      "Financial values are hidden until this data source declares its USD units. Team details and actions are still available.",
  },
  controls: {
    description:
      "Load known states and adjust the Teams runtime.",
    presetLabel: "Preset",
    viewerLabel: "Viewer",
    workspaceLabel: "Team",
    currentPeriodLabel: "Current period",
    scenarioLabel: "Presets",
    directoryOnly: "Directory only",
    surfaceLabel: "Route state",
    surfaceNames: {
      live: "Live",
      loading: "Loading",
      empty: "Empty",
    },
    scenarioNames: {
      "directory-observer": "Directory mix",
      "team-owner-funding": "Owner team",
      "bonus-available": "Single-team snapshot",
      "finance-operator-revenue": "Operator team",
      "retired-read-only": "Retired team",
      "operator-admin": "Operator/admin view",
    },
    customRuntime: "Custom runtime",
  },
  directory: {
    title: "Team Directory",
    description: "Compare registered teams by period or all-time totals.",
    loadingTitle: "Loading team directory",
    loadingBody: "Loading the current team list.",
    emptyTitle: "No teams available",
    emptyBody:
      "No teams are available in this view yet.",
    emptyHint: "No teams are available right now.",
    headers: {
      team: "Team",
      owner: "Owner",
      status: "Status",
      period: "Period",
      revenue: "Revenue",
      cost: "Cost",
      net: "Net",
    },
    scope: {
      label: "Budget period",
      current: "Current period",
      period: "Period history",
      lifetime: "All-time",
      periodSelect: "Period",
      unavailable: "No periods available",
      currentPeriodLabel: (period: number) => `Current period #${period}`,
      currentCompactLabel: (period: number) => `Current #${period}`,
      periodLabel: (period: number) => `Period #${period}`,
      periodCompactLabel: (period: number) => `Period #${period}`,
      missingPeriod: "No period data",
      missingPeriodValue: "--",
      lifetimeStrip: "All-time",
      scopedSummary: (scope: string) => `${scope} financials`,
    },
  },
  workspace: {
    title: "Team details",
    loadingTitle: "Loading team overview",
    loadingBody: "Loading team details.",
    emptyTitle: "No team selected",
    emptyBody:
      "Open a team from the directory to see its current and all-time totals.",
    noTeamsTitle: "No team available",
    noTeamsBody: "Team details appear here once a team is available.",
    cards: {
      current: "Current period",
      lifetime: "Lifetime",
      revenue: "Revenue",
      cost: "Cost",
    },
    financialHistory: {
      title: "Financial history",
      empty: "No period financials are available for this team yet.",
      currentBadge: "Current",
      headers: {
        period: "Period",
        dates: "Dates",
        revenue: "Revenue",
        cost: "Cost",
        net: "Profit / Loss",
      },
    },
    fields: {
      teamId: "Team ID",
      contract: "Contract",
      owner: "Owner",
      pendingOwner: "Pending owner",
      migration: "Migration readiness",
      successor: "Successor",
      retirement: "Retirement",
      viewer: "Viewer permissions",
    },
    ownership: {
      pendingTransfer: "Transfer pending to",
      pendingTransferHelp:
        "The current owner nominated this address. Ownership does not change until the transfer is accepted.",
    },
    actions: {
      title: "Actions",
      funding: "Funding approvals",
      revenue: "Revenue and deposits",
      bonus: "YFI bonus",
      ledger: "View revenue history",
      gross: (amount: string) => `${amount} before the YBC split`,
      claimable: (amount: string) => `${amount} claimable by the owner`,
      approvals: (count: number) => `${count} approvals with funding to claim`,
      returns: "Returns available for this period",
    },
  },
  bonus: {
    title: "Bonus",
    description:
      "Calculated YFI includes the YBC share. Claims require a funded bonus pool.",
    placeholders: {
      loading: "Loading bonus totals and period detail.",
      empty:
        "Bonus totals appear once a team is selected.",
      unselected:
        "Open a team from the directory to see its bonus.",
    },
    summary: {
      claimable: "Unclaimed bonus (gross)",
      periods: "Periods included",
      awaitingFinalization: "Awaiting finalization",
      noPendingFinalization: "None",
      },
    periodDetailSummary: "How this bonus was calculated",
    periodClaimable: "Unclaimed gross bonus",
    periodLabel: (period: number) => `Period ${period}`,
    periodCount: (count: number) =>
      `${count.toLocaleString("en-US")} ${count === 1 ? "period" : "periods"}`,
    recipient: "Recipient",
    estimatedRecipient: "Estimated to recipient",
    estimatedYbc: "Estimated YBC share",
    splitUnavailable: "The split is unavailable for one or more periods.",
    mathTrigger: "See calculation",
    math: {
      profit: "Team profit",
      adjustedPrice: "Adjusted price",
      bonusFactor: "Bonus factor",
      ybcSplit: "YBC split",
      yfiOutput: "Unclaimed gross YFI",
    },
    action: {
      claimCta: "Claim Bonus",
      stagedCta: "Claim staged",
      unverified: "Wait for Mainnet data to be verified before claiming.",
      unverifiedCta: "Claim paused",
      permissionCta: "Team owner required",
      pendingCta: "Waiting for finalization",
      claimedCta: "Already claimed",
      noneCta: "No bonus to claim",
      claimBody:
        "Review the claim for this team.",
      liveClaimBody:
        "The connected wallet will receive the bonus after the YBC split.",
      stagedBody:
        "The claim is ready for review.",
      permissionBody:
        "Only the eligible team owner can claim this bonus.",
      pendingBody:
        "The period must finalize before this bonus can be claimed.",
      claimedBody:
        "The latest finalized bonus has already been claimed.",
      noneBody:
        "There is no claimable bonus yet.",
    },
    noPeriods: "No bonus periods are available for this team.",
    statuses: {
      none: {
        label: "No bonus",
        variant: "neutral",
      },
      "pending-finalization": {
        label: "Pending finalization",
        variant: "warning",
      },
      claimable: {
        label: "Finalized",
        variant: "success",
      },
      claimed: {
        label: "Claimed",
        variant: "neutral",
      },
    } satisfies Record<TeamBonusStatus, StatusCopy>,
    periodStatuses: {
      "pending-finalization": {
        label: "Pending finalization",
        variant: "warning",
        body: "Excluded until the period is finalized.",
      },
      "finalized-claimable": {
        label: "Finalized",
        variant: "success",
        body: "Included in the gross bonus.",
      },
      "finalized-zero": {
        label: "Finalized to zero",
        variant: "neutral",
        body: "No bonus was earned this period.",
      },
      claimed: {
        label: "Claimed",
        variant: "neutral",
        body: "The team has claimed this period.",
      },
    } satisfies Record<BonusPeriodStatus, StatusCopy & { body: string }>,
  },
  lifecycle: {
    title: "Ownership and Status",
    description:
      "Check owner, retirement, migration, and successor state.",
    placeholders: {
      loading: "Loading owner, retirement, migration, and successor state.",
      empty:
        "Ownership and status details appear once a team is selected.",
      unselected:
        "Open a team from the directory to see owner and status details.",
    },
    atAGlance: "At a glance",
    activeWorkspace: "Active",
    successorNone: "No successor",
    unknownPeriod: "an upcoming period",
    fields: {
      owner: "Owner",
      pendingOwner: "Pending owner",
      retirement: "Retirement",
      migration: "Migration readiness",
      successor: "Successor",
      workspaceAccess: "Access",
    },
    retirement: {
      active: "No retirement scheduled",
      notScheduled: "Retirement not scheduled",
      retiringPrefix: "Retires in period",
      retiredPrefix: "Retired in period",
      announcedPrefix: "Announced",
    },
    migrationReadiness: {
      "not-needed": {
        label: "No migration needed",
        variant: "neutral",
      },
      pending: {
        label: "Migration pending",
        variant: "warning",
      },
      ready: {
        label: "Migration ready",
        variant: "warning",
      },
      completed: {
        label: "Migration completed",
        variant: "success",
      },
    } satisfies Record<TeamMigrationReadiness, StatusCopy>,
  },
  revenue: {
    title: "Deposit revenue",
    description:
      "The protocol calculates the final USD credit after conversion and pricing.",
    loadingTitle: "Loading revenue deposit flow",
    loadingBody:
      "Loading supported tokens, deposit details, and recent deposits.",
    emptyTitle: "No revenue data available",
    emptyBody: "Revenue deposits appear once a team is selected.",
    noTeamTitle: "No team selected",
    noTeamBody:
      "Open a team from the directory to deposit revenue.",
    permissionless: {
      title: "Anyone can deposit revenue for this team.",
      body: "Anyone can deposit supported revenue tokens for this team.",
    },
    unavailable: {
      title: "Deposits unavailable for this team",
      disabledCta: "Deposit unavailable",
      untrustedTitle: "Deposit actions paused",
      untrustedBody:
        "Wait for the latest Mainnet data to be verified before approving or depositing tokens.",
      untrustedCta: "Waiting for verified snapshot",
      connectTitle: "Connect a wallet to deposit",
      connectBody:
        "Anyone can deposit revenue. Connect a wallet to continue.",
      connectCta: "Connect wallet",
      networkTitle: "Switch to Ethereum Mainnet",
      networkBody:
        "Revenue deposits are available on Ethereum Mainnet only.",
      networkCta: "Switch network",
      readOnlyBody:
        "This team is read-only, so new deposits stay disabled.",
      restrictedBody:
        "The revenue recipient is not accepting deposits for this team.",
      optionsBody:
        "No supported revenue tokens are available for new deposits.",
    },
    form: {
      tokenLabel: "Supported tokens",
      amountLabel: "Deposit amount",
      amountHint:
        "Approval lets the contract use this amount. Deposit the tokens in a separate step.",
      submit: "Deposit revenue",
      approve: "Approve token",
      balanceLabel: "Balance",
      amountError: "Enter an amount greater than 0.",
      amountExceedsBalance: "Amount exceeds the connected wallet balance.",
      quoteUnavailable:
        "This mock token has no deterministic credit fixture, so the mock deposit cannot be recorded.",
    },
    tokenBadges: {
      convertible: "Auto-converts",
      direct: "Direct credit",
    },
    preview: {
      title: "Deposit preview",
      submitted: "Depositing",
      path: "Deposit path",
      credit: "Reference accountant credit",
      direct: "Direct accountant credit",
      quote: "Mock reference credit",
      quoteUnavailable:
        "The USD credit will be available after the deposit.",
      convertedPrefix: "Auto-converts to",
      protocolConverter: "Via protocol converter",
      conversionRequired: "Protocol conversion",
    },
    history: {
      title: "Recent deposit history",
      description:
        "Review recently recorded deposits and their final credited USD.",
      auditTitle: "Revenue ledger",
      auditDescription:
        "Deposit transactions with log indices, periods, amounts, and credited USD.",
      emptyTitle: "No deposits recorded yet",
      emptyBody: "This team has no revenue deposit history yet.",
      headers: {
        record: "Transaction",
        period: "Period",
        deposit: "Deposit",
        credit: "Credited USD",
        path: "Path",
        depositor: "Deposited by",
        recorded: "Recorded",
      },
      direct: "Direct credit",
      logIndex: (value: number) => `Log #${value}`,
      localRecord: "Local preview",
      permissionlessDepositor: "Permissionless depositor",
    },
    success: {
      title: "Deposit recorded",
      body:
        "The mock deposit and its fixture-backed USD credit were recorded for this session.",
      currentPeriodPrefix: "Current period",
    },
  },
  spend: {
    checking: "Checking your balance and token allowance…",
    unavailable: "We couldn’t verify your balance or token allowance.",
    retry: "Check again",
    destination: "Team contract",
    claim: "Claim to",
    returned: "Return to",
  },
  funding: {
    title: "Funding approvals",
    description:
      "Owners can claim current funding. Anyone can return used funding.",
    details: "Approval details and recipient",
    approval: (idx: number) => `Approval #${idx}`,
    aggregate: (amount: string) => `${amount} returnable across this token and period`,
    untrusted: "Funding actions are paused until Mainnet data is verified.",
    network: "Switch to Ethereum Mainnet to manage funding.",
    connect: "Connect a wallet to check access.",
    emptyTitle: "No funding approvals available",
    emptyBody:
      "This team has no funding approvals yet.",
    summary: {
      claimableUsd: "Current claimable USD",
      refundableUsd: "Refundable value",
      state: "Funding state",
      expiredCount: "Expired approvals",
    },
    summaryStates: {
      "no-approvals": "No approvals",
      "has-claimable": "Claimable balance available",
      "partially-claimed": "Claimed and claimable balances",
      "has-expired": "Includes expired approvals",
      "current-unavailable": "Current claims unavailable",
      "fully-used": "Fully used",
    } satisfies Record<TeamFundingSummaryState, string>,
    headers: {
      approval: "Approval",
      token: "Token",
      period: "Period scope",
      recipient: "Recipient",
      totalApproved: "Total approved",
      used: "Used",
      unclaimed: "Unclaimed allocation",
      claimable: "Current claimable",
      flow: "Claim settlement",
      actions: "Actions",
    },
    statuses: {
      "claimable-current-period": {
        label: "Claimable now",
        variant: "success",
      },
      "partially-claimed": {
        label: "Partially claimed",
        variant: "warning",
      },
      expired: {
        label: "Expired",
        variant: "warning",
      },
      scheduled: {
        label: "Scheduled",
        variant: "neutral",
      },
      "current-unavailable": {
        label: "Claims unavailable",
        variant: "warning",
      },
      "fully-used": {
        label: "Fully used",
        variant: "neutral",
      },
    } satisfies Record<FundingApprovalStatus, StatusCopy>,
    periodScope: {
      currentPeriod: (period: number) => `Current period #${period} claimable now`,
      expired: (period: number) => `Period #${period} expired — audit only`,
      future: (period: number) => `Queued for period #${period}`,
      currentUnavailable: (period: number) =>
        `Current period #${period} — claims unavailable`,
      spent: (period: number) => `Period #${period} fully used`,
    },
    recipientMissing: "Recipient required on claim",
    actions: {
      claim: {
        text: "Claim",
        label: (idx: number) => `Claim from approval #${idx}`,
      },
      return: {
        text: "Return",
        label: (idx: number) => `Return funds for approval #${idx}`,
      },
    },
    flow: {
      vestingWindow: (duration: string) =>
        `Vesting window • ${duration} from period start`,
      immediate: "Transfers immediately",
      expired: "Not claimable • audit only",
      future: "Not claimable yet",
      currentUnavailable: "Claims unavailable • current returns stay permissionless",
      spent: "No remaining balance",
    },
    claimForm: {
      title: "Claim funding",
      description:
        "Check the recipient address and vesting window before claiming.",
      disabledPermission: "Only the team owner can claim funding.",
      disabledPermissionCta: "Claim unavailable",
      disabledNoApproval: "Select a claimable approval from the table.",
      disabledNoApprovalCta: "Select approval to claim",
      selectedApproval: "Selected approval",
      selectedState: "Claim status",
      recipient: "Recipient",
      recipientPlaceholder: "0x0000000000000000000000000000000000000000",
      amount: "Amount to claim",
      maxLabel: "Claimable",
      submit: "Claim funding",
      helpers: {
        vestingWindow: (duration: string) =>
          `During the ${duration} window from the period start, a claim vests. After that window, it transfers immediately.`,
        immediate:
          "This current-period approval has no vesting window, so a claim transfers immediately.",
        expired:
          "This approval belongs to a past period and is retained for audit only. It cannot be claimed.",
        future: "This approval is visible but not claimable in the current period.",
        currentUnavailable:
          "This approval is current, but protocol claims are unavailable. Current aggregate returns remain permissionless.",
        spent: "This approval has no remaining claimable balance.",
      },
      success: (
        amount: string,
        symbol: string,
        approvalIdx: number,
        recipient: string
      ) => `Claimed ${amount} ${symbol} from Approval #${approvalIdx} to ${recipient}.`,
      errors: {
        recipientRequired: "Enter a recipient address.",
        recipientInvalid: "Enter a valid recipient address.",
        amountRequired: "Enter an amount to claim.",
        amountInvalid: "Enter an amount greater than zero.",
        amountExceeds: "Claim amount exceeds the remaining balance.",
      },
    },
    returnForm: {
      title: "Return funding",
      description:
        "Returns reduce costs across all approvals for this team, period and token.",
      disabledPermission: "Funding returns are unavailable for this account.",
      disabledPermissionCta: "Return unavailable",
      disabledNoApproval: "Select a refundable approval from the table.",
      disabledNoApprovalCta: "Select approval to return",
      selectedApproval: "Selected approval",
      averagePrice: "Current aggregate cost price",
      amount: "Amount to return",
      maxLabel: "Refundable balance",
      balanceLabel: "Balance",
      estimate: "Estimated refund value",
      note: "The final value uses the average cost at the time of return.",
      submit: "Return funding",
      approve: "Approve token",
      approvalHint: "Approve the amount first, then return the tokens in a separate step.",
      success: (
        amount: string,
        symbol: string,
        approvalIdx: number,
        refundValue: string
      ) => `Returned ${amount} ${symbol} from Approval #${approvalIdx} for ${refundValue}.`,
      errors: {
        amountRequired: "Enter an amount to return.",
        amountInvalid: "Enter an amount greater than zero.",
        amountExceeds: "Return amount exceeds the remaining refundable balance.",
        amountExceedsBalance: "Return amount exceeds the connected wallet balance.",
      },
    },
    history: {
      title: "Return history",
      empty: "No funding returns have been recorded yet.",
      record: "Return transaction",
      localRecord: "Local preview",
      logIndex: (value: number) => `Log #${value}`,
      period: (period: number) => `Period #${period}`,
      approval: (approvalIdx: number) => `Approval #${approvalIdx}`,
      returnedBy: "Returned by",
    },
  },
  admin: {
    title: "Admin Console",
    description:
      "Check the registry, approvals, revenue limits and bonus periods.",
    loadingTitle: "Loading admin console",
    loadingBody:
      "Loading registry, bucket, funding, and bonus detail.",
    emptyTitle: "No admin console available",
    emptyBody:
      "No operator records are available.",
    accessCard: {
      title: "Admin access required",
      body:
        "Connect the operator wallet to inspect registry, revenue, funding and bonus records.",
      viewerLabel: "Current viewer",
      accessLabel: "Admin controls",
      lockedValue: "Locked",
      hint: "Only the operator can access these records.",
    },
    summary: {
      title: "Admin summary",
      viewer: "Viewer",
      currentPeriod: "Current period",
      registryStatus: "Registry",
      finalizationStatus: "Period finalization",
    },
    registry: {
      title: "Registry",
      description:
        "Review team status, retirement timing, successor, and migration state.",
      metrics: {
        active: "Active teams",
        retiring: "Retiring teams",
        retired: "Retired teams",
      },
      headers: {
        team: "Team",
        owner: "Owner",
        status: "Status",
        retirement: "Retirement",
        migration: "Migration",
        workspace: "Access",
      },
      retirement: {
        active: "No retirement scheduled",
        period: (period: number) => `Period #${period}`,
        retired: "Historical team",
      },
      workspace: {
        full: "Full access",
        readOnlyPrefix: "Read-only",
        successor: (teamId: string) => `Successor: ${teamId}`,
        noSuccessor: "No successor set",
      },
    },
    revenue: {
      title: "Revenue limits",
      description:
        "Check the remaining budget and supported revenue tokens.",
      directCredit: "Direct credit",
      bucketUsage: "Bucket usage",
      ofBudget: "of budget used",
      bucketUnavailable:
        "Bucket accounting is unavailable until the feed identifies the source token and its decimals.",
      bucketLabels: {
        rewards: "Rewards bucket",
        treasury: "Treasury bucket",
        recovery: "Recovery bucket",
      },
      bucketMetrics: {
        budget: "Budget",
        used: "Used",
        remaining: "Remaining",
      },
      tokenTitle: "Supported revenue tokens",
      tokenHeaders: {
        token: "Token",
        status: "Status",
        oracle: "Oracle",
        converter: "Converter",
      },
    },
    fundingOps: {
      title: "Funding queue",
      description:
        "Track current approval readiness and expired audit records.",
      metrics: {
        approvals: "Approvals",
        attention: "Operator attention",
        expired: "Expired approvals",
      },
      headers: {
        approval: "Approval",
        team: "Team",
        status: "Status",
        attention: "Operator attention",
      },
    },
    bonusOps: {
      title: "Bonus periods",
      description:
        "Review bonus periods and finalization status.",
      metrics: {
        periods: "Periods",
        finalization: "Needs finalization",
        history: "Claimed history",
      },
      headers: {
        team: "Team",
        period: "Period",
        status: "Status",
        finalization: "Finalization",
      },
      currentPeriod: (period: number) => `Period #${period}`,
    },
    registryStatuses: {
      active: {
        label: "Active",
        variant: "success",
      },
      paused: {
        label: "Paused",
        variant: "warning",
      },
      deprecated: {
        label: "Deprecated",
        variant: "neutral",
      },
    } satisfies Record<TeamsRegistryStatus, StatusCopy>,
    finalizationStatuses: {
      open: {
        label: "Open",
        variant: "neutral",
      },
      ready: {
        label: "Ready to finalize",
        variant: "warning",
      },
      finalized: {
        label: "Finalized",
        variant: "success",
      },
    } satisfies Record<PeriodFinalizationStatus, StatusCopy>,
    bucketStatuses: {
      healthy: {
        label: "Healthy",
        variant: "success",
      },
      watch: {
        label: "Watch",
        variant: "warning",
      },
      "limit-reached": {
        label: "Limit reached",
        variant: "error",
      },
      unavailable: {
        label: "Unavailable",
        variant: "neutral",
      },
    } satisfies Record<BucketStatus, StatusCopy>,
    tokenStatuses: {
      active: {
        label: "Active",
        variant: "success",
      },
      paused: {
        label: "Paused",
        variant: "warning",
      },
    } satisfies Record<RevenueTokenAdminStatus, StatusCopy>,
    operatorAttention: {
      clear: {
        label: "Clear",
        variant: "neutral",
      },
      required: {
        label: "Required",
        variant: "warning",
      },
    },
    finalizationState: {
      complete: {
        label: "Reviewed",
        variant: "neutral",
      },
      required: {
        label: "Finalize",
        variant: "warning",
      },
    },
  },
  viewerRoles: {
    observer: "Observer",
    "team-owner": "Team owner",
    "finance-operator": "Finance operator",
    "operator-admin": "Operator/admin",
  } satisfies Record<TeamsViewerRole, string>,
  statuses: {
    active: {
      label: "Active",
      variant: "success",
    },
    retiring: {
      label: "Retiring",
      variant: "warning",
    },
    retired: {
      label: "Retired",
      variant: "neutral",
    },
  } satisfies Record<TeamLifecycleStatus, StatusCopy>,
  readOnlyReasons: {
    retired: "Read-only after retirement",
    "successor-active": "Read-only while successor is active",
  } satisfies Record<TeamReadOnlyReason, string>,
} as const;
