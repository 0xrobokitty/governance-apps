import { cancelBody } from "@/lib/feed-transport";
import { parseFundFeed } from "@/lib/schemas/discretionary-fund";
import { isDiscretionaryFundEnabled, isProductionRuntime } from "@/lib/runtime/features";
import { serveTreasuryFeed } from "@/lib/clients/treasury/proxy";

export const dynamic = "force-dynamic";

export async function GET() {
  const url = process.env.DISCRETIONARY_FUND_DATA_URL;
  const allowed = !isProductionRuntime() || url === "https://data.dao-ops.com/prod/discretionary-fund.json" ||
    url === "https://data.dao-ops.com/staging/discretionary-fund.json";
  return serveTreasuryFeed(isDiscretionaryFundEnabled(), allowed ? url : undefined, parseFundFeed);
}

export async function HEAD() {
  const response = await GET();
  cancelBody(response.body);
  return new Response(null, { status: response.status, headers: response.headers });
}
