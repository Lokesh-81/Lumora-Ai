"use client"
import Link from "next/link"
import { useEffect, useRef, useState } from "react"
import type { Quote } from "@/lib/market"
import { formatCurrency } from "@/lib/currency"

export function MarketMarquee({ quotes, symbols }: { quotes: Quote[]; symbols?: string[] }) {
  const list = symbols ?? quotes.map(q => q.symbol)
  const [data, setData] = useState<Record<string, Quote>>(() => Object.fromEntries(quotes.map(q => [q.symbol, q])))
  const [paused, setPaused] = useState(false)
  const host = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!symbols?.length || !host.current) return
    let active = true, visible = false, index = 10, timer: ReturnType<typeof setTimeout> | undefined, controller: AbortController | undefined
    const observer = new IntersectionObserver(entries => { visible = entries[0]?.isIntersecting ?? false }, { rootMargin: "160px" })
    observer.observe(host.current)
    async function update() {
      if (!active) return
      if (visible && !document.hidden) {
        const batch = symbols!.slice(index, index + 10)
        index = index + 10 >= symbols!.length ? 0 : index + 10
        if (batch.length) {
          controller = new AbortController()
          try {
            const res = await fetch("/api/quote?summary=1&symbols=" + encodeURIComponent(batch.join(",")), { signal: controller.signal })
            if (res.ok) {
              const body = await res.json() as { quotes?: Quote[] }
              if (active && body.quotes) setData(old => ({ ...old, ...Object.fromEntries(body.quotes!.map(q => [q.symbol, q])) }))
            }
          } catch { /* A missing quote remains explicitly unavailable. */ }
        }
      }
      if(active) timer = setTimeout(update, 12000)
    }
    timer = setTimeout(update, 1500)
    return () => { active = false; observer.disconnect(); controller?.abort(); if(timer)clearTimeout(timer) }
  }, [symbols])
  if (!list.length) return null
  return <div ref={host} className="cin-ticker" aria-label="Market ticker">
    <div className={"cin-marquee" + (paused ? " paused" : "")}><div className="cin-marquee-track" style={{ animationDuration: Math.max(36, list.length * 2.25) + "s" }}>
      {[0,1].map(copy=><div className="cin-marquee-set" key={copy} aria-hidden={copy===1}>{list.map(symbol => {
        const q=data[symbol]
        return <Link key={symbol} href={"/markets?symbol="+encodeURIComponent(symbol)} tabIndex={copy===1?-1:undefined} className="cin-market-item"><strong>{symbol}</strong><span>{q?formatCurrency(q.price,q):"—"}</span><span className={q && q.changePercent<0?"cin-ticker-negative":""}>{q?(q.changePercent>=0?"+":"")+q.changePercent.toFixed(2)+"%":"—"}</span></Link>
      })}</div>)}
    </div></div><button type="button" onClick={()=>setPaused(p=>!p)} aria-label={paused?"Resume market ticker":"Pause market ticker"}>{paused?"▷":"Ⅱ"}</button>
  </div>
}
