"use client"
import {useEffect,useRef,useState} from "react"
import {crossesCspBoundary} from "@/components/security-boundary"
import {useRouter} from "next/navigation"
import {Search,ArrowUpRight,X} from "lucide-react"
const pages=[["Markets","/markets"],["AI Analysis","/ai-stock-analysis"],["AI Research","/chat"],["Options","/options-analysis"],["Watchlist","/watchlist"],["Portfolio","/portfolio"],["Trade planner","/trade-planner"],["How to use","/#how"],["Profile","/profile"],["FAQ","/faq"]]
export function CommandPalette(){
 const [open,setOpen]=useState(false),[query,setQuery]=useState(""),input=useRef<HTMLInputElement>(null),dialog=useRef<HTMLDialogElement>(null),router=useRouter()
 useEffect(()=>{const key=(e:KeyboardEvent)=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k"){e.preventDefault();setOpen(v=>!v)}};const show=()=>{setQuery("");setOpen(true)};document.addEventListener("keydown",key);window.addEventListener("lumora:open-search",show);return()=>{document.removeEventListener("keydown",key);window.removeEventListener("lumora:open-search",show)}},[])
 useEffect(()=>{if(open){if(!dialog.current?.open)dialog.current?.showModal();input.current?.focus()}else if(dialog.current?.open)dialog.current.close()},[open])
 const matches=pages.filter(([label])=>label.toLowerCase().includes(query.trim().toLowerCase()))
 function go(href:string){setOpen(false);setQuery("");if(crossesCspBoundary(href))window.location.assign(href);else router.push(href)}
 return <dialog aria-label="Search stocks and pages" ref={dialog} onClose={()=>setOpen(false)} onCancel={()=>setOpen(false)} className="lumora-command"><div className="flex justify-between items-center gap-3 border-b border-[var(--line)] p-4"><Search size={20}/><input ref={input} value={query} onChange={e=>setQuery(e.target.value.slice(0,100))} placeholder="Search pages or market symbols" className="flex-1 min-w-0 bg-transparent outline-none" aria-label="Search pages or market symbols" onKeyDown={e=>{if(e.key==="Enter"){if(matches.length===1)go(matches[0][1]);else if(query.trim())go("/markets?symbol="+encodeURIComponent(query.trim().toUpperCase()))}}}/><button aria-label="Close search" onClick={()=>setOpen(false)}><X size={19}/></button></div><div className="p-3 space-y-1">{query.trim()&&<button className="lumora-command-link" onClick={()=>go("/markets?symbol="+encodeURIComponent(query.trim().toUpperCase()))}>Search {query.trim()} in markets<ArrowUpRight size={16}/></button>}{matches.map(([label,href])=><button className="lumora-command-link" key={href} onClick={()=>go(href)}>{label}<ArrowUpRight size={16}/></button>)}</div><p className="px-4 py-3 text-xs text-muted-foreground border-t border-[var(--line)]">Enter to navigate · Esc to close</p></dialog>
}
