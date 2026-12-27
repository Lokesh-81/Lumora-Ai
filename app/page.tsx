import { Navbar } from "@/components/navbar"
import { CinematicHero, CinematicHome, CinematicFooter } from "@/components/cinematic-home"
import { MarketMarquee } from "@/components/market-marquee"
import { getQuotes, getHomeTickerSymbols } from "@/lib/market"

export default async function HomePage() {
  const symbols = getHomeTickerSymbols()
  const quotes = await getQuotes(symbols.slice(0, 10), { withFundamentals: false }).catch(() => [])
  return <><Navbar/><main className="cin-landing"><CinematicHero/><MarketMarquee quotes={quotes} symbols={symbols}/><CinematicHome/></main><CinematicFooter/></>
}
