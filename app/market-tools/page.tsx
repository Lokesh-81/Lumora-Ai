import { Navbar } from "@/components/navbar"
import { MarketTools } from "@/components/market-tools"
export const metadata={title:"Research tools | Lumora AI",description:"Screen stocks, explore sectors, model option strategies and backtest."}
export default function Page(){return <><Navbar/><MarketTools tool="screener"/></>}
