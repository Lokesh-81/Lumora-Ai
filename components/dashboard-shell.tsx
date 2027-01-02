"use client"
import { usePathname } from "next/navigation"
import type { ReactNode } from "react"
import Link from "next/link"
import { ThemeToggle } from "./theme-toggle"
import { AccountMenu } from "./auth/account-menu"

export function DashboardShell({children}:{children:ReactNode}){
  const pathname=usePathname()
  const label=pathname==="/dashboard"?"Overview":pathname==="/chat"?"AI Research":pathname.split("/").filter(Boolean).pop()?.split("-").map(s=>s[0]?.toUpperCase()+s.slice(1)).join(" ")
  return <><header className="lumora-workbar"><span>Research desk <span aria-hidden>/</span> <strong>{label}</strong></span><div><Link prefetch={false} className="cin-btn" href="/markets">Search markets ↗</Link><ThemeToggle/><AccountMenu/></div></header>
    <div className="lumora-work-content" key={pathname}>{children}</div><footer className="lumora-work-footer"><b>LUMORA-AI</b><span>Research &amp; education only</span><a href="/#how">Help &amp; guide</a></footer></>
}
