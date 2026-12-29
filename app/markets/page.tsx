import Link from "next/link"
import { ArrowLeft } from "lucide-react"
import { LumoraMark } from "@/components/lumora-mark"
import { ThemeToggle } from "@/components/theme-toggle"
import { Navbar } from "@/components/navbar"
import { MarketExplorer } from "@/components/market-explorer"

export const metadata = {
  title: "Markets Terminal — Real-Time Stock & Options Explorer | Lumora AI",
  description:
    "Live market quotes, interactive candlestick charts, multi-period technical indicators, dynamic option chains, and on-demand AI analysis for global and Indian equities.",
  alternates: {
    canonical: "https://www.lumoraai.in/markets",
  },
  openGraph: {
    title: "Markets Terminal — Lumora AI",
    description:
      "Live quotes, technical indicators, dynamic option chains, and AI stock analysis.",
    url: "https://www.lumoraai.in/markets",
    type: "website",
    images: [{ url: "https://www.lumoraai.in/lumora-logo.png" }],
  },
}

export default async function MarketsPage({ searchParams }: { searchParams?: Promise<{ symbol?: string }> }) {
  const params = await searchParams
  const symbol = params?.symbol?.toUpperCase() || "AAPL"

  return (
    <>
      <Navbar />

      <main className="relative z-10 overflow-x-clip">
        <div className="relative mx-auto w-full max-w-[1500px] px-6 pb-2 pt-8">
          <div className="pointer-events-none absolute -inset-40 opacity-40" style={{ background: 'radial-gradient(circle at 30% 0%, var(--gold-glow-strong), transparent 60%)' }} />
          <div className="relative">
            <p className="subheading"><span className="dot-gold" /> Markets Terminal</p>
            <h1 className="title mt-3 text-[var(--text-primary)]">
              Market explorer
            </h1>
            <p className="body mt-3 text-[var(--text-secondary)]">
              Live quotes, interactive charts, and technical indicators — paired with on-demand AI analysis for global
              equities, indices, and crypto.
            </p>
          </div>
        </div>
        <MarketExplorer initialSymbol={symbol} />
      </main>
    </>
  )
}
