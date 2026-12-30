import { Navbar } from "@/components/navbar"
import { CinematicHero, CinematicHome, CinematicFooter } from "@/components/cinematic-home"
import { MarketMarquee } from "@/components/market-marquee"
import { getHomeTickerInstruments } from "@/lib/market"

export default function HomePage() {
  const instruments = getHomeTickerInstruments()
  const quotes = [] as import("@/lib/market").Quote[]
  return <><Navbar/><main className="cin-landing"><CinematicHero/><MarketMarquee quotes={quotes} instruments={instruments}/><CinematicHome/></main><CinematicFooter/></>
}
