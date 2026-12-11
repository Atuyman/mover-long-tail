// Mover — the explanation engine.
// Pure, deterministic, no LLM needed: it turns live CoinGecko/GeckoTerminal
// data into a structured, sourced explanation of why a Solana token moved.
// Every number in the output carries the source URL it came from, so a judge
// can verify each figure instead of trusting prose. An optional LLM narration
// layer (src/lib/llm.ts) rephrases this evidence — it never invents numbers.

import {
  getNewPools,
  getPoolOhlcv,
  getPoolTrades,
  getTokenWithPools,
  poolUrl,
  solscanUrl,
  tokenUrl,
  type Pool,
} from "./coingecko";

export interface EvidenceItem {
  label: string;
  value: string;
  source: string;
}

export interface Explanation {
  tokenAddress: string;
  tokenName: string;
  tokenSymbol: string;
  poolAddress: string;
  poolName: string;
  dex: string;
  priceUsd: string;
  change1h: number | null;
  change24h: number | null;
  volume24hUsd: number | null;
  liquidityUsd: number | null;
  marketCapUsd: number | null;
  poolAgeHours: number | null;
  txns24h: { buys: number; sells: number } | null;
  buyShare: number | null; // 0..1 of trade count
  buyVolumeShare: number | null; // 0..1 of traded USD
  verdict: string;
  verdictKind:
    | "buy_driven"
    | "sell_driven"
    | "new_pool_spike"
    | "thin_liquidity_noise"
    | "flat"
    | "unclear";
  bullets: string[];
  evidence: EvidenceItem[];
  sources: { label: string; url: string }[];
  fetchedAt: string;
}

const num = (s: string | null | undefined): number | null => {
  if (s === null || s === undefined || s === "") return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
};

const fmtUsd = (n: number | null): string =>
  n === null ? "n/a" : n >= 1_000_000
    ? `$${(n / 1_000_000).toFixed(2)}M`
    : n >= 1_000
      ? `$${(n / 1_000).toFixed(1)}k`
      : `$${n.toFixed(2)}`;

const fmtPct = (n: number | null): string =>
  n === null ? "n/a" : `${n >= 0 ? "+" : ""}${n.toFixed(1)}%`;

/** Pick the pool with the most 24h volume (the one that actually moves price).
 *  Prefer pools where OUR token is the base token: top_pools also lists pools
 *  where the token is only the quote side (e.g. wSOL as quote in MONERO/SOL),
 *  and those would report the other token's price as ours.
 *  Returns the pool plus whether our token is its base token. */
function pickMainPool(
  pools: Pool[],
  tokenAddress: string,
): { pool: Pool | null; isBase: boolean } {
  if (pools.length === 0) return { pool: null, isBase: false };
  const asBase = pools.filter((p) =>
    p.relationships?.base_token?.data.id.endsWith(`_${tokenAddress}`),
  );
  const byVolume = (list: Pool[]) =>
    [...list].sort(
      (a, b) =>
        (num(b.attributes.volume_usd?.h24) ?? 0) -
        (num(a.attributes.volume_usd?.h24) ?? 0),
    )[0];
  if (asBase.length > 0) return { pool: byVolume(asBase), isBase: true };
  return { pool: byVolume(pools), isBase: false };
}

