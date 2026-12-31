"use client"
import {useState} from "react"
import {NewsPanel} from "./news-panel"
import Link from "next/link"
const popular=[["RELIANCE.NS","Reliance"],["TCS.NS","TCS"],["INFY.NS","Infosys"],["HDFCBANK.NS","HDFC Bank"],["AAPL","Apple"],["MSFT","Microsoft"],["NVDA","NVIDIA"],["TSLA","Tesla"]]
export function NewsWorkspace(){
 const [input,setInput]=useState("RELIANCE.NS"),[symbol,setSymbol]=useState(""),[error,setError]=useState("")
 function load(value:string){const normalized=value.trim().toUpperCase();if(!/^[A-Z0-9^_.=+-]{1,32}$/.test(normalized)){setError("Enter a valid ticker, such as RELIANCE.NS or AAPL.");return}setError("");setInput(normalized);setSymbol(normalized)}
 return <main className="rt-page"><header className="rt-header"><div><p className="rt-muted">Research / Stock news</p><h1>Stock news intelligence.</h1><p>Follow published company news, track events and request AI headline sentiment when you need it.</p></div><Link href="/market-tools" prefetch={false} className="rt-secondary">Research tools</Link></header>
 <form className="rt-toolbar" onSubmit={e=>{e.preventDefault();load(input)}}><label className="rt-field"><span>Instrument ticker</span><input value={input} maxLength={32} onChange={e=>setInput(e.target.value)} placeholder="RELIANCE.NS or AAPL" required/></label><button className="rt-primary">Load headlines</button></form>
 <div className="news-symbols" aria-label="Popular instruments">{popular.map(([ticker,name])=><button aria-pressed={symbol===ticker} className="rt-secondary" key={ticker} onClick={()=>load(ticker)}>{name}</button>)}</div>
 {error&&<p role="alert" className="rt-notice">{error}</p>}
 <section className="news-workspace">{symbol?<NewsPanel symbol={symbol} desk/>:<div className="rt-empty"><h2 className="font-heading text-lg font-bold">Choose a company to begin</h2><p className="rt-muted">Headlines are loaded on request. No automatic AI requests or market polling.</p></div>}</section><footer className="rt-footer">Published headlines are linked to their sources. Research and education only.</footer></main>
}
