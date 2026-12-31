"use client"
import { useState } from "react"
import { OptionChain } from "@/components/option-chain"
const groups = [
 {label:"Indian indices",items:[["^NSEI","NIFTY 50"],["^NSEBANK","BANK NIFTY"],["^BSESN","SENSEX"],["NIFTY_FIN_SERVICE.NS","FIN NIFTY"],["^BSEBANK","BANKEX"]]},
 {label:"Indian equities",items:[["RELIANCE.NS","Reliance Industries"],["TCS.NS","TCS"],["INFY.NS","Infosys"],["HDFCBANK.NS","HDFC Bank"],["ICICIBANK.NS","ICICI Bank"],["SBIN.NS","State Bank of India"]]},
 {label:"US equities & ETFs",items:[["AAPL","Apple"],["MSFT","Microsoft"],["NVDA","NVIDIA"],["AMZN","Amazon"],["GOOGL","Alphabet"],["TSLA","Tesla"],["SPY","SPDR S&P 500 ETF"],["QQQ","Invesco QQQ"]]},
]
export function OptionsTerminal(){
 const [symbol,setSymbol]=useState("^NSEI")
 return <section className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] overflow-hidden">
  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--line)] p-5">
   <label className="text-xs font-semibold flex flex-wrap items-center gap-3">Underlying instrument<select aria-label="Options underlying" value={symbol} onChange={e=>setSymbol(e.target.value)} className="rounded-lg bg-[var(--surface-alt)] border border-[var(--line)] min-w-[190px] px-3 py-2.5 text-sm font-semibold">{groups.map(g=><optgroup key={g.label} label={g.label}>{g.items.map(([code,label])=><option key={code} value={code}>{label}</option>)}</optgroup>)}</select></label>
   <span className="text-xs text-muted-foreground">Quote snapshots loaded on demand · no automatic polling</span>
  </div>
  <OptionChain key={symbol} symbol={symbol} insights/>
 </section>
}