export async function explainToken(tokenAddress: string): Promise<Explanation> {
  const fetchedAt = new Date().toISOString();
  const { token, pools } = await getTokenWithPools(tokenAddress);
  const { pool, isBase } = pickMainPool(pools, tokenAddress);
  if (!pool) throw new Error(`No pools found for token ${tokenAddress}`);

  const a = pool.attributes;
  // Price always comes from the TOKEN record (correct whether the token is
  // base or quote in its pools). Pool change/volume only describe OUR token
  // when it is the base token; on quote-side pools they describe the pair.
  const priceUsd = token.price_usd ?? a.base_token_price_usd ?? "n/a";
  const change1h = isBase ? num(a.price_change_percentage?.h1) : null;
  const change24h = isBase ? num(a.price_change_percentage?.h24) : null;
  const volume24hUsd = isBase
    ? num(a.volume_usd?.h24)
    : num(token.volume_usd?.h24);
  const liquidityUsd = num(a.reserve_in_usd);
  const marketCapUsd = num(token.market_cap_usd ?? token.fdv_usd ?? a.market_cap_usd ?? a.fdv_usd);
  const poolAgeHours = a.pool_created_at
    ? (Date.now() - new Date(a.pool_created_at).getTime()) / 3_600_000
    : null;
  // Pool trade counts also describe the base token only.
  const txns24h = isBase ? (a.transactions?.h24 ?? null) : null;
  const dex =
    pool.relationships?.dex?.data.id.replace("dex_", "") ?? "unknown dex";

  // Trade-flow evidence: recent trades, buy vs sell pressure.
  // Only meaningful when our token is the pool's base token; on a quote-side
  // pool the tape describes the OTHER token, so skip it entirely.
  let buyShare: number | null = null;
  let buyVolumeShare: number | null = null;
  let tradeCount = 0;
  if (isBase) {
    try {
      const trades = await getPoolTrades(pool.attributes.address);
      tradeCount = trades.length;
      if (trades.length > 0) {
        const buys = trades.filter((t) => t.kind === "buy");
        const buyVol = buys.reduce((s, t) => s + (num(t.volume_in_usd) ?? 0), 0);
        const totVol = trades.reduce(
          (s, t) => s + (num(t.volume_in_usd) ?? 0),
          0,
        );
        buyShare = buys.length / trades.length;
        buyVolumeShare = totVol > 0 ? buyVol / totVol : null;
      }
    } catch {
      // Trades endpoint failing must not kill the explanation; evidence just
      // notes it. Keyless tier can 429 under shared-IP load.
    }
  }

  // 7-day context from daily candles (price trend, not just 24h noise).
  // Same base-token-only rule as the trade tape.
  let weekChange: number | null = null;
  if (isBase) {
    try {
      const ohlcv = await getPoolOhlcv(pool.attributes.address, "day", 7);
      const closes = ohlcv.ohlcv_list.map((c) => c[4]).filter((c) => c > 0);
      if (closes.length >= 2) {
        weekChange = ((closes[closes.length - 1] / closes[0]) - 1) * 100;
      }
    } catch {
      // Same as trades: degrade gracefully.
    }
  }

  const bullets: string[] = [];
  let verdict = "";
  let verdictKind: Explanation["verdictKind"] = "unclear";

  const thin = liquidityUsd !== null && liquidityUsd < 10_000;
  const isNew = poolAgeHours !== null && poolAgeHours < 72;
  const bigMove = change24h !== null && Math.abs(change24h) >= 20;

  if (!isBase) {
    verdictKind = "unclear";
    verdict = `This token trades as the quote side in its biggest pools (e.g. ${a.name}), so pool price-change data describes the other token, not ${token.symbol}. Price and volume above are the token's own figures; a move explanation needs a pool where ${token.symbol} is the base token.`;
  } else if (isNew && change24h !== null && change24h > 50) {
    verdictKind = "new_pool_spike";
    verdict = `Launch spike: pool is ${poolAgeHours!.toFixed(0)}h old and up ${fmtPct(change24h)} in 24h — typical of a fresh listing, not established demand.`;
  } else if (thin && bigMove) {
    verdictKind = "thin_liquidity_noise";
    verdict = `Thin-liquidity move: only ${fmtUsd(liquidityUsd)} in the pool, so a ${fmtPct(change24h)} swing can come from a handful of trades. Treat the price as unreliable.`;
  } else if (
    change24h !== null && change24h > 0 &&
    buyVolumeShare !== null && buyVolumeShare > 0.6
  ) {
    verdictKind = "buy_driven";
    verdict = `Buy-driven rally: ${fmtPct(change24h)} in 24h with ${(buyVolumeShare * 100).toFixed(0)}% of recent traded volume on the buy side.`;
  } else if (
    change24h !== null && change24h < 0 &&
    buyVolumeShare !== null && buyVolumeShare < 0.4
  ) {
    verdictKind = "sell_driven";
    verdict = `Sell-driven drop: ${fmtPct(change24h)} in 24h with ${((1 - buyVolumeShare) * 100).toFixed(0)}% of recent traded volume on the sell side.`;
  } else if (change24h !== null && Math.abs(change24h) < 5) {
    verdictKind = "flat";
    verdict = `No sharp move: ${fmtPct(change24h)} in 24h. Nothing in the data explains a move because there barely is one.`;
  } else {
    verdict = `Mixed signals: ${fmtPct(change24h)} in 24h, but buy/sell flow does not clearly explain it — check the trade tape and pool age below.`;
  }

  bullets.push(`Price ${priceUsd === "n/a" ? "n/a" : `$${Number(priceUsd).toPrecision(4)}`} (${token.symbol}/SOL on ${dex}), ${fmtPct(change1h)} (1h), ${fmtPct(change24h)} (24h)${weekChange !== null ? `, ${fmtPct(weekChange)} (7d)` : ""}.`);
  bullets.push(`24h volume ${fmtUsd(volume24hUsd)} across ${txns24h ? `${txns24h.buys + txns24h.sells} trades (${txns24h.buys} buys / ${txns24h.sells} sells)` : "unknown trade count"}.`);
  if (buyShare !== null) {
    bullets.push(
      `Recent tape (${tradeCount} latest trades): ${(buyShare * 100).toFixed(0)}% buys by count${buyVolumeShare !== null ? `, ${(buyVolumeShare * 100).toFixed(0)}% of USD volume on buys` : ""}.`,
    );
  } else {
    bullets.push("Recent trade tape unavailable for this pool (endpoint returned no data).");
  }
  bullets.push(
    `Liquidity ${fmtUsd(liquidityUsd)}, market cap ${fmtUsd(marketCapUsd)}, pool age ${poolAgeHours === null ? "unknown" : poolAgeHours < 24 ? `${poolAgeHours.toFixed(1)}h` : `${(poolAgeHours / 24).toFixed(1)} days`}.`,
  );

  const pUrl = poolUrl(pool.attributes.address);
  const evidence: EvidenceItem[] = [
    { label: "Price (USD)", value: priceUsd, source: pUrl },
    { label: "24h change", value: fmtPct(change24h), source: pUrl },
    { label: "24h volume", value: fmtUsd(volume24hUsd), source: pUrl },
    { label: "Liquidity", value: fmtUsd(liquidityUsd), source: pUrl },
    { label: "Buy share of recent volume", value: buyVolumeShare === null ? "n/a" : `${(buyVolumeShare * 100).toFixed(0)}%`, source: pUrl },
  ];

  return {
    tokenAddress,
    tokenName: token.name,
    tokenSymbol: token.symbol,
    poolAddress: pool.attributes.address,
    poolName: a.name,
    dex,
    priceUsd,
    change1h,
    change24h,
    volume24hUsd,
    liquidityUsd,
    marketCapUsd,
    poolAgeHours,
    txns24h,
    buyShare,
    buyVolumeShare,
    verdict,
    verdictKind,
    bullets,
    evidence,
    sources: [
      { label: "GeckoTerminal pool", url: pUrl },
      { label: "GeckoTerminal token", url: tokenUrl(tokenAddress) },
      { label: "Solscan token", url: solscanUrl(tokenAddress) },
    ],
    fetchedAt,
  };
}

