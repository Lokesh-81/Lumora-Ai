"use client"
import { ErrorScreen } from "@/components/error-screen"
import "./globals.css"
import "./cinematic.css"

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  // Root layout is unavailable here: let CSS honor the system theme as a fallback.
  return <html lang="en" className="lumora-global-error"><body><ErrorScreen code={500} reset={reset} /></body></html>
}
