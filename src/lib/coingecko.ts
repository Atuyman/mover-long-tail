// Mover — CoinGecko client.
// Two modes, same function signatures:
//  - KEYLESS (default): GeckoTerminal public API, no key, ~5 calls/min shared IP.
//    Covers everything the demo needs: pools, tokens, trades, OHLCV, new/trending pools.
//  - KEYED (COINGECKO_API_KEY set): api.coingecko.com/api/v3/onchain with
//    x-cg-demo-api-key header. Same paths, higher limits (Analyst key from the
//    hackathon form = 500k calls, 500 RPM), plus exclusive endpoints
//    (megafilter, deeper history) when we need them.
// Verified live from this VM 2026-12-11 ~04:20 WIB (see scripts/smoke.mjs):
//  trending_pools, new_pools, pool trades, pool OHLCV, token info, simple/price
//  all returned HTTP 200 keyless. /v3/onchain without a key returns 401 (expected).

const GT_BASE = "https://api.geckoterminal.com/api/v2";
const CG_BASE = "https://api.coingecko.com/api/v3";
const CG_ONCHAIN = "https://api.coingecko.com/api/v3/onchain";

export const NETWORK = "solana";

function keyed(): boolean {
  return Boolean(process.env.COINGECKO_API_KEY);
}

// When keyed, onchain calls go to the CoinGecko v3 onchain host (needs the key);
// market-data calls stay on api.coingecko.com/api/v3. When keyless, onchain
// calls go to GeckoTerminal, which serves the same data without auth.
function onchainBase(): string {
  return keyed() ? CG_ONCHAIN : GT_BASE;
}

function headers(): Record<string, string> {
  const h: Record<string, string> = { Accept: "application/json" };
  if (process.env.COINGECKO_API_KEY) {
    h["x-cg-demo-api-key"] = process.env.COINGECKO_API_KEY;
  }
  return h;
}

async function get<T>(url: string): Promise<T> {
  const res = await fetch(url, { headers: headers(), cache: "no-store" });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`CoinGecko ${res.status} on ${url}: ${body.slice(0, 200)}`);
  }
  return (await res.json()) as T;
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
  const data = await get<{ data: Pool[] }>(
    `${onchainBase()}/networks/${network}/new_pools`,
  );
  return data.data;
}

/** Trending pools on Solana. */
export async function getTrendingPools(network = NETWORK): Promise<Pool[]> {
  const data = await get<{ data: Pool[] }>(
    `${onchainBase()}/networks/${network}/trending_pools`,
  );
  return data.data;
}

/** Token info + its top pools (GeckoTerminal returns pools in `included`). */
export async function getTokenWithPools(
  address: string,
  network = NETWORK,
): Promise<{ token: TokenAttrs; pools: Pool[] }> {
  const data = await get<{
    data: { id: string; type: string; attributes: TokenAttrs };
    included?: Pool[];
  }>(
    `${onchainBase()}/networks/${network}/tokens/${address}?include=top_pools`,
  );
  return { token: data.data.attributes, pools: data.included ?? [] };
}

/** Single pool by address. */
export async function getPool(address: string, network = NETWORK): Promise<Pool> {
  const data = await get<{ data: Pool }>(
    `${onchainBase()}/networks/${network}/pools/${address}`,
  );
  return data.data;
}

/** Recent trades for a pool (newest first). */
export async function getPoolTrades(
  poolAddress: string,
  network = NETWORK,
): Promise<TradeAttrs[]> {
  const data = await get<{ data: { attributes: TradeAttrs }[] }>(
    `${onchainBase()}/networks/${network}/pools/${poolAddress}/trades`,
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
  const data = await get<{ data: { attributes: OhlcvList } }>(
    `${onchainBase()}/networks/${network}/pools/${poolAddress}/ohlcv/${timeframe}?aggregate=1&limit=${limit}`,
  );
  return data.data.attributes;
}

/** Simple price for listed coins (CoinGecko v3, keyless). */
export async function getSimplePrice(
  ids: string[],
  vs = "usd",
): Promise<Record<string, Record<string, number>>> {
  return get(
    `${CG_BASE}/simple/price?ids=${ids.join(",")}&vs_currencies=${vs}`,
  );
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
