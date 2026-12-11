import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Mover — Why did it move? | Solana token explainer",
  description:
    "Paste a Solana token address. Mover explains the move with live CoinGecko onchain data — price, volume, buy/sell flow, liquidity — every figure sourced.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", margin: 0, background: "#0b0e14", color: "#e6e9ef" }}>
        <style>{`
          @keyframes mover-pulse {
            0%, 100% { opacity: 1; }
            50% { opacity: 0.45; }
          }
          .mover-skeleton {
            background: #1a1f2b;
            border-radius: 6px;
            animation: mover-pulse 1.4s ease-in-out infinite;
          }
          .mover-form {
            display: flex;
            gap: 8px;
            flex-wrap: wrap;
          }
          .mover-form input {
            flex: 1 1 240px;
            min-width: 0;
          }
          .mover-form button {
            flex-shrink: 0;
          }
          @media (max-width: 560px) {
            .mover-form {
              flex-direction: column;
            }
            .mover-form input,
            .mover-form button {
              width: 100%;
            }
            .evidence-table,
            .evidence-table tbody,
            .evidence-table tr,
            .evidence-table td {
              display: block;
              width: 100%;
            }
            .evidence-table tr {
              padding: 8px 0;
            }
            .evidence-table td {
              padding: 2px 0 !important;
            }
            .evidence-table td:last-child {
              text-align: left !important;
            }
          }
        `}</style>
        {children}
      </body>
    </html>
  );
}
