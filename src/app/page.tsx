"use client";

import { useEffect, useState } from "react";

type Explanation = {
  tokenName: string;
  tokenSymbol: string;
  poolName: string;
  dex: string;
  priceUsd: string;
  change24h: number | null;
  verdict: string;
  verdictKind: string;
  bullets: string[];
  evidence: { label: string; value: string; source: string }[];
  sources: { label: string; url: string }[];
  narration: string;
  narrationVia: string;
  error?: string;
};

type ScoutItem = {
  name: string;
  poolAddress: string;
  priceUsd: string | null;
  move24h: number | null;
  liquidityUsd: string | null;
  read: string;
  url: string;
};

const EXAMPLES = [
  { label: "TWO (top trending mover)", address: "7jHGjfwer6d7eMjvPuHJdxpRxsQk7TDZ7BxVyHEFpump" },
  { label: "Wrapped SOL", address: "So11111111111111111111111111111111111111112" },
];

const VERDICT_CHIP: Record<string, { bg: string; color: string; border: string }> = {
  buy_driven: { bg: "#052e16", color: "#4ade80", border: "#22c55e" },
  sell_driven: { bg: "#450a0a", color: "#f87171", border: "#ef4444" },
  new_pool_spike: { bg: "#451a03", color: "#fbbf24", border: "#f59e0b" },
  thin_liquidity_noise: { bg: "#1f2937", color: "#facc15", border: "#eab308" },
  flat: { bg: "#1f2937", color: "#9ca3af", border: "#4b5563" },
  unclear: { bg: "#1f2937", color: "#9ca3af", border: "#4b5563" },
};

function changeColor(v: number | null): string {
  if (v === null) return "#9aa3b2";
  return v >= 0 ? "#4ade80" : "#ff6b6b";
}

function fmtChange(v: number | null): string {
  if (v === null) return "n/a";
  return `${v >= 0 ? "+" : ""}${v.toFixed(1)}%`;
}

