"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  ArrowUpRight, ChevronDown, Menu, Search, X, ChartNoAxesCombined,
  Globe, ChartLine, Brain, MessageSquare, Bookmark, Layers,
  GitCompare, ClipboardList, Star, Briefcase, Newspaper,
  type LucideIcon,
} from "lucide-react"
import { AccountMenu } from "./auth/account-menu"
import { ThemeToggle } from "./theme-toggle"
import { useSessionHint } from "@/lib/session-hint"
import { LumoraMark } from "./lumora-mark"

type NavItem = { label: string; href: string; description: string; icon: LucideIcon }
type NavGroup = { id: string; label: string; featured: NavItem; links: readonly NavItem[] }

const GROUPS: readonly NavGroup[] = [
  {
    id: "markets", label: "Markets",
    featured: { label: "Market explorer", href: "/markets", description: "Explore quotes, charts and instruments across global markets.", icon: ChartNoAxesCombined },
    links: [
      { label: "Indian Equities", href: "/indian-stock-market-ai", description: "Research NSE and BSE stocks", icon: Globe },
      { label: "NIFTY 50 analysis", href: "/nifty-50-ai-analysis", description: "Explore India's benchmark index", icon: ChartLine },
    ],
  },
  {
    id: "research", label: "Research",
    featured: { label: "AI stock analysis", href: "/ai-stock-analysis", description: "Understand fundamentals, technicals and market context with AI.", icon: Brain },
    links: [
      { label: "AI research chat", href: "/chat", description: "Ask questions about stocks and markets", icon: MessageSquare },
      { label: "Stock news", href: "/market-news", description: "Company headlines, topics and on-demand AI sentiment", icon: Newspaper },
      { label: "Saved analysis", href: "/saved-analysis", description: "Revisit your research", icon: Bookmark },
    ],
  },
  {
    id: "tools", label: "Tools",
    featured: { label: "F&O dashboard", href: "/options-analysis/terminal", description: "Open interest, PCR, expiry, IV and option chains.", icon: Layers },
    links: [
      { label: "Research tools", href: "/market-tools", description: "Screener, heatmap, strategy builder and backtesting", icon: ChartLine },
      { label: "Compare", href: "/compare", description: "Compare instruments side by side", icon: GitCompare },
      { label: "Trade planner", href: "/trade-planner", description: "Organize your trading setups", icon: ClipboardList },
      { label: "Watchlist", href: "/watchlist", description: "Keep track of selected instruments", icon: Star },
      { label: "Portfolio", href: "/portfolio", description: "Monitor your holdings", icon: Briefcase },
    ],
  },
]

function isActive(pathname: string, href: string) {
  if (href === "/options-analysis") return pathname === href || pathname.startsWith("/options/")
  if (href === "/ai-stock-analysis") return [href, "/ai-stock-analyzer", "/ai-stock-research"].includes(pathname)
  return pathname === href
}

function ItemLink({ item, pathname, close, featured = false }: { item: NavItem; pathname: string; close: () => void; featured?: boolean }) {
  const Icon = item.icon
  return (
    <Link
      href={item.href}
      prefetch={false}
      onClick={close}
      aria-current={isActive(pathname, item.href) ? "page" : undefined}
      className={featured ? "lumora-nav-featured" : "lumora-nav-item"}
    >
      <span className="lumora-nav-item-icon"><Icon size={featured ? 26 : 19} strokeWidth={1.65} aria-hidden="true" /></span>
      <span className="lumora-nav-item-copy">
        <strong>{item.label}</strong>
        <span>{item.description}</span>
      </span>
      <ArrowUpRight className="lumora-nav-arrow" size={16} strokeWidth={1.8} aria-hidden="true" />
    </Link>
  )
}

