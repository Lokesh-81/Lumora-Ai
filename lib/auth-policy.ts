import { randomBytes } from "node:crypto"

export const EMAIL_PASSWORD_POLICY = {
  enabled: true,
  autoSignIn: false,
  requireEmailVerification: true,
  minPasswordLength: 12,
  maxPasswordLength: 128,
  revokeSessionsOnPasswordReset: true,
} as const

// Unverified accounts have NO user-chosen credential. Only possession of the
// mailbox can establish the first usable password through the OTP reset flow.
export function signupPlaceholder() { return randomBytes(32).toString("base64url") }

const POST_PATHS = new Set([
  "/sign-up/email", "/sign-in/email", "/sign-in/social", "/sign-out",
  "/get-session", "/email-otp/request-password-reset",
  "/email-otp/check-verification-otp", "/email-otp/reset-password",
])
const GET_PATHS = new Set(["/get-session", "/error", "/ok"])
export function allowedAuthPath(pathname: string, method: "GET" | "POST") {
  if (!pathname.startsWith("/api/auth/")) return null
  const path = pathname.slice("/api/auth".length)
  if (method === "GET" && (GET_PATHS.has(path) || /^\/callback\/(google|apple|yahoo)$/.test(path))) return path
  if (method === "POST" && (POST_PATHS.has(path) || path === "/callback/apple")) return path
  return null
}

export const DISABLED_AUTH_PATHS = [
  "/email-otp/verify-email", "/verify-email", "/send-verification-email",
  "/email-otp/send-verification-otp", "/email-otp/sign-in", "/sign-in/email-otp",
  "/forget-password/email-otp", "/email-otp/create-verification-otp",
  "/email-otp/get-verification-otp", "/link-social", "/unlink-account",
]
