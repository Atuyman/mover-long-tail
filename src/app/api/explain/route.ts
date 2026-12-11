import { NextResponse } from "next/server";
import { explainToken } from "@/lib/analyzer";
import { narrate } from "@/lib/llm";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// POST /api/explain { "token": "<solana mint address>" }
// Returns the structured explanation + optional LLM narration.
// Rate-limit note: keyless GeckoTerminal is ~5 calls/min shared IP, so the
// route does 3-4 upstream calls per request (token+pools, trades, OHLCV).
// With COINGECKO_API_KEY set (Analyst key, 500 RPM) this is not a constraint.
export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { token?: string };
    const token = (body.token ?? "").trim();
    if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(token)) {
      return NextResponse.json(
        { error: "Provide a valid Solana token mint address." },
        { status: 400 },
      );
    }
    const explanation = await explainToken(token);
    const narration = await narrate(explanation);
    return NextResponse.json({ ...explanation, narration: narration.text, narrationVia: narration.via });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: msg }, { status: 502 });
  }
}