export function Navbar({ terminalHref }: { terminalHref?: string } = {}) {
  const knownSession = useSessionHint()
  const isPending = false
  const pathname = usePathname()
  const [openGroup, setOpenGroup] = useState<string | null>(null)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [mobileGroup, setMobileGroup] = useState<string | null>(null)
  const [compact, setCompact] = useState(false)
  const header = useRef<HTMLElement>(null)
  const nav = useRef<HTMLElement>(null)
  const toggle = useRef<HTMLButtonElement>(null)
  const clicked = useRef<string | null>(null)
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const openTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const focusGroup = useRef<string | null>(null)
  const terminal = terminalHref ?? (knownSession ? "/dashboard" : "/markets")

  function clearTimers() {
    if (closeTimer.current) clearTimeout(closeTimer.current)
    if (openTimer.current) clearTimeout(openTimer.current)
    closeTimer.current = null
    openTimer.current = null
  }

  function closeMenus() {
    clearTimers()
    clicked.current = null
    focusGroup.current = null
    setOpenGroup(null)
    setMobileOpen(false)
    setMobileGroup(null)
  }

  function hoverGroup(id: string) {
    clearTimers()
    if (openGroup === id) return
    openTimer.current = setTimeout(() => { clicked.current = null; setOpenGroup(id) }, openGroup ? 55 : 115)
  }

  function leaveNav() {
    clearTimers()
    // Keep an explicitly opened or keyboard-focused panel available until dismissal.
    if (clicked.current || nav.current?.contains(document.activeElement)) return
    closeTimer.current = setTimeout(() => setOpenGroup(null), 160)
  }

  function showSearch() {
    closeMenus()
    window.dispatchEvent(new Event("lumora:open-search"))
  }

  useEffect(() => { closeMenus() }, [pathname])
  useEffect(() => {
    let previous = false
    const update = () => {
      const next = window.scrollY > 44
      if (next !== previous) { previous = next; setCompact(next) }
    }
    update()
    window.addEventListener("scroll", update, { passive: true })
    const media = window.matchMedia("(min-width: 1161px)")
    const onResize = () => closeMenus()
    media.addEventListener("change", onResize)
    return () => { window.removeEventListener("scroll", update); media.removeEventListener("change", onResize); clearTimers() }
  }, [])
  useEffect(() => {
    if (!openGroup && !mobileOpen) return
    function outside(event: PointerEvent) {
      if (!header.current?.contains(event.target as Node)) closeMenus()
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== "Escape") return
      const active = openGroup ? document.getElementById("lumora-trigger-" + openGroup) : toggle.current
      closeMenus()
      active?.focus()
    }
    document.addEventListener("pointerdown", outside)
    document.addEventListener("keydown", escape)
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", escape) }
  }, [openGroup, mobileOpen])
  useEffect(() => {
    if (openGroup && focusGroup.current === openGroup) {
      focusGroup.current = null
      document.querySelector<HTMLAnchorElement>("#lumora-panel-" + openGroup + " a")?.focus()
    }
  }, [openGroup])

  return (
    <header ref={header} className="lumora-topnav lumora-mega-nav" data-compact={compact} data-expanded={!!openGroup || mobileOpen}>
      <div className="lumora-navbar-inner">
        <Link className="lumora-home-link" href="/" prefetch={false} aria-label="Lumora AI home" onClick={closeMenus}>
          <LumoraMark className="h-10 w-10" showText />
        </Link>
        <nav
          ref={nav}
          className="lumora-navlinks"
          aria-label="Product navigation"
          onPointerEnter={clearTimers}
          onPointerLeave={e => { if (e.pointerType === "mouse") leaveNav() }}
          onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) { clicked.current = null; clearTimers(); setOpenGroup(null) } }}
        >
          {GROUPS.map(group => {
            const expanded = openGroup === group.id
            const active = [group.featured, ...group.links].some(item => isActive(pathname, item.href))
            return (
              <div className="lumora-nav-group" key={group.id}>
                <button
                  type="button"
                  id={"lumora-trigger-" + group.id}
                  className="lumora-nav-trigger"
                  aria-expanded={expanded}
                  aria-controls={"lumora-panel-" + group.id}
                  data-active={active}
                  onPointerEnter={event => { if (event.pointerType === "mouse") hoverGroup(group.id) }}
                  onClick={event => {
                    clearTimers()
                    if (expanded && (clicked.current === group.id || event.detail === 0)) {
                      clicked.current = null; setOpenGroup(null)
                    } else { clicked.current = group.id; setOpenGroup(group.id) }
                  }}
                  onKeyDown={event => {
                    if (event.key === "ArrowDown") {
                      event.preventDefault()
                      clearTimers()
                      clicked.current = group.id
                      if (expanded) document.querySelector<HTMLAnchorElement>("#lumora-panel-" + group.id + " a")?.focus()
                      else { focusGroup.current = group.id; setOpenGroup(group.id) }
                    }
                  }}
                >
                  {group.label}<ChevronDown size={14} strokeWidth={1.8} aria-hidden="true" />
                </button>
                <div className="lumora-nav-panel" id={"lumora-panel-" + group.id} aria-hidden={!expanded} inert={!expanded} data-open={expanded}
                  onPointerEnter={clearTimers}>
                  <div className="lumora-nav-panel-inner">
                    <ItemLink item={group.featured} pathname={pathname} close={closeMenus} featured />
                    <div className="lumora-nav-panel-links">
                      {group.links.map(item => <ItemLink key={item.href} item={item} pathname={pathname} close={closeMenus} />)}
                    </div>
                  </div>
                </div>
              </div>
            )
          })}
          <a className="lumora-nav-guide" href={pathname==="/"?"#how":"/#how"} onClick={closeMenus}
            onPointerEnter={() => { clearTimers(); clicked.current = null; setOpenGroup(null) }}>How to use</a>
        </nav>
        <div className="lumora-navright">
          <button type="button" className="lumora-nav-search" onClick={showSearch} aria-label="Search stocks and pages" title="Search stocks and pages (Ctrl or Command + K)">
            <Search size={17} strokeWidth={1.8} aria-hidden="true"/><span>Search</span><kbd>Ctrl K</kbd>
          </button>
          <span className="lumora-nav-separator" aria-hidden="true" />
          <ThemeToggle />
          {knownSession ? <AccountMenu /> : !isPending ? <Link href="/sign-in" prefetch={false} className="lumora-signin">Sign in</Link> : null}
          <Link href={terminal} prefetch={false} className="lumora-terminal" onClick={closeMenus}>
            <span>Open terminal</span><ArrowUpRight size={16} strokeWidth={2} aria-hidden="true" />
          </Link>
          <button ref={toggle} type="button" className="lumora-mobile-menu" aria-label={mobileOpen ? "Close menu" : "Open menu"} aria-expanded={mobileOpen} aria-controls="lumora-mobile-navigation"
            onClick={() => { clearTimers(); setOpenGroup(null); setMobileOpen(v => !v); setMobileGroup(null) }}>
            {mobileOpen ? <X size={22} strokeWidth={1.8}/> : <Menu size={22} strokeWidth={1.8}/>}
          </button>
        </div>
        <nav id="lumora-mobile-navigation" className="lumora-mobile-links" aria-label="Mobile product navigation"
          aria-hidden={!mobileOpen} inert={!mobileOpen} data-open={mobileOpen}>
          <div className="lumora-mobile-groups">
            {GROUPS.map(group => {
              const expanded = mobileGroup === group.id
              return <div key={group.id} className="lumora-mobile-group">
                <button type="button" className="lumora-mobile-trigger" aria-expanded={expanded} aria-controls={"lumora-mobile-" + group.id}
                  onClick={() => setMobileGroup(expanded ? null : group.id)}>
                  {group.label}<ChevronDown size={19} strokeWidth={1.7} aria-hidden="true" />
                </button>
                <div className="lumora-mobile-items" id={"lumora-mobile-" + group.id} inert={!expanded} aria-hidden={!expanded} data-open={expanded}>
                  <div>{[group.featured, ...group.links].map(item => <ItemLink key={item.href} item={item} pathname={pathname} close={closeMenus} />)}</div>
                </div>
              </div>
            })}
            <a href={pathname==="/"?"#how":"/#how"} className="lumora-mobile-guide" onClick={closeMenus}>How to use<ArrowUpRight size={18} aria-hidden="true" /></a>
          </div>
          <div className="lumora-mobile-actions">
            {!knownSession && <Link href="/sign-in" prefetch={false} onClick={closeMenus}>Sign in</Link>}
            <Link href={terminal} prefetch={false} className="lumora-terminal" onClick={closeMenus}>Open terminal<ArrowUpRight size={16} aria-hidden="true"/></Link>
          </div>
        </nav>
      </div>
    </header>
  )
}
