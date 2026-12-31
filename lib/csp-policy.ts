// Authenticated and account-recovery documents must never inherit the public CSP.
const protectedSegments = new Set([
  "sign-in", "sign-up", "forgot-password", "reset-password", "verify-email",
  "dashboard", "admin", "chat", "compare", "portfolio", "profile",
  "saved-analysis", "activity", "notifications", "price-alerts", "trade-planner", "watchlist",
])

export function isStrictDocumentPath(pathname: string): boolean {
  return protectedSegments.has(pathname.split("/")[1] ?? "")
}

export function strictDocumentPolicy(nonce: string, development = false): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}'${development ? " 'unsafe-eval'" : ""}`,
    "script-src-attr 'none'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self'",
    `connect-src 'self'${development ? " ws: wss:" : ""}`,
    "object-src 'none'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
    "frame-src 'none'",
    "form-action 'self'",
    "worker-src 'self' blob:",
    ...(development ? [] : ["upgrade-insecure-requests"]),
  ].join("; ")
}