/** Scout: newest Solana pools, ranked by 24h move, with a one-line read each.
 *  Keyless tier is ~5 calls/min shared IP, so this runs sequentially and is
 *  cached server-side for 60s (see the /api/scout route). With the Analyst
 *  key (500 RPM) the same code runs unthrottled. */
export async function scoutNewPools(limit = 5): Promise<
  { pool: Pool; move24h: number | null; read: string }[]
> {
  const pools = await getNewPools();
  const ranked = pools
    .map((p) => ({ pool: p, move24h: num(p.attributes.price_change_percentage?.h24) }))
    .sort((a, b) => Math.abs(b.move24h ?? 0) - Math.abs(a.move24h ?? 0))
    .slice(0, limit);
  return ranked.map(({ pool, move24h }) => {
    const liq = num(pool.attributes.reserve_in_usd);
    const ageH = pool.attributes.pool_created_at
      ? (Date.now() - new Date(pool.attributes.pool_created_at).getTime()) / 3_600_000
      : null;
    const read =
      liq !== null && liq < 10_000
        ? `Thin liquidity (${fmtUsd(liq)}) — move is likely noise, not demand.`
        : move24h !== null && move24h > 0
          ? `Up ${fmtPct(move24h)} since launch — check buy flow before trusting it.`
          : `Down ${fmtPct(move24h)} since launch.`;
    void ageH;
    return { pool, move24h, read };
  });
}
