"use client"
import { useEffect, useState } from "react"

// This boolean is a UI hint only, not authentication. No credentials, IDs or
// private data are stored in localStorage. Every private request checks auth.
export const SESSION_HINT_KEY = "lumora:known-session"
export const SESSION_CHANGE_KEY = "lumora:session-change"
function readHint() {
  try { return localStorage.getItem(SESSION_HINT_KEY) === "1" } catch { return false }
}
export function setSessionHint(active: boolean, announce = true) {
  try {
    if (active) localStorage.setItem(SESSION_HINT_KEY, "1")
    else { localStorage.removeItem(SESSION_HINT_KEY); localStorage.removeItem("lumora_recent_searches") }
    if(announce) localStorage.setItem(SESSION_CHANGE_KEY, String(Date.now()))
  } catch {}
  window.dispatchEvent(new Event("lumora:session-hint"))
}
export function useSessionHint() {
  const [known, setKnown] = useState(false)
  useEffect(() => {
    const update = () => setKnown(readHint())
    update()
    window.addEventListener("storage", update)
    window.addEventListener("lumora:session-hint", update)
    return () => {
      window.removeEventListener("storage", update)
      window.removeEventListener("lumora:session-hint", update)
    }
  }, [])
  return known
}
