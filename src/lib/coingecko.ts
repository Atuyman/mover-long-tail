// Mover — CoinGecko client.
// Two modes, same function signatures:
//  - KEYLESS (default): GeckoTerminal public API, no key, ~5 calls/min shared IP.
//    Covers everything the demo needs: pools, tokens, trades, OHLCV, new/trending pools.
//  - KEYED (COINGECKO_API_KEY set): pro-api.coingecko.com/api/v3/onchain with
//    x-cg-pro-api-key header. The hackathon key is an Analyst (paid-tier) key,
//    so it must use the Pro host + header — the Demo host/header
//    (api.coingecko.com + x-cg-demo-api-key) rejects it. Same paths, higher
//    limits (500k calls, 500 RPM). If a keyed call ever fails, the same
//    request is retried keyless on GeckoTerminal so the demo never breaks
//    because of a key problem.
// Verified live from this VM 2026-12-11 ~04:20 WIB (see scripts/smoke.mjs):
//  trending_pools, new_pools, pool trades, pool OHLCV, token info, simple/price
//  all returned HTTP 200 keyless. /v3/onchain without a key returns 401 (expected).

const GT_BASE = "https://api.geckoterminal.com/api/v2";
const CG_BASE = "https://api.coingecko.com/api/v3";
const CG_PRO_BASE = "https://pro-api.coingecko.com/api/v3";
const CG_ONCHAIN = "https://pro-api.coingecko.com/api/v3/onchain";

export const NETWORK = "solana";

function keyed(): boolean {
  return Boolean(process.env.COINGECKO_API_KEY);
}

// When keyed, onchain calls go to the CoinGecko Pro v3 onchain host and
// market-data calls to the Pro v3 host, both with the x-cg-pro-api-key header
// (Analyst key). When keyless, onchain calls go to GeckoTerminal, which
// serves the same data without auth.
function headers(withKey: boolean): Record<string, string> {
  const h: Record<string, string> = { Accept: "application/json" };
  if (withKey && process.env.COINGECKO_API_KEY) {
    h["x-cg-pro-api-key"] = process.env.COINGECKO_API_KEY;
  }
  return h;
}

async function fetchJson<T>(url: string, withKey: boolean): Promise<T> {
  const res = await fetch(url, { headers: headers(withKey), cache: "no-store" });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`CoinGecko ${res.status} on ${url}: ${body.slice(0, 200)}`);
  }
  return (await res.json()) as T;
}

// Onchain GET by path (e.g. /networks/solana/new_pools). Keyed first when a
// key is set, with a keyless GeckoTerminal retry on any keyed failure.
async function getOnchain<T>(path: string): Promise<T> {
  if (keyed()) {
    try {
      return await fetchJson<T>(`${CG_ONCHAIN}${path}`, true);
    } catch {
      // fall through to the keyless path below
    }
  }
  return fetchJson<T>(`${GT_BASE}${path}`, false);
}

// --- Types (subset of GeckoTerminal attributes we actually use) ---

export interface PoolAttrs {
  address: string;
  name: string;
  base_token_price_usd: string | null;
  quote_token_price_usd: string | null;
  fdv_usd: string | null;
  market_cap_usd: string | null;
  reserve_in_usd: string | null;
  pool_created_at: string | null;
  price_change_percentage: { h1?: string; h24?: string };
  volume_usd: { h24?: string };
  transactions: { h24?: { buys: number; sells: number } };
}

export interface Pool {
  id: string;
  attributes: PoolAttrs;
  relationships?: {
    base_token?: { data: { id: string } };
    quote_token?: { data: { id: string } };
    dex?: { data: { id: string } };
  };
}

export interface TokenAttrs {
  address: string;
  name: string;
  symbol: string;
  decimals: number;
  total_supply: string | null;
  coingecko_coin_id: string | null;
  price_usd: string | null;
  fdv_usd: string | null;
  market_cap_usd: string | null;
  total_reserve_in_usd: string | null;
  volume_usd: { h24?: string };
}

export interface TradeAttrs {
  block_timestamp: string;
  tx_hash: string;
  tx_from_address: string;
  kind: "buy" | "sell";
  volume_in_usd: string;
  price_to_in_usd: string;
  price_from_in_usd: string;
}

export interface OhlcvList {
  ohlcv_list: [number, number, number, number, number, number][];
}

// --- Endpoints used by the app ---

/** Newest pools on Solana (GeckoTerminal keyless) or all networks. */
export async function getNewPools(network = NETWORK): Promise<Pool[]> {
  const data = await getOnchain<{ data: Pool[] }>(
    `/networks/${network}/new_pools`,
  );
  return data.data;
}

/** Trending pools on Solana. */
export async function getTrendingPools(network = NETWORK): Promise<Pool[]> {
  const data = await getOnchain<{ data: Pool[] }>(
    `/networks/${network}/trending_pools`,
  );
  return data.data;
}

/** Token info + its top pools (GeckoTerminal returns pools in `included`). */
export async function getTokenWithPools(
  address: string,
  network = NETWORK,
): Promise<{ token: TokenAttrs; pools: Pool[] }> {
  const data = await getOnchain<{
    data: { id: string; type: string; attributes: TokenAttrs };
    included?: Pool[];
  }>(
    `/networks/${network}/tokens/${address}?include=top_pools`,
  );
  return { token: data.data.attributes, pools: data.included ?? [] };
}

/** Single pool by address. */
export async function getPool(address: string, network = NETWORK): Promise<Pool> {
  const data = await getOnchain<{ data: Pool }>(
    `/networks/${network}/pools/${address}`,
  );
  return data.data;
}

/** Recent trades for a pool (newest first). */
export async function getPoolTrades(
  poolAddress: string,
  network = NETWORK,
): Promise<TradeAttrs[]> {
  const data = await getOnchain<{ data: { attributes: TradeAttrs }[] }>(
    `/networks/${network}/pools/${poolAddress}/trades`,
  );
  return data.data.map((t) => t.attributes);
}

/** OHLCV candles for a pool. timeframe: minute|hour|day. */
export async function getPoolOhlcv(
  poolAddress: string,
  timeframe: "hour" | "day" = "day",
  limit = 7,
  network = NETWORK,
): Promise<OhlcvList> {
  const data = await getOnchain<{ data: { attributes: OhlcvList } }>(
    `/networks/${network}/pools/${poolAddress}/ohlcv/${timeframe}?aggregate=1&limit=${limit}`,
  );
  return data.data.attributes;
}

/** Simple price for listed coins (CoinGecko v3, keyless). */
export async function getSimplePrice(
  ids: string[],
  vs = "usd",
): Promise<Record<string, Record<string, number>>> {
  const path = `/simple/price?ids=${ids.join(",")}&vs_currencies=${vs}`;
  if (keyed()) {
    try {
      return await fetchJson(`${CG_PRO_BASE}${path}`, true);
    } catch {
      // fall through to the keyless path below
    }
  }
  return fetchJson(`${CG_BASE}${path}`, false);
}

/** Public GeckoTerminal URL for a pool — every figure we show links here. */
export function poolUrl(poolAddress: string, network = NETWORK): string {
  return `https://www.geckoterminal.com/${network}/pools/${poolAddress}`;
}

export function tokenUrl(tokenAddress: string, network = NETWORK): string {
  return `https://www.geckoterminal.com/${network}/tokens/${tokenAddress}`;
}

export function solscanUrl(tokenAddress: string): string {
  return `https://solscan.io/token/${tokenAddress}`;
}
