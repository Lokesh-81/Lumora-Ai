"use client"
import Link from "next/link"
import { useEffect,useMemo,useRef,useState } from "react"
import type {Quote} from "@/lib/market"
import {formatCurrency} from "@/lib/currency"
const BATCH_SIZE=25
export function MarketMarquee({quotes,instruments}:{quotes:Quote[];instruments:{symbol:string;label:string;type:string}[]}){
 const symbols=useMemo(()=>instruments.map(i=>i.symbol),[instruments]),list=instruments,[data,setData]=useState<Record<string,Quote>>(()=>Object.fromEntries(quotes.map(q=>[q.symbol,q]))),[paused,setPaused]=useState(false)
 const host=useRef<HTMLDivElement>(null),nextBatch=useRef(0),lastRequest=useRef(0),delay=useRef(180000)
 useEffect(()=>{
  if(!symbols?.length||!host.current||paused)return
  let alive=true,visible=false,timer:ReturnType<typeof setTimeout>|undefined,controller:AbortController|undefined
  function allowed(){return alive&&visible&&!document.hidden}
  function schedule(){if(timer)clearTimeout(timer);if(!allowed()){controller?.abort();return}if(controller)return;timer=setTimeout(update,Math.max(0,lastRequest.current+delay.current-Date.now()))}
  async function update(){
   if(!allowed()||controller)return
   controller=new AbortController();lastRequest.current=Date.now()
   const batch=nextBatch.current
   try{
    const res=await fetch("/api/market-tape?batch="+batch,{signal:controller.signal})
    if(res.ok){const body=await res.json() as {quotes?:Quote[];batchCount?:number};if(alive&&body.quotes?.length){const mapped=Object.fromEntries(body.quotes.map(q=>[q.symbol,q]));setData(old=>({...old,...mapped}));delay.current=body.quotes.every(q=>q.marketState==="CLOSED")?600000:180000;nextBatch.current=(batch+1)%Math.ceil(symbols!.length/BATCH_SIZE)}}
    else if(res.status===503){delay.current=600000;nextBatch.current=(batch+1)%Math.ceil(symbols.length/BATCH_SIZE)}else if(res.status===429)delay.current=Math.max(300000,Number(res.headers.get("Retry-After")||60)*1000)
   }catch{/* No fabricated quotes or hidden retry storm. */}
   finally{controller=undefined;schedule()}
  }
  const observer=new IntersectionObserver(entries=>{visible=entries[0]?.isIntersecting??false;schedule()},{rootMargin:"0px"});observer.observe(host.current)
  document.addEventListener("visibilitychange",schedule)
  return()=>{alive=false;observer.disconnect();document.removeEventListener("visibilitychange",schedule);if(timer)clearTimeout(timer);controller?.abort()}
 },[symbols,paused])
 if(!list.length)return null
 return <div ref={host} className="cin-ticker" aria-label="Market ticker">
  <div className={"cin-marquee"+(paused?" paused":"")}><div className="cin-marquee-track" style={{animationDuration:Math.max(36,list.length*2.4)+"s"}}>
   {[0,1].map(copy=><div className="cin-marquee-set" key={copy} aria-hidden={copy===1}>{list.map(({symbol,label,type})=>{
    const q=data[symbol];return <Link prefetch={false} key={symbol} href={"/markets?symbol="+encodeURIComponent(symbol)} tabIndex={copy===1?-1:undefined} className="cin-market-item" title={`${type === "INDEX" ? "Market index" : "Market instrument"} · ${symbol} · ${q?`Quote as of ${new Date(q.updatedAt).toLocaleTimeString()} (may be delayed)`:"Quote unavailable"}`}><strong>{label}</strong><span>{q?(type==="INDEX"?q.price.toLocaleString(undefined,{maximumFractionDigits:2,minimumFractionDigits:2})+" pts":formatCurrency(q.price,q)):"—"}</span><span className={q&&q.changePercent<0?"cin-ticker-negative":""}>{q?(q.changePercent>=0?"+":"")+q.changePercent.toFixed(2)+"%":"—"}</span></Link>
   })}</div>)}
  </div></div><button type="button" onClick={()=>setPaused(p=>!p)} aria-label={paused?"Resume market ticker":"Pause market ticker"}>{paused?"▷":"Ⅱ"}</button>
 </div>
}
