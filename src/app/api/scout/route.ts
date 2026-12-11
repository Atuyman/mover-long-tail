import { NextResponse } from "next/server";
import { scoutNewPools } from "@/lib/analyzer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// GET /api/scout — newest Solana pools ranked by 24h move, one-line read each.
// Cached in memory for 60s: the keyless tier is ~5 calls/min shared IP, so
// repeated judge clicks must not hammer the upstream. With the Analyst key
// the cache is still harmless.
let cache: { at: number; data: unknown } | null = null;

export async function GET() {
  try {
    if (cache && Date.now() - cache.at < 60_000) {
      return NextResponse.json({ ...(cache.data as object), cached: true });
    }
    const items = await scoutNewPools(5);
    const data = {
      items: items.map((i) => ({
        name: i.pool.attributes.name,
        poolAddress: i.pool.attributes.address,
        priceUsd: i.pool.attributes.base_token_price_usd,
        move24h: i.move24h,
        liquidityUsd: i.pool.attributes.reserve_in_usd,
        poolCreatedAt: i.pool.attributes.pool_created_at,
        read: i.read,
        url: `https://www.geckoterminal.com/solana/pools/${i.pool.attributes.address}`,
      })),
      fetchedAt: new Date().toISOString(),
      cached: false,
    };
    cache = { at: Date.now(), data };
    return NextResponse.json(data);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: msg }, { status: 502 });
  }
}
