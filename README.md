# Mover — "Why did it move?"

A Solana token explainer agent for the **Long Tail hackathon** (CoinGecko API × Superteam Earn), **AI Agents track**.

Paste a Solana token address. Mover pulls live CoinGecko onchain data — price,
volume, buy/sell flow from the real trade tape, liquidity, pool age, 7-day
candles — and explains the move in plain language, with **every figure linked
to the GeckoTerminal page it came from**. A second mode, the **new-pool scout**,
ranks the newest Solana pools by 24h move with a one-line risk read each.

Built since 11 Dec 2026 for this hackathon. New project, one track (AI Agents).

## Why this wins (honest read)

The track page itself lists "Why did it move?" as idea #2, so clones will
exist. Mover's edge against ~406 AI Agents submissions:

1. **Grounded, not generated.** The verdict is computed deterministically from
   live data; an optional LLM only rephrases the computed evidence and is
   forbidden from inventing numbers. The track's lens is "are its answers
   grounded in data?" — this is built for exactly that.
2. **Trade-flow evidence.** Most explainers show price + volume. Mover reads
   the actual trade tape (buy vs sell share by count and by USD) — the one
   signal that separates a buy-driven rally from thin-liquidity noise.
3. **It says when it doesn't know.** Thin liquidity, launch spikes, and
   quote-side tokens (wSOL, USDC) each get an explicit, honest verdict instead
   of a confident-sounding hallucination. The quote-side case was caught and
   fixed during testing (see NOTES.md).
4. **Works fully keyless today.** The whole demo runs on the no-key
   GeckoTerminal public API. The free Analyst key (500k calls, 500 RPM) only
   raises limits — the entry never depends on it arriving.

## Hackathon requirements checklist

