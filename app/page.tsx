import { Navbar } from "@/components/navbar"
import { CinematicHero, CinematicHome, CinematicFooter } from "@/components/cinematic-home"
import { MarketMarquee } from "@/components/market-marquee"
import { getHomeTickerSymbols } from "@/lib/market"

export default function HomePage() {
  const symbols = getHomeTickerSymbols()
  const quotes = [] as import("@/lib/market").Quote[]
  return <><Navbar/><main className="cin-landing"><CinematicHero/><MarketMarquee quotes={quotes} symbols={symbols}/><CinematicHome/></main><CinematicFooter/></>
}
