import { ArrowLeft, ArrowUpRight, RefreshCw } from "lucide-react"
import { LumoraMark } from "@/components/lumora-mark"

export type StatusCode = 403 | 404 | 429 | 500 | 503
export const statusCopy: Record<StatusCode, { label: string; title: string; description: string }> = {
  403: { label: "Access restricted", title: "This area is restricted.", description: "Your request could not be authorized. Return to the homepage or sign in with an account that has access." },
  404: { label: "Page not found", title: "This page has moved.", description: "The address may be incorrect, or the page is no longer available. Return to the homepage or explore the markets." },
  429: { label: "Request limit reached", title: "Give it a moment.", description: "Too many requests were made. Wait before trying again. Your usage limits help keep Lumora available to everyone." },
  500: { label: "Unexpected error", title: "Something went wrong.", description: "We couldn't load this view. Try again or return to the homepage. If the issue continues, contact support." },
  503: { label: "Service unavailable", title: "Temporarily unavailable.", description: "This service cannot respond right now. Please try again later." },
}

export function ErrorScreen({ code, reset, compact = false }: { code: StatusCode; reset?: () => void; compact?: boolean }) {
  const copy = statusCopy[code]
  return (
    <main className={`lumora-error-screen ${compact ? "lumora-error-compact" : ""}`} aria-labelledby="lumora-error-title">
      <header className="lumora-error-head">
        <a href="/" aria-label="Lumora AI home"><LumoraMark className="h-9 w-9" showText /></a>
        <a className="lumora-error-support" href="mailto:lumora.verify@gmail.com">Contact support <ArrowUpRight size={15} aria-hidden /></a>
      </header>
      <div className="lumora-error-content">
        <div className="lumora-error-type" aria-hidden="true">{String(code).split("").map((digit, index) => <span key={index} style={{ "--digit": index } as React.CSSProperties}>{digit}</span>)}</div>
        <div className="lumora-error-copy">
          <p className="lumora-error-label">{copy.label}</p>
          <h1 id="lumora-error-title">{copy.title}</h1>
          <p>{copy.description}</p>
          <div className="lumora-error-actions">
            {reset && <button type="button" onClick={reset} className="cin-btn cin-primary"><RefreshCw size={15} aria-hidden /> Try again</button>}
            <a href="/" className={`cin-btn ${reset ? "" : "cin-primary"}`}><ArrowLeft size={15} aria-hidden /> Back to home</a>
            {code === 404 && <a href="/markets" className="cin-btn">Explore markets <ArrowUpRight size={15} aria-hidden /></a>}
          </div>
        </div>
      </div>
      <footer className="lumora-error-foot"><span>LUMORA-AI</span><span>Research and education</span></footer>
    </main>
  )
}

/** Render actual HTTP status failures in the application, never replace API JSON or WAF responses. */
export function StatusNotice({ code, message }: { code: 403 | 429 | 503; message?: string }) {
  const copy = statusCopy[code]
  return <div role="alert" className="lumora-status-notice"><span className="lumora-status-code">{code}</span><div><strong>{copy.label}</strong><p>{message || copy.description}</p></div></div>
}
