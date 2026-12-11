# Mover — Long Tail hackathon notes

## Concept

**Mover — "Why did it move?"** A Solana token explainer agent. One flow: paste
a Solana mint address → live CoinGecko onchain data (price, volume, trade-tape
buy/sell flow, liquidity, pool age, 7d candles) → a deterministic, sourced
verdict (buy-driven / sell-driven / launch spike / thin-liquidity noise / flat
/ honest "don't know"). Plus a new-pool scout: newest Solana pools ranked by
24h move with a one-line risk read. Optional Groq narration rephrases only the
computed evidence; without a key it falls back to a template. No wallet, no
trades — a research agent, which the track FAQ explicitly welcomes.

## Track

**AI Agents** — "Build agents that do real work with live market and onchain
data: research, monitoring, decisions and actions on Solana." Judging:
usefulness, CoinGecko data driving the product, end-to-end execution, Solana
integration, design/demo. Track lens: "does it act reliably on its own, and
are its answers grounded in data?" 5 winners per track. Prizes: 1st $3,000
USDC + 1-yr Lite plan ($5,988), 2nd $2,000 USDC + Lite, 3rd $1,250 USDC +
Lite, 4th/5th 1-yr Analyst plan ($1,548, no cash). 406 submissions in this
track (most crowded of the five). Solo entry allowed; project must be new
(built since 1 Dec 2026); one project, one track; AI-written code allowed;
never commit API keys (leaked keys = disqualified).

Fallback: **Consumer Apps** only if AI Agents proves unbuildable — no such
reason found; the scaffold builds, runs, and explains live tokens end to end.
Do NOT switch silently.

## Key dates (WIB = UTC+7)

| Event | UTC | WIB |
|---|---|---|
| Build window | 1–15 Dec 2026 | 1–16 Dec 2026 |
| **API-key claim form closes** | **12 Dec 23:59 UTC** | **13 Dec 06:59 WIB** |
| Submit closes | 15 Dec 23:59 UTC | 16 Dec 06:59 WIB |
| Results | 22 Dec 2026 | 22 Dec 2026 |
| Analyst key valid until | 31 Dec 2026 | 31 Dec 2026 |

## API-key claim form — copy-paste answers

Form: https://tally.so/r/4arjxO ("CoinGecko API × Superteam Solana Hackathon |
Claim your Analyst access"). Fields seen on the live form (11 Dec 2026):