- [x] Public GitHub repo — **DONE:**
      [github.com/Atuyman/mover-long-tail](https://github.com/Atuyman/mover-long-tail)
      (no `.env.local` or keys committed).
- [x] Live app/demo — **DONE:**
      [mover-long-tail.vercel.app](https://mover-long-tail.vercel.app)
      (Vercel, free tier; verified loading with live pool data).
- [x] Demo video, max 3 min — **DONE:** `video/mover-demo.mp4` (2:11,
      1280x720, recorded 11 Dec from live data; upload to YouTube/Loom is the
      submitter's step).
- [x] README with setup steps + `.env.example` (no real keys) — this file.
- [x] "How CoinGecko API is used" + "How Solana is used" sections — below.
- [x] 2–4 screenshots or GIFs — **DONE:** `screenshots/` (5 captures, see below).
- [x] API-key claim form — **DONE:** submitted 12 Dec 2026, Analyst key
      received (valid to 31 Dec 2026; kept in the deployment environment,
      never committed).
- [x] "Data by CoinGecko API" attribution on every screen showing data.

## How CoinGecko API is used

All data flows through `src/lib/coingecko.ts`:

| Feature | Endpoint (keyless, GeckoTerminal) | Keyed equivalent |
|---|---|---|
| Newest Solana pools | `GET /networks/solana/new_pools` | `/v3/onchain/networks/solana/new_pools` |
| Trending pools | `GET /networks/solana/trending_pools` | `/v3/onchain/.../trending_pools` |
| Token + top pools | `GET /networks/solana/tokens/{addr}?include=top_pools` | same path on `/v3/onchain` |
| Recent trades | `GET /networks/solana/pools/{addr}/trades` | same |
| OHLCV candles | `GET /networks/solana/pools/{addr}/ohlcv/{day,hour}` | same |
| SOL/USD price | `GET /simple/price?ids=solana` (api.coingecko.com) | same + key header |

Keyless tier: ~5 calls/min shared IP. With `COINGECKO_API_KEY` set, the same
code switches to `pro-api.coingecko.com/api/v3/onchain` with the
`x-cg-pro-api-key` header (the hackathon key is an Analyst paid-tier key:
500k calls, 500 RPM — the Demo host/header would reject it). If a keyed call
ever fails, the request is retried keyless on GeckoTerminal, so the demo
never breaks because of a key problem. Megafilter / WebSocket (Analyst exclusives) are not used yet — a
possible day-3 upgrade for the scout.

## How Solana is used

Solana integration is onchain data, which the track rules explicitly accept:
every query is scoped to network `solana` (GeckoTerminal network id `solana`),
covering Raydium, Orca, Jupiter, Meteora, Pump.fun pools. Each explanation
links out to the token on Solscan. No wallet connection, no transactions —
the agent is a research agent (the track FAQ: "Does my agent have to trade?
No. Research, monitoring and reporting agents are just as welcome.").

## Setup

```bash
npm install
cp .env.example .env.local   # optional: add COINGECKO_API_KEY and/or GROQ_API_KEY
npm run dev                  # http://localhost:3000
```

Verify the data layer without the UI:

```bash
npm run smoke   # live calls to every upstream endpoint, keyless
```

Production build: `npm run build && npm start`. Deploy: `vercel --prod`.

## How it works

1. `POST /api/explain { token }` → `explainToken()` (`src/lib/analyzer.ts`):
   fetches token + top pools, picks the highest-volume pool **where the token
   is the base token**, pulls recent trades + 7 daily candles, computes
   24h/1h/7d change, buy share by count and by USD, liquidity, pool age.
2. Verdict engine (deterministic): `buy_driven` / `sell_driven` /
   `new_pool_spike` / `thin_liquidity_noise` / `flat` / `unclear`
   (incl. the quote-side case — token only ever the quote token in its pools).
3. `narrate()` (`src/lib/llm.ts`) optionally rephrases the evidence via Groq
   (`llama-3.3-70b-versatile`, free tier); without `GROQ_API_KEY`, or on any
   LLM failure, it falls back to a deterministic template. The LLM never sees
   anything but the computed evidence.
4. `GET /api/scout` → newest Solana pools ranked by |24h move| (60s server
   cache, so the keyless 5/min limit survives judge clicks).

## Screenshots

All captured 11 Dec 2026 from live CoinGecko data (no mocks):

![Home + new-pool scout](screenshots/01-home-scout-desktop.png)
![Explain TWO — launch spike verdict, evidence, trade tape](screenshots/02-explain-two-desktop.png)
![Explain wSOL — honest "unclear" verdict (quote-side token)](screenshots/03-explain-wsol-desktop.png)
![Home + scout on mobile](screenshots/04-home-scout-mobile.png)
![Explain TWO on mobile](screenshots/05-explain-two-mobile.png)

Demo video (2:11, 1280x720): [`video/mover-demo.mp4`](video/mover-demo.mp4) — follows the script outline below; upload to YouTube/Loom for submission.

## Demo script outline (max 3 min)

- 0:00–0:20 — The question: "A Solana token is up 100%+. Why? Guessing is
  how people lose money." Paste the TWO token address (live trending mover).
- 0:20–1:10 — The explanation appears: verdict ("Launch spike…"), the
  evidence table, each figure linked to its GeckoTerminal source. Click a
  source link to prove the numbers are live.
- 1:10–1:50 — The trade tape: buy vs sell share — "this is the signal most
  explainers skip." Then the scout: newest pools ranked, thin-liquidity
  warning on the top mover.
- 1:50–2:30 — The honest case: paste wSOL — "it refuses to invent a move
  explanation when the token only trades as the quote side."
- 2:30–3:00 — Architecture in one screen: CoinGecko onchain data in, verdict
  out, optional Groq narration, keyless by default / Analyst key for scale.
  Close on the repo + live link.

## Project structure

```
src/lib/coingecko.ts   CoinGecko/GeckoTerminal client (keyless <-> keyed switch)
src/lib/analyzer.ts    Explanation engine: verdicts, evidence, scout ranking
src/lib/llm.ts         Optional Groq narration with deterministic fallback
src/app/page.tsx       Single-page UI: explain form + scout
src/app/api/explain/route.ts  POST /api/explain
src/app/api/scout/route.ts    GET /api/scout (60s cache)
scripts/smoke.mjs      Live endpoint smoke test (no key needed)
NOTES.md               Dates, API-key form answers, day-by-day plan, risks
```

Data by CoinGecko API.
