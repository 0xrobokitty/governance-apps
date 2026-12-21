import { cancelBody } from "@/lib/feed-transport";
import { parseTreasuryFeed } from "@/lib/schemas/treasury-feed";
import { isTreasuryEnabled } from "@/lib/runtime/features";
import { serveTreasuryFeed } from "@/lib/clients/treasury/proxy";

export const dynamic = "force-dynamic";

export async function GET() {
  return serveTreasuryFeed(isTreasuryEnabled(), process.env.TREASURY_DATA_URL, parseTreasuryFeed);
}

export async function HEAD() {
  const response = await GET();
  cancelBody(response.body);
  return new Response(null, { status: response.status, headers: response.headers });
}
