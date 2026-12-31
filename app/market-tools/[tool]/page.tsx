import { notFound } from "next/navigation"
import { Navbar } from "@/components/navbar"
import { MarketTools, type Tool } from "@/components/market-tools"
const tools=["screener","heatmap","strategy","backtest","calendar","compare","reports"] as const
export function generateStaticParams(){return tools.map(tool=>({tool}))}
export default async function Page({params}:{params:Promise<{tool:string}>}){const {tool}=await params;if(!tools.includes(tool as Tool))notFound();return <><Navbar/><MarketTools tool={tool as Tool}/></>}
