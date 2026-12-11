// Mover — optional LLM narration layer.
// The explanation engine (analyzer.ts) is the source of truth: it computes
// verdict + bullets from live data. This module only rephrases that evidence
// into readable prose. It NEVER receives anything but the computed evidence,
// and the prompt forbids inventing numbers — every figure in the output must
// already exist in the evidence. If no LLM key is configured (or the call
// fails), narration falls back to the deterministic template, so the demo
// never depends on an LLM being up.
//
// Provider: Groq (free tier, llama-3.3-70b-versatile). Set GROQ_API_KEY in
// .env.local. No key is committed; .env.example lists the placeholder only.

import type { Explanation } from "./analyzer";

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const MODEL = "llama-3.3-70b-versatile";

function templateNarration(e: Explanation): string {
  const lines = [
    `${e.tokenName} (${e.tokenSymbol}) is ${e.change24h === null ? "flat" : `${e.change24h >= 0 ? "up" : "down"} ${Math.abs(e.change24h).toFixed(1)}% in 24h`} at $${Number(e.priceUsd).toPrecision(4)} on ${e.dex}.`,
    e.verdict,
    ...e.bullets,
  ];
  return lines.join("\n");
}

export async function narrate(e: Explanation): Promise<{ text: string; via: "groq" | "template" }> {
  const key = process.env.GROQ_API_KEY;
  if (!key) return { text: templateNarration(e), via: "template" };

  const evidenceBlock = e.evidence
    .map((x) => `- ${x.label}: ${x.value}`)
    .join("\n");
  const prompt = [
    `You explain why a Solana token moved, using ONLY the evidence below.`,
    `Do not invent any number, date, wallet, or event. If the evidence does not explain the move, say so plainly.`,
    `Write 3 short sentences, plain English, then keep the verdict line as-is.`,
    ``,
    `Token: ${e.tokenName} (${e.tokenSymbol})`,
    `Evidence:\n${evidenceBlock}`,
    `Verdict: ${e.verdict}`,
    `Bullets:\n${e.bullets.map((b) => `- ${b}`).join("\n")}`,
  ].join("\n");

  try {
    const res = await fetch(GROQ_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: MODEL,
        temperature: 0.2,
        max_tokens: 400,
        messages: [
          { role: "system", content: "You are a market analyst. You only report numbers given to you. You never speculate about causes not in the evidence." },
          { role: "user", content: prompt },
        ],
      }),
    });
    if (!res.ok) throw new Error(`Groq ${res.status}`);
    const json = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const text = json.choices?.[0]?.message?.content?.trim();
    if (!text) throw new Error("empty Groq response");
    return { text, via: "groq" };
  } catch {
    return { text: templateNarration(e), via: "template" };
  }
}
