import { createHash, timingSafeEqual } from "node:crypto"

export type CronAction = "digest" | "whats-new" | "health" | "price-alerts"

export function cronSecretConfigured(secret: string | undefined): secret is string {
  return typeof secret === "string" && /^[\x21-\x7e]{32,256}$/.test(secret)
}

export function cronAuthorized(header: string | null, secret: string): boolean {
  if (!cronSecretConfigured(secret)) return false
  // Bound the untrusted header; compare fixed-size digests in constant time.
  const supplied = header?.match(/^Bearer ([\x21-\x7e]{32,256})$/i)?.[1]
  if (!supplied) return false
  const hash = (value: string) => createHash("sha256").update(value).digest()
  return timingSafeEqual(hash(supplied), hash(secret))
}

export function cronAction(url: URL): CronAction | null {
  // Never accept query-string credentials, repeated actions, or unknown parameters.
  if ([...url.searchParams.keys()].some(key => key !== "action")) return null
  const values = url.searchParams.getAll("action")
  if (values.length === 0) return "digest"
  if (values.length !== 1) return null
  return values[0] === "digest" || values[0] === "whats-new" || values[0] === "health" || values[0] === "price-alerts"
    ? values[0] : null
}
