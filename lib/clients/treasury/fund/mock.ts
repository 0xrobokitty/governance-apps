import { globalCost, type FundSnapshot } from "./model";

// Fixed review replay. The distributor received and redeemed vault shares,
// approved the expense and paid the recipient in the same transaction.
export const firstPayment = "0xf2ac69b26faa0ebcffcf6bdc8ea20263ca70331dc28336121a053b0d180b63ac";
const receipt = { tx: firstPayment, timestamp: 1794847151 } as const;

export const reviewFund: FundSnapshot = {
  blockNumber: 26679256, timestamp: 1797862103, period: 4,
  shares: 124420742053n, convertedUsdc: 140665519609n, idleUsdc: 0n,
  funding: [{ ...receipt, kind: "funding", amount: 133303600774n, inbound: true, symbol: "yvUSDC-1" },
    { ...receipt, kind: "withdrawal", amount: 8882858721n, inbound: false, symbol: "yvUSDC-1" }],
  approvals: [{
    ...receipt, index: 0, period: 4, team: globalCost,
    token: { address: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48", symbol: "USDC", decimals: 6 },
    amount: 10000000000n, used: 10000000000n,
    title: "trace-interop", description: "banteg · Standardizing Ethereum trace APIs across clients.",
    cid: "bafkreigquj5hdigwdd55vpw7ctpiql5a7eh2iyq2fzqsldedvgm47a4pdi",
    signal: "0x1e370169aa44ca8cddac591401f47b440e6aa71fc84386c6a1aff8e8424c1673",
    movements: [{
      ...receipt, kind: "claim", amount: 10000000000n, cost: 10000000000000000000000n,
      recipient: "0x7a1057e6e9093da9c1d4c1d049609b6889fc4c67", vest: null,
    }],
  }],
};

// Related YBC votes with no matching approval in the captured distributor.
// The November Vyper proposal superseded the October vote on the same request.
export const otherSignals = [
  { title: "Immunefi report #104220", id: "0x57831a727e50cf8f850e25b7c8fe6077a6c51de32a2d8b8741f4d41fd57f0edb", amount: 3300 },
  { title: "Vyper compiler development and verification", id: "0xcd797b1b754d671c3a1e562521477c33e596104d06ba7f93f883d7c81ddf9529", amount: 100000 },
] as const;
