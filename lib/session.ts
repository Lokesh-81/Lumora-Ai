import "server-only"
import { getSessionCookie } from "better-auth/cookies"
import { auth } from "@/lib/auth"
import { headers } from "next/headers"
import { db } from "@/lib/db"
import { user } from "@/lib/db/schema"
import { eq } from "drizzle-orm"
import { cache } from "react"

/** Returns the full session (or null) for server components / route handlers.
 *  The database schema is created solely by Drizzle migrations (run at deploy
 *  time via `drizzle-kit migrate`), so no per-request schema bootstrap runs here.
 *
 *  A malformed / expired / version-incompatible session token must NOT throw —
 *  better-auth raises on those, and an uncaught throw here crashes the whole
 *  Server Components render (the "An error occurred in the Server Components
 *  render" page). An invalid session is semantically "not authenticated", so we
 *  return null and let the caller redirect to sign-in. This is the root-cause
 *  fix for the profile Server Component crash, not an error we swallow blindly. */
export const getSession = cache(async function getSession() {
  try {
    const requestHeaders = await headers()
    if (!getSessionCookie(requestHeaders)) return null
    return await auth.api.getSession({ headers: requestHeaders })
  } catch {
    return null
  }
})

/** Returns the current user, or null if unauthenticated. */
export async function getCurrentUser() {
  const session = await getSession()
  return session?.user?.emailVerified ? session.user : null
}

/** Returns the current user id, throwing if unauthenticated. Use in actions. */
export async function getUserId() {
  const session = await getSession()
  if (!session?.user || !session.user.emailVerified) throw new Error("Unauthorized")
  return session.user.id
}

/** Returns the full DB user row (including extended profile columns), or null. */
export async function getFullUser() {
  const session = await getSession()
  if (!session?.user?.emailVerified) return null
  try {
    const [row] = await db
      .select()
      .from(user)
      .where(eq(user.id, session.user.id))
      .limit(1)
    return row ?? null
  } catch {
    // A DB/network error resolving the profile must not bubble into the Server
    // Component render (which would surface as the "Server Components render"
    // error page). Treat it as "no user" so the caller redirects to sign-in.
    return null
  }
}
