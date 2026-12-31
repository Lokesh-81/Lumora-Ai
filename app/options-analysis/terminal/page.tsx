import type { Metadata } from "next"
import { Navbar } from "@/components/navbar"
import { CinematicFooter } from "@/components/cinematic-home"
import { OptionsTerminal } from "@/components/options-terminal"
export const metadata:Metadata={title:"F&O Research Dashboard | Lumora AI",description:"Research options contracts, expiries, Greeks, open interest and hypothetical expiry payoffs."}
export default function Page(){
 return <><Navbar/><main className="max-w-[1560px] mx-auto px-4 sm:px-8 lg:px-12 py-10 space-y-6">
   <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs uppercase tracking-widest text-muted-foreground mb-3">Derivatives research</p><h1 className="text-4xl md:text-5xl font-heading font-bold tracking-tight">F&O dashboard.</h1><p className="mt-3 text-muted-foreground max-w-2xl">Explore options expiry analytics, open interest, volatility and contract-level Greeks. Choose a listed underlying and expiry to investigate the available provider snapshot.</p></div><a href="/options-analysis" className="cin-btn">Options guide ↗</a></div>
   <OptionsTerminal/>
   <p className="text-xs text-muted-foreground">Research and education only. Quotes may be delayed. Options carry significant financial risk; Lumora does not place orders or connect to your trading account.</p>
 </main><CinematicFooter/></>
}