- **Email:** rahmanfatur047@gmail.com (key is emailed here)
- **Name:** Fatur Rahman
- **X handle (optional):** @Faturra0x0
- **Superteam Earn profile link:** [FILL IN — user's Superteam profile URL; required, used to match registration to participation]
- **GitHub profile URL (optional):** https://github.com/Atuyman
- **Country of residence:** Indonesia (required, eligibility check)

Correction to the brief: the form does **NOT** ask for a track. The track is
chosen at project submission on Superteam Earn, not in this form. What it
gives: Analyst plan key, 500k calls, 500 RPM, REST + WebSocket, free until
31 Dec. No webhooks in hackathon access (email support@coingecko.com with
subject "[Hackathon] Webhook access" if needed — not needed for Mover).

**Do this first, by 13 Dec 06:59 WIB.** The entry works keyless without it,
but the key removes the 5/min shared-IP ceiling for the live demo + judging.

## Live verification (from this VM, 11 Dec 2026 ~04:20–04:45 WIB)

`npm run smoke` — all HTTP 200, keyless, no signup:

- `GET api.geckoterminal.com/api/v2/networks/solana/trending_pools` — 200,
  top pool TWO/SOL +137.5% 24h at time of check.
- `GET .../networks/solana/new_pools` — 200, newest pool SHL/SOL created
  2026-12-10T21:21:53Z.
- `GET .../networks/solana/tokens/So111...1112?include=top_pools` — 200,
  Wrapped SOL, $59.17.
- `GET api.coingecko.com/api/v3/simple/price?ids=solana` — 200, SOL $58.73–58.83.
- `GET .../pools/{addr}/trades` — 200, latest trade buy $28.93.
- `GET .../pools/{addr}/ohlcv/day?aggregate=1&limit=7` — 200, 2 candles.
- `GET api.coingecko.com/api/v3/onchain/...` WITHOUT key — **401, as expected**
  (proves the keyed path is real and keyless code must not call it).

End-to-end (`npm run build` ✓, production server, live `/api/explain`):

- TWO (`7jHGjfwer6d7eMjvPuHJdxpRxsQk7TDZ7BxVyHEFpump`): price $0.00131,
  +117.7% 24h, verdict `new_pool_spike` (pool 33h old). Correct.
- wSOL: price $59.17 (correct SOL price), 24h honestly `null`, verdict
  `unclear` with quote-side explanation. Correct — see bug note below.

## Bug found & fixed during scaffolding

**Quote-side pool bug.** First version picked the highest-volume top pool and
read `base_token_price_usd` as the token's price. For wSOL that picked
MONERO/SOL and reported MONERO's price ($290) as SOL's. Fix
(`src/lib/analyzer.ts`): price always comes from the token record
(`token.price_usd`); pool change/volume/trades/OHLCV are used only when the
token is the pool's **base** token; when it is only ever the quote side, the
explanation says so explicitly instead of inventing a move. Lesson: never
trust a pool's base price for an arbitrary token — verify base vs quote.

## Build plan (day-by-day to 15 Dec)

- **Thu 11 Dec (today):** scaffold done (this dir). User: submit API-key
  claim form (answers above) + create Superteam Earn profile if missing.
  Agent: create public GitHub repo, push, deploy Vercel.
- **Fri 12 Dec:** polish UI (loading states, mobile), add 2–4 screenshots,
  record demo video (script in README). Claim-form deadline 23:59 UTC.
- **Sat 13 Dec:** wire the Analyst key in (verify `/v3/onchain` works keyed,
  confirm identical responses), add megafilter to the scout if time allows,
  dry-run the full judge flow from a clean checkout (README steps only).
- **Sun 14 Dec:** buffer — fix whatever the dry run exposed, re-record demo
  if needed, final README pass, "Data by CoinGecko API" attribution check.
- **Mon 15 Dec:** submit on Superteam Earn before 23:59 UTC (06:59 WIB
  16 Dec): repo link, live app link, demo video, project name, CoinGecko API
  role, Solana usage, team X handles. Submit early in the day, not at night.

## Risks

1. **Biggest risk: the keyless 5 calls/min shared-IP limit during judging.**
   One explain call = 3–4 upstream calls (token+pools, trades, OHLCV). A judge
   clicking explain twice in a minute, or the shared IP being busy, can 429
   and make the demo look broken. Mitigations already in place: scout cached
   60s server-side; trades/OHLCV failures degrade gracefully (explanation
   still renders, notes the missing tape). **De-risk fully: get the Analyst
   key (form by 13 Dec 06:59 WIB) and set COINGECKO_API_KEY on the deployed
   app — 500 RPM removes the ceiling entirely.** If the key never arrives,
   add a server-side response cache per token (60–120s) as well.
2. **406 submissions in AI Agents; "Why did it move?" is the track page's
   own idea #2.** Differentiation is grounding + trade tape + honest
   "don't know" — the demo must show all three, in that order.
3. **GeckoTerminal data gaps for tiny pools** (null FDV/market cap on fresh
   pools, 1–2 candles only). Handled: nulls render as "n/a", verdicts use
   what exists; never fabricate.
4. **Groq narration is optional but a demo dependency risk if misconfigured.**
   It is not: no key → template fallback, any failure → template fallback.
   Never let the LLM path break the page.
5. **Deadline discipline.** Submit closes 15 Dec 23:59 UTC = 16 Dec 06:59
   WIB — a morning deadline in WIB. Submit on 15 Dec daytime WIB, not
   overnight.

## Ship-out status (11 Dec 2026 ~06:45 WIB, coordinator)

- User picked Mover over MoveScope (06:21 WIB). MoveScope PARKED, not submitted.
- UI polish done (commit 06866be): verdict chips, skeleton loading, mobile
  layout, scout auto-load. `npm run build` 0 errors; `npm run smoke` all 200
  keyless (SOL $58.03), /v3/onchain w/o key 401 as expected.
- Screenshots: `screenshots/` (5, desktop + mobile, live data).
- Demo video: `video/mover-demo.mp4` (2:11, 1280x720, -16.17 LUFS).
  One 429 hit during capture (keyless ceiling) — paced 75s, no fake data.
- README checklist updated; screenshots section added.
- STILL OPEN (parent/user): create public repo `Atuyman/mover-long-tail`
  (browser; connector cannot create repos), add to GitHub App install
  181893157, push, set About; deploy Vercel (CLI not logged in on this VM —
  use dashboard import after repo exists); Earn account (Cloudflare manual);
  Analyst key claim (closes 13 Dec 06:59 WIB); submit on Earn before
  16 Dec 06:59 WIB; upload demo video to YouTube/Loom.
