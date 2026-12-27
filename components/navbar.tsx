"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { ArrowUpRight, Menu, X } from "lucide-react"
import { motion, useReducedMotion } from "motion/react"
import { AccountMenu } from "./auth/account-menu"
import { ThemeToggle } from "./theme-toggle"
import { useSession } from "@/lib/auth-client"
import { LumoraMark } from "./lumora-mark"

const LINKS = [
  ["Markets", "/markets"],
  ["AI Analysis", "/ai-stock-analysis"],
  ["Options AI", "/options-analysis"],
  ["Indian Equities", "/indian-stock-market-ai"],
  ["How to use", "/#how"],
] as const

export function Navbar({ terminalHref }: { terminalHref?: string } = {}) {
  const { data: session, isPending } = useSession()
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const [hovered, setHovered] = useState<string | null>(null)
  const header = useRef<HTMLElement>(null)
  const toggle = useRef<HTMLButtonElement>(null)
  const reduce = useReducedMotion()
  const active = pathname.startsWith("/options/") ? "/options-analysis" : LINKS.find(([, href]) => href === pathname)?.[1]
  const highlighted = hovered ?? active
  useEffect(() => { setOpen(false); setHovered(null) }, [pathname])
  useEffect(() => {
    if (!open) return
    const closeOnOutside = (event: PointerEvent) => {
      if (!header.current?.contains(event.target as Node)) setOpen(false)
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setOpen(false); toggle.current?.focus() }
    }
    document.addEventListener("pointerdown", closeOnOutside)
    document.addEventListener("keydown", closeOnEscape)
    return () => {
      document.removeEventListener("pointerdown", closeOnOutside)
      document.removeEventListener("keydown", closeOnEscape)
    }
  }, [open])
  return (
    <header ref={header} className="lumora-topnav">
      <div className="lumora-navbar-inner">
        <Link className="lumora-home-link" href="/" aria-label="Lumora AI home">
          <LumoraMark className="h-10 w-10" showText />
        </Link>
        <nav className="lumora-navlinks" aria-label="Product navigation" onPointerLeave={() => setHovered(null)} onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setHovered(null) }}>
          {LINKS.map(([label, href]) => (
            <Link key={href} href={href} aria-current={active === href ? "page" : undefined} onPointerEnter={() => setHovered(href)} onFocus={() => setHovered(href)}>
              {highlighted === href && <motion.span aria-hidden="true" className="lumora-nav-indicator" layoutId="lumora-nav-indicator" transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 440, damping: 36 }} />}
              <span className="lumora-nav-label">{label}</span>
            </Link>
          ))}
        </nav>
        <div className="lumora-navright">
          <ThemeToggle />
          {session?.user ? <AccountMenu /> : !isPending ? <Link href="/sign-in" className="lumora-signin">Sign in</Link> : null}
          <Link href={terminalHref ?? (session?.user ? "/dashboard" : "/markets")} className="lumora-terminal">
            <span>Open terminal</span><ArrowUpRight size={15} strokeWidth={2} aria-hidden="true" />
          </Link>
          <button ref={toggle} type="button" className="lumora-mobile-menu" onClick={() => setOpen(o => !o)} aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} aria-controls="lumora-mobile-navigation">
            {open ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>
      {open && <nav id="lumora-mobile-navigation" className="lumora-mobile-links" aria-label="Mobile product navigation">
        {LINKS.map(([label, href]) => <Link key={href} href={href} aria-current={active === href ? "page" : undefined} onClick={() => setOpen(false)}>{label}<ArrowUpRight size={16} aria-hidden="true" /></Link>)}
        {!session?.user && <Link href="/sign-in" onClick={() => setOpen(false)}>Sign in<ArrowUpRight size={16} aria-hidden="true" /></Link>}
        <Link href={terminalHref ?? (session?.user ? "/dashboard" : "/markets")} onClick={() => setOpen(false)}>Open terminal<ArrowUpRight size={16} aria-hidden="true" /></Link>
      </nav>}
    </header>
  )
}
