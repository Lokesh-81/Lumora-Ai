"use client"

import { useEffect } from "react"
import { isStrictDocumentPath } from "@/lib/csp-policy"

export function crossesCspBoundary(href: string): boolean {
  const destination = new URL(href, window.location.href)
  return destination.origin === window.location.origin &&
    isStrictDocumentPath(destination.pathname) !== isStrictDocumentPath(window.location.pathname)
}

export function SecurityBoundary() {
  useEffect(() => {
    // CSP belongs to the HTML document, not the client-side route. Use a
    // document navigation when switching policies; same-policy links stay smooth.
    function onClick(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey ||
          event.ctrlKey || event.altKey || event.shiftKey) return
      const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null
      if (!(anchor instanceof HTMLAnchorElement) ||
          (anchor.target && anchor.target !== "_self") ||
          anchor.hasAttribute("download")) return
      if (crossesCspBoundary(anchor.href)) {
        event.preventDefault()
        window.location.assign(anchor.href)
      }
    }
    document.addEventListener("click", onClick, true)
    return () => document.removeEventListener("click", onClick, true)
  }, [])
  return null
}
