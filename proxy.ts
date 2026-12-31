import { randomBytes } from "node:crypto"
import { NextRequest, NextResponse } from "next/server"
import { strictDocumentPolicy } from "@/lib/csp-policy"

export function proxy(request: NextRequest) {
  // Next reads the CSP request header to nonce the runtime and streamed hydration scripts.
  const nonce = randomBytes(18).toString("base64")
  const policy = strictDocumentPolicy(nonce, process.env.NODE_ENV === "development")
  const headers = new Headers(request.headers)
  headers.set("Content-Security-Policy", policy)
  headers.set("x-nonce", nonce)
  const response = NextResponse.next({ request: { headers } })
  response.headers.set("Content-Security-Policy", policy)
  response.headers.set("Cache-Control", "private, no-store, max-age=0, must-revalidate")
  return response
}

// Avoid invoking the proxy on public pages, assets or APIs, preserving static CDN delivery.
export const config = {
  matcher: [
    "/sign-in/:path*", "/sign-up/:path*", "/forgot-password/:path*",
    "/reset-password/:path*", "/verify-email/:path*", "/dashboard/:path*",
    "/admin/:path*", "/chat/:path*", "/compare/:path*", "/portfolio/:path*",
    "/profile/:path*", "/saved-analysis/:path*", "/activity/:path*",
    "/notifications/:path*", "/price-alerts/:path*", "/trade-planner/:path*", "/watchlist/:path*",
  ],
}
