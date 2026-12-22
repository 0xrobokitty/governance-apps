// DAO proposal 1, section 5.1. Status is frozen at the September 30 reconciliation.
// Dates come from the linked Ethereum blocks. Amounts are the voted USDC accounting values.
export const reconciliation = [
  { index: 1, title: "Immunefi bounty", category: "Bug bounty", team: "Global", amount: "1000.00", status: "paid", timestamp: 1765378019, tx: "0x1301365f410e2edb310959de5978934d2cb74cf7bffe38c08b0da6705bd43781" },
  { index: 2, title: "Whitehat", category: "Bug bounty", team: "Global", amount: "6000.00", status: "paid", timestamp: 1767678911, tx: "0xf944e5c236ac32f870222f80fe79e14adce754f4a9276c4c3b3c188cc6b7ceed" },
  { index: 3, title: "stYFI 1 (yAudit)", category: "Audit", team: "DAO-ops", amount: "60000.00", status: "paid", timestamp: 1771642007, tx: "0x6e13e0bce55169fe052267f5e06d612cb3b9dbff63103d7557678e6505ef5139" },
  { index: 4, title: "stYFI 2 (Sherlock)", category: "Audit", team: "DAO-ops", amount: "62000.00", status: "paid", timestamp: 1769450123, tx: "0x39dfbf513f747c582194a8c843701d2ccffd43371955a7126708a8608d12ee4f" },
  { index: 5, title: "Correctness on operator migration", category: "Bug bounty", team: "Global", amount: "1000.00", status: "paid", timestamp: 1769205407, tx: "0xfa95e05d3cd9d432a3cfe81b52762d6861bc5245044ecd63bf457575fa075a65" },
  { index: 6, title: "Teams & YBC (yAudit)", category: "Audit", team: "DAO-ops", amount: "40000.00", status: "paid", timestamp: 1786737863, tx: "0x161c0ca52d97c3fb5e905266995d4db1c0519b1b4c6f5ac2e61c401f385a3e74" },
  { index: 7, title: "Frontend Bounty", category: "Bug bounty", team: "Global", amount: "2000.00", status: "paid", timestamp: 1775004227, tx: "0xf58c6de9db84e34f527991f7f0f9537f02a61d4d295a4888779c4527fa935fc0", report: "https://hackmd.io/@murderteeth/BkxTDlsqbl" },
  { index: 8, title: "Whitehat Bounty + Immunefi fees", category: "Bug bounty + fees", team: "Global", amount: "3200.00", status: "paid", timestamp: 1778480435, tx: "0x362f24f06da24435f6c2ed8b6c7f1fb5ba5fe614c1ce6861b0721428665b071a" },
  { index: 9, title: "Sherlock Spark Lender Bounty", category: "Bug bounty", team: "Global", amount: "220000.00", status: "paid", timestamp: 1781265935, tx: "0xb6fd0444d80aedb54cadbdbd9529a4af0987daff4df8dd97883af8319fec38d8", report: "https://hackmd.io/@tapir/rySHIZDezx" },
  { index: 10, title: "yChad Borgification", category: "yChad", team: "DAO-ops", amount: "12146.53", status: "paid", timestamp: 1781265983, tx: "0xe23ecf7737ee8d16f8fa9d9dedf79efd1190d7eb9f9d6014d4169db9102b54c4" },
  { index: 11, title: "Discourse Bounty", category: "Bug bounty", team: "Global", amount: "250.00", status: "paid", timestamp: 1786625423, tx: "0x3a61648f0cc9c0b3c1a6bfaf873fc2efa8230f239a38ac9ccb66b902e048757c" },
  { index: 12, title: "Proposal & Vote boost contracts", category: "Audit", team: "DAO-ops", amount: "25000.00", status: "committed", timestamp: null, tx: null },
  { index: 13, title: "Bug bounty + Immunefi fee", category: "Bug bounty", team: "Global", amount: "1100.00", status: "paid", timestamp: 1785334343, tx: "0x5a88730dd6dfc01318be94f2d296cd5a5a9a84b48a057247754fbc9b837d2c03" },
  { index: 14, title: "Frontend Bounty", category: "Bug bounty", team: "Global", amount: "500.00", status: "paid", timestamp: 1781882843, tx: "0x8d7f077fcea2db26a22cdd26d4e413502d474dc9f2b0c4d8657bd7040c19631e", report: "https://hackmd.io/@murderteeth/H1zlg2tbzg" },
  { index: 15, title: "Donations to projects on Giveth", category: "Donation", team: "Global", amount: "4000.00", status: "paid", timestamp: 1778618315, tx: "0x30d61dd142a1e7bd606c48ee8e824973e8ca7fecf178dfc91717d0bcb8e24f07" },
  { index: 16, title: "yBold Lender Borrower Audit", category: "Audit", team: "yAudit", amount: "25000.00", status: "committed", timestamp: null, tx: null },
] as const;

// Rounds follow DAO authorizations, independent of transfers to the distributor.
export type FundRound = "original" | "renewal";
export type ManualPayment = {
  round: FundRound;
  title: string;
  category: string;
  team: string;
  amount: string; // USD decimal, as reported
  timestamp: number;
  tx: `0x${string}`;
  logIndex: number;
};

// Only include confirmed payments outside the distributor and the reconciliation above.
export const manualPayments: readonly ManualPayment[] = [];
