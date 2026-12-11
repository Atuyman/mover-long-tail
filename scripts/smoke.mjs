// Smoke test: verifies the exact upstream calls Mover depends on, keyless.
// Run: npm run smoke   (or: node scripts/smoke.mjs)
// Expected: every check prints HTTP 200 + a data sample. Any non-200 is
// printed with its status so a rate-limit (429) is visible, not hidden.
// Uses the VM's proxy env as-is (same path curl uses).

const SOL = "So11111111111111111111111111111111111111112"; // Wrapped SOL
const GT = "https://api.geckoterminal.com/api/v2";
const CG = "https://api.coingecko.com/api/v3";

const checks = [
  ["Solana trending pools", `${GT}/networks/solana/trending_pools`],
  ["Solana new pools", `${GT}/networks/solana/new_pools`],
  ["Token info (wSOL)", `${GT}/networks/solana/tokens/${SOL}?include=top_pools`],
  ["Simple price (SOL/USD)", `${CG}/simple/price?ids=solana&vs_currencies=usd`],
];

let poolAddress = null;

for (const [name, url] of checks) {
  try {
    const res = await fetch(url, { headers: { Accept: "application/json" } });
    const text = await res.text();
    console.log(`\n## ${name}\n   ${url}\n   HTTP ${res.status} — ${text.length} bytes`);
    if (res.ok) {
      const json = JSON.parse(text);
      if (name === "Solana trending pools") {
        const first = json.data?.[0]?.attributes;
        poolAddress = json.data?.[0]?.attributes?.address;
        console.log(`   first pool: ${first?.name} @ $${first?.base_token_price_usd} (${first?.price_change_percentage?.h24}% 24h)`);
      }
      if (name === "Solana new pools") {
        console.log(`   newest pool: ${json.data?.[0]?.attributes?.name} created ${json.data?.[0]?.attributes?.pool_created_at}`);
      }
      if (name === "Token info (wSOL)") {
        console.log(`   token: ${json.data?.attributes?.name} (${json.data?.attributes?.symbol}), top pools: ${(json.included ?? []).length}`);
      }
      if (name === "Simple price (SOL/USD)") {
        console.log(`   SOL = $${json.solana?.usd}`);
      }
    } else {
      console.log(`   body: ${text.slice(0, 200)}`);
    }
  } catch (err) {
    console.log(`\n## ${name}\n   ERROR: ${err.message}`);
  }
}

// Pool-dependent checks (trades + OHLCV) on the first trending pool found.
if (poolAddress) {
  for (const [name, url] of [
    ["Pool trades", `${GT}/networks/solana/pools/${poolAddress}/trades`],
    ["Pool OHLCV (day, 7)", `${GT}/networks/solana/pools/${poolAddress}/ohlcv/day?aggregate=1&limit=7`],
  ]) {
    try {
      const res = await fetch(url, { headers: { Accept: "application/json" } });
      const text = await res.text();
      console.log(`\n## ${name}\n   ${url}\n   HTTP ${res.status} — ${text.length} bytes`);
      if (res.ok) {
        const json = JSON.parse(text);
        if (name === "Pool trades") {
          const t = json.data?.[0]?.attributes;
          console.log(`   latest trade: ${t?.kind} $${t?.volume_in_usd} @ ${t?.block_timestamp}`);
        } else {
          console.log(`   candles: ${(json.data?.attributes?.ohlcv_list ?? []).length}`);
        }
      } else {
        console.log(`   body: ${text.slice(0, 200)}`);
      }
    } catch (err) {
      console.log(`\n## ${name}\n   ERROR: ${err.message}`);
    }
  }
} else {
  console.log("\n## Pool trades / OHLCV — skipped (no pool address from trending pools)");
}

// Keyed endpoint WITHOUT a key must 401 — proves the key path is real and
// that keyless code must not call /v3/onchain.
try {
  const res = await fetch(`${CG}/onchain/networks/solana/trending_pools`);
  console.log(`\n## /v3/onchain without key (expect 401)\n   HTTP ${res.status}`);
} catch (err) {
  console.log(`\n## /v3/onchain without key — ERROR: ${err.message}`);
}

console.log("\nSmoke test done.");
