"use client"
import { usePathname } from "next/navigation"
import { useEffect,useRef,useState,type ReactNode } from "react"

const LABELS:Record<string,string>={"/":"Lumora AI","/markets":"Markets","/dashboard":"Overview","/chat":"AI Research","/portfolio":"Portfolio","/watchlist":"Watchlist","/trade-planner":"Trade Planner","/options-analysis":"Options AI","/ai-stock-analysis":"AI Analysis"}
export function PageTransition({children}:{children:ReactNode}){
  const pathname=usePathname()
  const previous=useRef(pathname)
  const [wipe,setWipe]=useState<string|null>(null)
  useEffect(()=>{
    if(previous.current===pathname)return
    previous.current=pathname
    if(window.matchMedia("(prefers-reduced-motion: reduce)").matches)return
    setWipe(pathname)
    const timer=setTimeout(()=>setWipe(x=>x===pathname?null:x),870)
    return()=>clearTimeout(timer)
  },[pathname])
  const label=wipe&&(LABELS[wipe]??wipe.split("/").filter(Boolean).pop()?.split("-").map(s=>s[0]?.toUpperCase()+s.slice(1)).join(" ")??"Lumora AI")
  return <><div className="lumora-route-content" key={pathname}>{children}</div>{wipe&&<div className="lumora-route-wipe" key={wipe} aria-hidden="true"><div className="lumora-route-sheet"/><div className="lumora-route-label">{label}<i/></div></div>}</>
}
