"use client"
import { useState,useEffect } from "react"
import { usePathname } from "next/navigation"
import Link from "next/link"
import { Home,LayoutDashboard,LineChart,Briefcase,Eye,BarChart3,MessageSquare,Bell,User,LogOut,Menu,Target,Bookmark,Activity } from "lucide-react"
import { setSessionHint } from "@/lib/session-hint"
import { authClient } from "@/lib/auth-client"
import { LumoraMark } from "@/components/lumora-mark"

const SECTIONS=[
  {label:"Workspace",items:[{href:"/dashboard",label:"Overview",icon:LayoutDashboard},{href:"/markets",label:"Markets",icon:LineChart},{href:"/chat",label:"AI Research",icon:MessageSquare},{href:"/options-analysis/terminal",label:"F&O Dashboard",icon:BarChart3},{href:"/market-news",label:"Stock News",icon:LineChart},{href:"/trade-planner",label:"Trade Planner",icon:Target},{href:"/market-tools",label:"Research Tools",icon:BarChart3}]},
  {label:"My research",items:[{href:"/watchlist",label:"Watchlist",icon:Eye},{href:"/portfolio",label:"Portfolio",icon:Briefcase},{href:"/compare",label:"Compare",icon:BarChart3},{href:"/saved-analysis",label:"Saved Analysis",icon:Bookmark},{href:"/activity",label:"Activity",icon:Activity}]},
  {label:"Settings",items:[{href:"/notifications",label:"Notifications",icon:Bell},{href:"/price-alerts",label:"Price Alerts",icon:Bell},{href:"/profile",label:"Profile",icon:User}]}
]
export function DashboardSidebar(){
  const pathname=usePathname()
  const [open,setOpen]=useState(false)
  useEffect(()=>setOpen(false),[pathname])
  const [signingOut,setSigningOut]=useState(false)
  async function handleLogout(){
    if(signingOut)return
    setSigningOut(true)
    try{const result=await authClient.signOut();if(result.error)throw Error("Sign out failed");setSessionHint(false);window.location.replace("/")}
    catch{setSigningOut(false);window.alert("Could not sign out. Please try again.")}
  }
  return <aside className="lumora-rail"><div className="lumora-rail-brand"><Link prefetch={false} href="/" aria-label="Lumora home"><LumoraMark className="h-8 w-8" showText/></Link><button type="button" className="lumora-rail-toggle" onClick={()=>setOpen(o=>!o)} aria-label="Toggle workspace navigation" aria-expanded={open}><Menu className="h-5 w-5"/></button></div>
    <nav className={"lumora-rail-nav "+(open?"is-open":"")} aria-label="Research workspace">{SECTIONS.map(section=><section key={section.label}><p>{section.label}</p>{section.items.map(item=><Link key={item.href} href={item.href} prefetch={false} aria-current={pathname===item.href?"page":undefined}><item.icon className="h-4 w-4"/><span>{item.label}</span></Link>)}</section>)}
    <div className="lumora-rail-bottom"><Link prefetch={false} href="/"><Home className="h-4 w-4"/>Website</Link><button type="button" onClick={handleLogout} disabled={signingOut}><LogOut className="h-4 w-4"/>Sign out</button></div></nav>
  </aside>
}
