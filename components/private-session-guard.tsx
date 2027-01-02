"use client"
import { useEffect, useRef } from "react"
import { useSession } from "@/lib/auth-client"
import { SESSION_HINT_KEY, SESSION_CHANGE_KEY, setSessionHint } from "@/lib/session-hint"

export function PrivateSessionGuard({ userId, children }: { userId: string; children: React.ReactNode }) {
  const { data, isPending, error } = useSession()
  const container = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // Server already verified the identity before returning these children.
    setSessionHint(true, false)
    const hide = () => { if (container.current) container.current.style.visibility = "hidden" }
    const onRestore = (event: PageTransitionEvent) => { if (event.persisted) { hide(); location.reload() } }
    const onStorage = (event: StorageEvent) => {
      if (event.key === SESSION_CHANGE_KEY || (event.key === SESSION_HINT_KEY && event.newValue === null)) { hide(); location.reload() }
    }
    window.addEventListener("pagehide", hide)
    window.addEventListener("pageshow", onRestore)
    window.addEventListener("storage", onStorage)
    return () => {
      window.removeEventListener("pagehide", hide)
      window.removeEventListener("pageshow", onRestore)
      window.removeEventListener("storage", onStorage)
    }
  }, [])
  const wrongSession = !isPending && !error && (!data?.user?.emailVerified || data.user.id !== userId)
  useEffect(() => {
    if (wrongSession) {
      if (container.current) container.current.style.visibility = "hidden"
      if (!data?.user?.emailVerified) { setSessionHint(false, false); location.replace("/sign-in") }
      else location.reload()
    }
  }, [wrongSession, data?.user?.emailVerified])
  return <div ref={container} style={{ visibility: wrongSession ? "hidden" : undefined }}>{children}</div>
}
