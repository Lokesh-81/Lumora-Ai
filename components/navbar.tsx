"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { AccountMenu } from "./auth/account-menu"
import { ThemeToggle } from "./theme-toggle"
import { useSession } from "@/lib/auth-client"
import { LumoraMark } from "./lumora-mark"

const LINKS=[
  ["Home","/"],["Markets","/markets"],["AI Analysis","/ai-stock-analysis"],["Options AI","/options-analysis"],
  ["Indian Equities","/indian-stock-market-ai"],["How to use","/#how"]
]
export function Navbar(){
  const {data:session,isPending}=useSession()
  const pathname=usePathname()
  const [open,setOpen]=useState(false)
  useEffect(()=>setOpen(false),[pathname])
  return <header className="lumora-topnav">
    <Link href="/" aria-label="Lumora AI home"><LumoraMark className="h-8 w-8" showText/></Link>
    <nav className="lumora-navlinks" aria-label="Product navigation">{LINKS.map(([label,href])=><Link key={href} href={href} aria-current={pathname===href?"page":undefined}>{label}</Link>)}</nav>
    <div className="lumora-navright"><ThemeToggle/>{session?.user?<AccountMenu/>:!isPending?<Link href="/sign-in" className="lumora-signin">Sign in</Link>:null}
      <Link href={session?.user?"/dashboard":"/markets"} className="cin-btn cin-primary">Open terminal</Link>
      <button type="button" className="lumora-mobile-menu" onClick={()=>setOpen(o=>!o)} aria-label={open?"Close menu":"Open menu"} aria-expanded={open}>{open?"×":"☰"}</button>
    </div>
    {open&&<nav className="lumora-mobile-links" aria-label="Mobile product navigation">{LINKS.map(([label,href])=><Link key={href} href={href} onClick={()=>setOpen(false)}>{label}</Link>)}{!session?.user&&<Link href="/sign-in" onClick={()=>setOpen(false)}>Sign in</Link>}</nav>}
  </header>
}