export default function Home() {
  const [token, setToken] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<Explanation | null>(null);
  const [scout, setScout] = useState<ScoutItem[] | null>(null);
  const [scoutLoading, setScoutLoading] = useState(false);
  const [scoutError, setScoutError] = useState("");
  const [error, setError] = useState("");

  async function explain(address: string) {
    setLoading(true);
    setError("");
    setResult(null);
    try {
      const res = await fetch("/api/explain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: address.trim() }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Explain failed");
      setResult(json);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Explain failed");
    } finally {
      setLoading(false);
    }
  }

  async function loadScout() {
    setScoutLoading(true);
    setScoutError("");
    try {
      const res = await fetch("/api/scout");
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Scout failed");
      setScout(json.items);
    } catch (e) {
      setScoutError(e instanceof Error ? e.message : "Scout failed");
    } finally {
      setScoutLoading(false);
    }
  }

  useEffect(() => {
    loadScout();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const chip = VERDICT_CHIP[result?.verdictKind ?? ""] ?? VERDICT_CHIP.unclear;

  return (
    <main style={{ maxWidth: 760, margin: "0 auto", padding: "32px 16px 64px" }}>
      <header style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10, marginBottom: 4 }}>
        <h1 style={{ fontSize: 32, margin: 0 }}>Mover</h1>
        <span
          style={{
            fontSize: 12,
            fontWeight: 700,
            padding: "4px 10px",
            borderRadius: 999,
            background: "#1a1f2b",
            color: "#6cb8ff",
            border: "1px solid #2a3140",
            whiteSpace: "nowrap",
          }}
        >
          AI Agents · Long Tail Hackathon
        </span>
        <a
          href="https://github.com/Atuyman/mover-long-tail"
          target="_blank"
          rel="noreferrer"
          style={{ fontSize: 13, color: "#6cb8ff", marginLeft: "auto", whiteSpace: "nowrap" }}
        >
          GitHub ↗
        </a>
      </header>
      <p style={{ color: "#9aa3b2", marginTop: 0 }}>
        Why did it move? Paste a Solana token address — Mover explains the move
        with live CoinGecko onchain data. Every figure links to its source.
      </p>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          explain(token);
        }}
        className="mover-form"
      >
        <input
          value={token}
          onChange={(e) => setToken(e.target.value)}
          placeholder="Solana token mint address…"
          spellCheck={false}
          style={{ padding: "10px 12px", borderRadius: 8, border: "1px solid #2a3140", background: "#12161f", color: "#e6e9ef" }}
        />
        <button
          type="submit"
          disabled={loading || !token.trim()}
          style={{
            padding: "10px 18px",
            borderRadius: 8,
            border: 0,
            background: loading || !token.trim() ? "#1a2b20" : "#1db954",
            color: loading || !token.trim() ? "#6b7484" : "#04120a",
            fontWeight: 700,
            cursor: loading || !token.trim() ? "not-allowed" : "pointer",
            opacity: loading || !token.trim() ? 0.6 : 1,
          }}
        >
          {loading ? "Checking…" : "Explain"}
        </button>
      </form>

      <p style={{ fontSize: 13, color: "#9aa3b2" }}>
        Try:{" "}
        {EXAMPLES.map((ex) => (
          <button
            key={ex.address}
            onClick={() => {
              setToken(ex.address);
              explain(ex.address);
            }}
            style={{ background: "none", border: 0, color: "#6cb8ff", cursor: "pointer", textDecoration: "underline", padding: 0 }}
          >
            {ex.label}
          </button>
        ))}
        {" "}· or pick a mover from the scout below.
      </p>

      {error && <p style={{ color: "#ff6b6b" }}>{error}</p>}

      {loading && (
        <section aria-busy="true" style={{ marginTop: 24, border: "1px solid #2a3140", borderRadius: 12, padding: 16, background: "#12161f" }}>
          <div className="mover-skeleton" style={{ height: 24, width: "55%", marginBottom: 10 }} />
          <div className="mover-skeleton" style={{ height: 14, width: "80%", marginBottom: 16 }} />
          <div className="mover-skeleton" style={{ height: 28, width: 160, marginBottom: 16 }} />
          <div className="mover-skeleton" style={{ height: 14, width: "100%", marginBottom: 8 }} />
          <div className="mover-skeleton" style={{ height: 14, width: "92%", marginBottom: 8 }} />
          <div className="mover-skeleton" style={{ height: 14, width: "70%", marginBottom: 16 }} />
          <div className="mover-skeleton" style={{ height: 34, width: "100%", marginBottom: 8 }} />
          <div className="mover-skeleton" style={{ height: 34, width: "100%", marginBottom: 8 }} />
          <div className="mover-skeleton" style={{ height: 34, width: "100%" }} />
        </section>
      )}

      {result && (
        <section style={{ marginTop: 24, border: "1px solid #2a3140", borderRadius: 12, padding: 16, background: "#12161f" }}>
          <h2 style={{ margin: "0 0 4px" }}>
            {result.tokenName} ({result.tokenSymbol})
          </h2>
          <p style={{ margin: "0 0 12px", color: "#9aa3b2", fontSize: 14 }}>
            {result.poolName} · {result.dex} · ${Number(result.priceUsd).toPrecision(4)}{" "}
            <span style={{ color: changeColor(result.change24h), fontWeight: 600 }}>
              ({fmtChange(result.change24h)} 24h)
            </span>
          </p>
          <p style={{ margin: "0 0 12px" }}>
            <span
              style={{
                display: "inline-block",
                padding: "6px 12px",
                borderRadius: 999,
                fontSize: 14,
                fontWeight: 700,
                background: chip.bg,
                color: chip.color,
                border: `1px solid ${chip.border}`,
              }}
            >
              {result.verdict}
            </span>
          </p>
          <p style={{ whiteSpace: "pre-wrap" }}>{result.narration}</p>
          <ul>
            {result.bullets.map((b, i) => (
              <li key={i} style={{ marginBottom: 6 }}>{b}</li>
            ))}
          </ul>
          <h3 style={{ fontSize: 14, marginBottom: 6 }}>Evidence</h3>
          <table className="evidence-table" style={{ width: "100%", fontSize: 14, borderCollapse: "collapse" }}>
            <tbody>
              {result.evidence.map((e) => {
                const isChange = /24h/i.test(e.label) && /^[+-]?\d/.test(e.value.trim());
                const valueColor = isChange
                  ? (e.value.trim().startsWith("-") ? "#ff6b6b" : "#4ade80")
                  : undefined;
                return (
                  <tr key={e.label} style={{ borderTop: "1px solid #232936" }}>
                    <td style={{ padding: "6px 8px 6px 0", color: "#9aa3b2" }}>{e.label}</td>
                    <td style={{ padding: 6, color: valueColor, fontWeight: isChange ? 600 : undefined }}>{e.value}</td>
                    <td style={{ padding: 6, textAlign: "right" }}>
                      <a href={e.source} target="_blank" rel="noreferrer" style={{ color: "#6cb8ff" }}>source ↗</a>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p style={{ fontSize: 13, marginTop: 12 }}>
            {result.sources.map((s, i) => (
              <span key={s.url}>
                {i > 0 && " · "}
                <a href={s.url} target="_blank" rel="noreferrer" style={{ color: "#6cb8ff" }}>{s.label} ↗</a>
              </span>
            ))}
            <span style={{ color: "#9aa3b2" }}> · narration via {result.narrationVia}</span>
          </p>
        </section>
      )}

      <section style={{ marginTop: 32 }}>
        <h2 style={{ fontSize: 20 }}>New-pool scout</h2>
        <p style={{ color: "#9aa3b2", marginTop: 0 }}>
          Newest Solana pools, ranked by 24h move, with a one-line read each.
        </p>
        <button
          onClick={loadScout}
          disabled={scoutLoading}
          style={{
            padding: "8px 16px",
            borderRadius: 8,
            border: "1px solid #2a3140",
            background: scoutLoading ? "#12161f" : "#1a1f2b",
            color: scoutLoading ? "#6b7484" : "#e6e9ef",
            cursor: scoutLoading ? "not-allowed" : "pointer",
            opacity: scoutLoading ? 0.6 : 1,
          }}
        >
          {scoutLoading ? "Scanning…" : "Refresh scout"}
        </button>
        {scoutError && <p style={{ color: "#ff6b6b" }}>{scoutError}</p>}
        {scoutLoading && !scout && (
          <ul style={{ listStyle: "none", padding: 0, marginTop: 16 }}>
            {[0, 1, 2].map((i) => (
              <li key={i} style={{ border: "1px solid #2a3140", borderRadius: 10, padding: 12, marginBottom: 10, background: "#12161f" }}>
                <div className="mover-skeleton" style={{ height: 16, width: "40%", marginBottom: 8 }} />
                <div className="mover-skeleton" style={{ height: 12, width: "90%", marginBottom: 6 }} />
                <div className="mover-skeleton" style={{ height: 12, width: "60%" }} />
              </li>
            ))}
          </ul>
        )}
        {scout && (
          <ul style={{ listStyle: "none", padding: 0, marginTop: 16 }}>
            {scout.map((s) => (
              <li key={s.poolAddress} style={{ border: "1px solid #2a3140", borderRadius: 10, padding: 12, marginBottom: 10, background: "#12161f" }}>
                <strong>{s.name}</strong>{" "}
                <span style={{ color: changeColor(s.move24h), fontWeight: 600 }}>
                  {fmtChange(s.move24h)}
                </span>
                <p style={{ margin: "6px 0" }}>{s.read}</p>
                <a href={s.url} target="_blank" rel="noreferrer" style={{ color: "#6cb8ff", fontSize: 13 }}>GeckoTerminal ↗</a>
              </li>
            ))}
          </ul>
        )}
      </section>

      <footer style={{ marginTop: 40, fontSize: 12, color: "#6b7484" }}>
        Data by CoinGecko API. Prices and pool data come from CoinGecko / GeckoTerminal.
      </footer>
    </main>
  );
}
