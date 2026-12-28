// Local-only Chromium regression. Browser dependency is supplied by the test host,
// not bundled with production. Run via run-local-integration.sh.
import assert from "node:assert/strict"
import { createHmac } from "node:crypto"
import { createRequire } from "node:module"
if (process.env.LUMORA_LOCAL_INTEGRATION !== "1") throw Error("Disposable fixture required")
const require = createRequire(import.meta.url)
const { chromium } = require(process.env.LUMORA_PLAYWRIGHT_MODULE || "playwright-core")
const browser = await chromium.launch({
  executablePath: process.env.LUMORA_CHROMIUM || undefined,
  headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
})
const base = "http://127.0.0.1:3100"
const page = await browser.newPage()
let count = 0
const check = (label, condition) => { assert.ok(condition, label); console.log("PASS", label); count++ }
function nonceFrom(response) {
  const csp = response.headers()["content-security-policy"]
  assert.ok(csp)
  return csp.match(/script-src [^;]*'nonce-([^']+)'/)?.[1]
}
try {
  await page.addInitScript(() => {
    window.__lumoraCspViolations = []
    document.addEventListener("securitypolicyviolation", e => {
      window.__lumoraCspViolations.push({ directive: e.effectiveDirective, blocked: e.blockedURI })
    })
  })
  const home = await page.goto(base)
  check("Public page permits Next static hydration but blocks inline event handlers", home.headers()["content-security-policy"].includes("script-src-attr 'none'") && !nonceFrom(home))
  await page.getByRole("link", { name: "Sign in", exact: true }).first().waitFor()
  await page.getByRole("button", { name: /Theme:/ }).first().click()
  await page.waitForFunction(() => document.documentElement.classList.contains("dark"))
  check("Theme toggle hydrates on public page", true)
  await page.evaluate(() => { window.__lumoraOldDocument = true })
  const [login] = await Promise.all([
    page.waitForNavigation({ waitUntil: "load" }),
    page.getByRole("link", { name: "Sign in", exact: true }).first().click(),
  ])
  const n = nonceFrom(login)
  check("Public-to-auth link loads distinct HTML document with nonce CSP", Boolean(n) && !(await page.evaluate(() => window.__lumoraOldDocument)))
  check("Authentication runtime hydration scripts receive matching nonce", await page.evaluate(nonce => [...document.querySelectorAll("script:not([src])")].filter(s => !s.type || s.type === "text/javascript").every(s => s.nonce === nonce), n))
  check("Strict document has no executable inline script permission", !login.headers()["content-security-policy"].split(";").map(x => x.trim()).find(x => x.startsWith("script-src ")).includes("unsafe-inline"))
  await page.waitForTimeout(500)
  check("No CSP violations during sign-in hydration", (await page.evaluate(() => window.__lumoraCspViolations)).length === 0)
  const reload = await page.reload()
  check("Nonce is regenerated on each document request", Boolean(nonceFrom(reload)) && nonceFrom(reload) !== n)
  check("Auth document cannot be cached", reload.headers()["cache-control"]?.includes("no-store"))
  const admin = await page.goto(base + "/admin")
  await page.waitForURL("**/sign-in", { timeout: 15000 })
  check("Anonymous admin navigation redirects to nonce-protected sign-in", Boolean(nonceFrom(admin)))
  check("Dark theme survives strict document navigation", await page.evaluate(() => document.documentElement.classList.contains("dark")))
  const api = await page.request.get(base + "/api/auth/get-session")
  check("JSON API cannot execute scripts or embed documents", api.headers()["content-security-policy"].includes("script-src 'none'") && api.headers()["content-security-policy"].includes("frame-ancestors 'none'"))
  // Actual UI login and admin verification using the disposable account created
  // by integration-smoke.mjs. Reset only the disposable Redis replay state.
  await page.locator('input[type="email"]').fill("owner@lumora.test")
  await page.locator('input[type="password"]').fill("LocalQaPassword!9876")
  await Promise.all([
    page.waitForURL(base + "/"),
    page.locator('button[type="submit"]').click(),
  ])
  check("Sign-in form works with nonce CSP", true)
  const adminPage = await page.goto(base + "/admin")
  await page.getByRole("heading", { name: "Admin verification" }).waitFor()
  check("Authenticated admin still requires MFA", Boolean(nonceFrom(adminPage)))
  await fetch("http://127.0.0.1:55444/redis-reset")
  const counter = Buffer.alloc(8)
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)))
  const hash = createHmac("sha1", Buffer.from("12345678901234567890")).update(counter).digest()
  const code = String((hash.readUInt32BE(hash[19] & 15) & 0x7fffffff) % 1000000).padStart(6, "0")
  await page.locator("input[autocomplete=one-time-code]:visible").first().fill(code)
  await page.getByRole("button", {name:"Verify", exact:true}).click()
  await page.getByRole("heading", {name:"Admin Terminal"}).waitFor()
  check("Admin UI accepts a valid TOTP and opens terminal", true)
  check("Admin UI remains free of CSP violations", (await page.evaluate(() => window.__lumoraCspViolations)).length === 0)
  console.log("BROWSER CSP:", count, "checks passed")
} finally { await browser.close() }
