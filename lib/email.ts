import "server-only"

import { sendEmail, getActiveProviderName, getEmailHistory } from "@/lib/email/index"
import { createCorrelationId } from "@/lib/email/adapter"

export { getEmailHistory, getActiveProviderName }

function getAppBaseUrl(): string {
  const url =
    process.env.APP_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.BETTER_AUTH_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : undefined) ||
    (process.env.VERCEL_URL ? (process.env.VERCEL_URL.startsWith("http") ? process.env.VERCEL_URL : `https://${process.env.VERCEL_URL}`) : undefined) ||
    process.env.V0_RUNTIME_URL ||
    "http://localhost:3000"
  return url.replace(/\/$/, "")
}

function getAppLogoUrl(): string {
  return "https://www.lumoraai.in/lumora-icon-v2.png"
}

function escapeHtml(value:unknown):string {
  return String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]!))
}

function getDynamicGreeting(name?: string): string {
  let hour = new Date().getHours()
  try {
    const kolkataTimeStr = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Kolkata",
      hour: "numeric",
      hour12: false,
    }).format(new Date())
    const parsed = parseInt(kolkataTimeStr, 10)
    if (!isNaN(parsed)) hour = parsed
  } catch {
    /* fallback to server hour */
  }

  let greeting = "Good evening"
  if (hour >= 5 && hour < 12) {
    greeting = "Good morning"
  } else if (hour >= 12 && hour < 17) {
    greeting = "Good afternoon"
  } else if (hour >= 17 && hour < 22) {
    greeting = "Good evening"
  } else {
    greeting = "Good evening"
  }

  const firstName = name ? name.trim().split(" ")[0] : ""
  return firstName ? `${greeting}, ${firstName}` : `${greeting}`
}

function renderOtpBoxes(otp:string,label="Verification code"):string {
  const code=escapeHtml(otp.replace(/\D/g,"").slice(0,6))
  return `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:24px 0;border:1px solid #D7D4CB;border-radius:12px;background-color:#EFEDE6;">
    <tr><td align="center" style="padding:20px 8px;">
      <div style="font-size:11px;color:#505149;font-weight:700;letter-spacing:2px;text-transform:uppercase;">${escapeHtml(label)}</div>
      <div style="font-family:Consolas,'Courier New',monospace;font-size:36px;font-weight:700;letter-spacing:6px;color:#171916;background-color:#FAF8F2;border:1px solid #D7D4CB;padding:14px 4px;margin:12px 0 0;">${code}</div>
    </td></tr>
  </table>`
}

function renderSessionInfo(device?: string, location?: string, requestedAt?: string): string {
  if (!device && !location && !requestedAt) return ""
  const timeStr =
    requestedAt ||
    new Date().toLocaleString("en-US", {
      timeZone: "Asia/Kolkata",
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "numeric",
      minute: "numeric",
      hour12: true,
    })

  return `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#EFEDE6;border:1px solid #D7D4CB;border-radius:12px;margin:20px 0;padding:16px;">
      <tr>
        <td style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:12px;color:#505149;line-height:1.8;">
          ${device ? `<div>&nbsp;<strong style="color:#171916;">Device:</strong> ${escapeHtml(device)}</div>` : ""}
          ${location ? `<div>&nbsp;<strong style="color:#171916;">Location:</strong> ${escapeHtml(location)}</div>` : ""}
          <div>&nbsp;<strong style="color:#171916;">Requested:</strong> ${escapeHtml(timeStr)} (IST)</div>
        </td>
      </tr>
    </table>
  `
}

function renderSecurityNotice(): string {
  return `
    <div style="background-color:#EFEDE6;border:1px solid #D7D4CB;border-radius:12px;padding:16px;margin:24px 0;text-align:left;">
      <p style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:12px;font-weight:700;color:#171916;margin:0 0 8px 0;">Security Notice</p>
      <ul style="margin:0;padding-left:18px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:12px;color:#373831;line-height:1.6;">
        <li style="margin-bottom:4px;">Never share this code with anyone.</li>
        <li style="margin-bottom:4px;">Lumora will never ask for your verification code.</li>
        <li>If this request was not made by you, please secure your account immediately.</li>
      </ul>
    </div>
  `
}

function renderMasterEmailFrame({
  subject,
  greeting,
  contentHtml,
  logoUrl,
}: {
  subject: string
  greeting: string
  contentHtml: string
  logoUrl: string
}): string {
  const heading = subject === "Reset your Lumora AI password" ? "Reset your password." :
    subject === "Verify your Lumora AI account" ? "Verify your email." :
    subject === "Welcome to Lumora AI" ? "Welcome to Lumora AI." :
    subject.replace(/^Lumora AI[: -]*/i, "")
  const accountSecurity = /^(Verify your|Reset your|Lumora AI Security Notice)/.test(subject)
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><meta name="color-scheme" content="light"/><meta name="supported-color-schemes" content="light"/><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:0;background-color:#E9E6DD;font-family:Arial,Helvetica,sans-serif;color:#171916;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#E9E6DD" style="background-color:#E9E6DD;color:#171916;">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#FAF8F2" style="max-width:570px;background-color:#FAF8F2;color:#171916;border:1px solid #D7D4CB;border-radius:7px;overflow:hidden;">
<tr><td style="padding:24px 26px;border-bottom:1px solid #D7D4CB;color:#171916;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td width="36"><img src="${escapeHtml(logoUrl)}" width="36" height="36" alt="" style="display:block;border:0;"/></td><td style="padding-left:10px;color:#171916;font-size:23px;font-weight:800;letter-spacing:-1px;">Lumora <span style="color:#171916;font-size:15px;font-weight:600;">AI</span></td><td align="right" style="font-size:10px;font-weight:700;letter-spacing:1px;color:#505149;">${accountSecurity ? "ACCOUNT SECURITY" : "MARKET RESEARCH"}</td></tr></table>
</td></tr>
<tr><td bgcolor="#FAF8F2" style="padding:32px 26px 24px;background-color:#FAF8F2;color:#171916;">
  <h1 style="font-family:Arial,Helvetica,sans-serif;font-weight:800;font-size:38px;line-height:1.08;letter-spacing:-1.6px;margin:0 0 24px;color:#171916;background-color:#FAF8F2;-webkit-text-fill-color:#171916;">${escapeHtml(heading)}</h1>
  <p style="font-size:15px;font-weight:600;line-height:1.5;margin:0 0 16px;color:#171916;">${escapeHtml(greeting)}</p>
  ${contentHtml}
</td></tr>
<tr><td bgcolor="#171916" style="padding:24px 26px;background-color:#171916;color:#FFFDF8;">
  <p style="font-size:12px;color:#D4D2C8;margin:0 0 5px;">Need assistance?</p>
  <a href="mailto:lumora.verify@gmail.com" style="font-size:13px;color:#FFFDF8;font-weight:600;text-decoration:underline;">lumora.verify@gmail.com</a>
  <div style="font-family:Arial,Helvetica,sans-serif;font-weight:900;letter-spacing:-1.9px;font-size:42px;line-height:1.15;color:#FFFDF8;margin:28px 0 16px;-webkit-text-fill-color:#FFFDF8;">LUMORA-AI</div>
  <div style="border-top:1px solid #505149;padding-top:12px;font-size:11px;line-height:1.6;color:#D4D2C8;">Research &amp; education only · <a href="https://www.lumoraai.in/" style="color:#FFFDF8;text-decoration:underline;">lumoraai.in</a><br/>&copy; ${new Date().getFullYear()} Lumora AI</div>
</td></tr>
</table></td></tr></table>
</body></html>`
}

export function buildSignupVerificationEmail({
  email,
  name,
  otp,
  device,
  location,
}: {
  email?: string
  name?: string
  otp: string
  device?: string
  location?: string
}) {
  const subject = "Verify your Lumora AI account"
  const baseUrl = getAppBaseUrl()
  const logoUrl = getAppLogoUrl()
  const ctaUrl = `${baseUrl}/verify-email${email ? `?email=${encodeURIComponent(email)}` : ""}`
  const greeting = getDynamicGreeting(name)

  const contentHtml = `
    <p style="font-size:14px;color:#373831;line-height:1.6;margin:0 0 16px;">
      Welcome to Lumora AI! Please verify your email address to complete your registration and activate your account.
    </p>

    <p style="font-size:14px;color:#171916;line-height:1.6;margin:0 0 12px;font-weight:600;">
      Your 6-digit verification code:
    </p>

    ${renderOtpBoxes(otp)}

    <div style="text-align:center;margin:24px 0;">
      <a href="${escapeHtml(ctaUrl)}" style="background-color:#171916;color:#FFFDF8;display:block;padding:16px 18px;border-radius:5px;font-size:14px;font-weight:600;text-decoration:none;box-shadow:0 4px 12px rgba(0,0,0,0.08);">
        Verify Email Address
      </a>
    </div>

    <p style="font-size:13px;color:#505149;margin:16px 0;text-align:center;">
      This verification code expires in <strong>5 minutes</strong>.
    </p>

    ${renderSessionInfo(device, location)}
    ${renderSecurityNotice()}
  `

  const text = `
Lumora AI - AI-Powered Global Stock Intelligence

${greeting}

Welcome to Lumora AI! Please verify your email address to complete your registration and activate your account.

Your Verification Code: ${otp}

Direct verification link: ${ctaUrl}

Expires in 5 minutes.

${device ? `Device: ${device}\n` : ""}${location ? `Location: ${location}\n` : ""}
Need help? lumora.verify@gmail.com
© 2026 Lumora AI
`.trim()

  return { subject, html: renderMasterEmailFrame({ subject, greeting, contentHtml, logoUrl }), text }
}

export function buildForgotPasswordEmail({
  email,
  name,
  otp,
  device,
  location,
}: {
  email?: string
  name?: string
  otp: string
  device?: string
  location?: string
}) {
  const subject = "Reset your Lumora AI password"
  const baseUrl = getAppBaseUrl()
  const logoUrl = getAppLogoUrl()
  const ctaUrl = `${baseUrl}/reset-password${email ? `?email=${encodeURIComponent(email)}` : ""}`
  const greeting = getDynamicGreeting(name)

  const contentHtml = `
    <p style="font-size:14px;color:#373831;line-height:1.6;margin:0 0 16px;">
      We received a request to reset your Lumora AI account password.
    </p>

    <p style="font-size:14px;color:#373831;line-height:1.6;margin:0 0 20px;">
      If this was you, use the verification code below or click the button to proceed. If you didn't request this, you can safely ignore this message.
    </p>

    ${renderOtpBoxes(otp,"Reset code")}

    <div style="text-align:center;margin:24px 0;">
      <a href="${escapeHtml(ctaUrl)}" style="background-color:#171916;color:#FFFDF8;display:block;padding:16px 18px;border-radius:5px;font-size:14px;font-weight:600;text-decoration:none;box-shadow:0 4px 12px rgba(0,0,0,0.08);">
        Reset Password
      </a>
    </div>

    <p style="font-size:13px;color:#505149;margin:16px 0;text-align:center;">
      This verification code expires in <strong>5 minutes</strong>.
    </p>

    ${renderSessionInfo(device, location)}
    ${renderSecurityNotice()}
  `

  const text = `
Lumora AI - AI-Powered Global Stock Intelligence

${greeting}

We received a request to reset your Lumora AI password.

Your Reset Code: ${otp}

Direct reset link: ${ctaUrl}

Expires in 5 minutes.

${device ? `Device: ${device}\n` : ""}${location ? `Location: ${location}\n` : ""}
Need help? lumora.verify@gmail.com
© 2026 Lumora AI
`.trim()

  return { subject, html: renderMasterEmailFrame({ subject, greeting, contentHtml, logoUrl }), text }
}

export function buildOtpEmail({
  email,
  name,
  otp,
  type,
  device,
  location,
}: {
  email?: string
  name?: string
  otp: string
  type: "verification" | "reset"
  device?: string
  location?: string
}): { subject: string; html: string; text: string } {
  if (type === "verification") {
    return buildSignupVerificationEmail({ email, name, otp, device, location })
  } else {
    return buildForgotPasswordEmail({ email, name, otp, device, location })
  }
}

export function buildWelcomeEmail({ email, name }: { email: string; name?: string }) {
  const subject = "Welcome to Lumora AI"
  const baseUrl = getAppBaseUrl()
  const logoUrl = getAppLogoUrl()
  const greeting = getDynamicGreeting(name)

  const contentHtml = `
    <p style="font-size:14px;color:#373831;line-height:1.6;margin:0 0 20px;">
      Thank you for joining Lumora AI, your institutional-grade AI investment copilot. We're excited to help you analyze markets, optimize portfolios, and discover intelligent trading opportunities.
    </p>

    <div style="background-color:#FFFDF8;border:1px solid #D7D4CB;border-radius:16px;padding:20px;margin:24px 0;box-shadow:0 2px 6px rgba(0,0,0,0.02);">
      <h3 style="font-size:15px;color:#171916;margin:0 0 12px;font-weight:600;">What you can do with Lumora:</h3>
      <ul style="margin:0;padding-left:18px;font-size:13px;color:#373831;line-height:1.8;">
        <li><strong>Real-Time AI Trade Intelligence:</strong> Automated technical & fundamental scoring</li>
        <li><strong>Portfolio Optimization:</strong> Multi-asset risk modeling and rebalancing insights</li>
        <li><strong>Smart Alerts:</strong> Immediate notifications on price breakouts & trend shifts</li>
      </ul>
    </div>

    <div style="text-align:center;margin:28px 0;">
      <a href="${escapeHtml(baseUrl)}" style="background-color:#171916;color:#FFFDF8;display:block;padding:16px 18px;border-radius:5px;font-size:14px;font-weight:600;text-decoration:none;box-shadow:0 4px 12px rgba(0,0,0,0.08);">
        Explore Lumora AI
      </a>
    </div>
  `

  const text = `
Lumora AI - AI-Powered Global Stock Intelligence

${greeting}

Thank you for joining Lumora AI, your institutional-grade AI investment copilot.

What you can do with Lumora:
- Real-Time AI Trade Intelligence
- Portfolio Optimization
- Smart Alerts

Explore Lumora AI: ${baseUrl}

Need help? lumora.verify@gmail.com
© 2026 Lumora AI
`.trim()

  return { subject, html: renderMasterEmailFrame({ subject, greeting, contentHtml, logoUrl }), text }
}

export function buildPortfolioAlertEmail({
  email,
  name,
  symbol,
  title,
  message,
  alertType,
}: {
  email: string
  name?: string
  symbol: string
  title: string
  message: string
  alertType?: string
}) {
  const subject = `Lumora AI Market Alert: ${symbol} - ${title}`
  const baseUrl = getAppBaseUrl()
  const logoUrl = getAppLogoUrl()
  const greeting = getDynamicGreeting(name)

  const contentHtml = `
    <div style="background-color:#FFFDF8;border:1px solid #D7D4CB;border-radius:16px;padding:20px;margin:20px 0;box-shadow:0 2px 6px rgba(0,0,0,0.02);">
      <div style="margin-bottom:12px;">
        <span style="display:inline-block;padding:4px 10px;background-color:#171916;color:#FFFDF8;font-size:12px;font-weight:700;border-radius:6px;margin-right:8px;">${escapeHtml(symbol)}</span>
        <span style="font-size:12px;color:#505149;text-transform:uppercase;">${escapeHtml(alertType || "Portfolio Alert")}</span>
      </div>
      <h3 style="font-size:16px;color:#171916;margin:8px 0;font-weight:700;">${escapeHtml(title)}</h3>
      <p style="font-size:14px;color:#373831;line-height:1.6;margin:8px 0 0;">${escapeHtml(message)}</p>
    </div>

    <div style="text-align:center;margin:24px 0;">
      <a href="${escapeHtml(baseUrl)}/dashboard" style="background-color:#171916;color:#FFFDF8;display:inline-block;padding:12px 32px;border-radius:12px;font-size:14px;font-weight:600;text-decoration:none;">
        View Position
      </a>
    </div>
  `

  const text = `
Lumora AI - AI-Powered Global Stock Intelligence

${greeting}

Symbol: ${symbol}
Alert: ${title}
${message}

View Position: ${baseUrl}/dashboard

Need help? lumora.verify@gmail.com
© 2026 Lumora AI
`.trim()

  return { subject, html: renderMasterEmailFrame({ subject, greeting, contentHtml, logoUrl }), text }
}

export function buildPortfolioPerformanceEmail({
  email,
  name,
  portfolioName,
  returnPct,
  totalValue,
  topGainers,
}: {
  email: string
  name?: string
  portfolioName?: string
  returnPct: number
  totalValue?: string
  topGainers?: string[]
}) {
  const isPositive = returnPct >= 0
  const returnColor = isPositive ? "#171916" : "#171916"
  const sign = isPositive ? "+" : ""
  const subject = `Lumora AI Portfolio Performance: ${sign}${returnPct.toFixed(2)}%`
  const baseUrl = getAppBaseUrl()
  const logoUrl = getAppLogoUrl()
  const greeting = getDynamicGreeting(name)

  const contentHtml = `
    <p style="font-size:14px;color:#373831;line-height:1.6;margin:0 0 20px;">
      Here is your latest performance report for <strong style="color:#171916;">${escapeHtml(portfolioName || "Main Portfolio")}</strong>.
    </p>

    <div style="background-color:#FFFDF8;border:1px solid #D7D4CB;border-radius:16px;padding:24px;margin:20px 0;text-align:center;box-shadow:0 2px 6px rgba(0,0,0,0.02);">
      <p style="font-size:11px;color:#505149;margin:0 0 6px;text-transform:uppercase;letter-spacing:1px;font-weight:600;">Period Return</p>
      <div style="font-size:36px;font-weight:800;color:${returnColor};">${sign}${returnPct.toFixed(2)}%</div>
      ${totalValue ? `<p style="font-size:14px;color:#171916;margin:8px 0 0;font-weight:600;">Total Portfolio Value: ${escapeHtml(totalValue)}</p>` : ""}
    </div>

    ${
      topGainers && topGainers.length > 0
        ? `
      <div style="background-color:#EFEDE6;border:1px solid #D7D4CB;border-radius:12px;padding:16px;margin:20px 0;">
        <p style="font-size:11px;font-weight:700;color:#171916;margin:0 0 8px;text-transform:uppercase;letter-spacing:0.5px;">Top Movers:</p>
        <p style="font-size:13px;color:#373831;margin:0;line-height:1.6;">${topGainers.map(escapeHtml).join(" &bull; ")}</p>
      </div>
    `
        : ""
    }

    <div style="text-align:center;margin:24px 0;">
      <a href="${escapeHtml(baseUrl)}/portfolio" style="background-color:#171916;color:#FFFDF8;display:block;padding:16px 18px;border-radius:5px;font-size:14px;font-weight:600;text-decoration:none;box-shadow:0 4px 12px rgba(0,0,0,0.08);">
        Open Portfolio Analytics
      </a>
    </div>
  `

  const text = `
Lumora AI - AI-Powered Global Stock Intelligence

${greeting}

Portfolio Performance Report: ${portfolioName || "Main Portfolio"}
Period Return: ${sign}${returnPct.toFixed(2)}%
${totalValue ? `Total Value: ${totalValue}\n` : ""}${topGainers && topGainers.length > 0 ? `Top Movers: ${topGainers.join(", ")}\n` : ""}
Open Analytics: ${baseUrl}/portfolio

Need help? lumora.verify@gmail.com
© 2026 Lumora AI
`.trim()

  return { subject, html: renderMasterEmailFrame({ subject, greeting, contentHtml, logoUrl }), text }
}

export function buildSecurityAlertEmail({
  email,
  name,
  title,
  description,
  device,
  location,
}: {
  email: string
  name?: string
  title: string
  description: string
  device?: string
  location?: string
}) {
  const subject = `Lumora AI Security Notice: ${title}`
  const baseUrl = getAppBaseUrl()
  const logoUrl = getAppLogoUrl()
  const greeting = getDynamicGreeting(name)

  const contentHtml = `
    <div style="background-color:#EFEDE6;border:1px solid #D7D4CB;border-radius:16px;padding:20px;margin:20px 0;">
      <h3 style="font-size:15px;color:#171916;margin:0 0 8px;font-weight:700;">Security Notice: ${escapeHtml(title)}</h3>
      <p style="font-size:14px;color:#373831;line-height:1.6;margin:0;">${escapeHtml(description)}</p>
    </div>

    ${renderSessionInfo(device, location)}

    <p style="font-size:13px;color:#505149;line-height:1.6;margin:20px 0 0;">
      If this was not authorized by you, please secure your account immediately.
    </p>

    <div style="text-align:center;margin:24px 0;">
      <a href="${escapeHtml(baseUrl)}/reset-password" style="background-color:#171916;color:#FFFDF8;display:block;padding:16px 18px;border-radius:5px;font-size:14px;font-weight:600;text-decoration:none;box-shadow:0 4px 12px rgba(0,0,0,0.08);">
        Secure Account
      </a>
    </div>
  `

  const text = `
Lumora AI - Security Notice

${greeting}

Security Notice: ${title}
${description}

${device ? `Device: ${device}\n` : ""}${location ? `Location: ${location}\n` : ""}
If this was not authorized by you, please secure your account at: ${baseUrl}/reset-password

Need help? lumora.verify@gmail.com
© 2026 Lumora AI
`.trim()

  return { subject, html: renderMasterEmailFrame({ subject, greeting, contentHtml, logoUrl }), text }
}

export function buildStockDigestEmail({
  email,
  name,
  stocks,
  summary,
}: {
  email: string
  name?: string
  stocks: Array<{
    symbol: string
    name: string
    price: number
    changePercent: number
    currency: string
  }>
  summary: string
}) {
  const symbols = stocks.map((s) => s.symbol).join(", ")
  const subject = `Lumora Market Intelligence: 3-Day Digest (${symbols})`
  const baseUrl = getAppBaseUrl()
  const logoUrl = getAppLogoUrl()
  const greeting = getDynamicGreeting(name)

  const stockRows = stocks
    .map((s) => {
      const isPositive = s.changePercent >= 0
      const sign = isPositive ? "+" : ""
      const color = isPositive ? "#171916" : "#171916"
      const bg = isPositive ? "#EFEDE6" : "#EFEDE6"
      const border = isPositive ? "#D7D4CB" : "#D7D4CB"

      return `
      <tr>
        <td style="padding:12px 16px;border-bottom:1px solid #D7D4CB;background-color:#FFFDF8;">
          <div style="font-weight:700;font-size:14px;color:#171916;">${escapeHtml(s.symbol)}</div>
          <div style="font-size:12px;color:#505149;margin-top:2px;">${escapeHtml(s.name)}</div>
        </td>
        <td style="padding:12px 16px;border-bottom:1px solid #D7D4CB;text-align:right;background-color:#FFFDF8;">
          <div style="font-weight:600;font-size:14px;color:#171916;">${s.price.toFixed(2)} ${escapeHtml(s.currency)}</div>
          <div style="display:inline-block;margin-top:4px;padding:2px 8px;border-radius:6px;font-size:11px;font-weight:700;color:${color};background-color:${bg};border:1px solid ${border};">
            ${sign}${s.changePercent.toFixed(2)}%
          </div>
        </td>
      </tr>
      `
    })
    .join("")

  const contentHtml = `
    <div style="background-color:#EFEDE6;border:1px solid #D7D4CB;border-radius:14px;padding:18px;margin:20px 0;">
      <div style="margin-bottom:8px;">
        <span style="display:inline-block;padding:3px 8px;background-color:#171916;color:#FFFDF8;font-size:10px;font-weight:700;border-radius:4px;text-transform:uppercase;letter-spacing:0.5px;margin-right:6px;">AI research</span>
        <strong style="font-size:12px;color:#171916;text-transform:uppercase;letter-spacing:0.05em;">3-Day AI Intelligence Snapshot</strong>
      </div>
      <p style="font-size:14px;color:#373831;line-height:1.6;margin:0;">
        ${escapeHtml(summary)}
      </p>
    </div>

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#FFFDF8;border:1px solid #D7D4CB;border-radius:12px;margin:20px 0;overflow:hidden;box-shadow:0 2px 6px rgba(0,0,0,0.02);">
      <thead>
        <tr style="background-color:#EFEDE6;border-bottom:1px solid #D7D4CB;">
          <th style="padding:10px 16px;text-align:left;font-size:11px;color:#505149;text-transform:uppercase;font-weight:700;letter-spacing:0.5px;">Tracked Asset</th>
          <th style="padding:10px 16px;text-align:right;font-size:11px;color:#505149;text-transform:uppercase;font-weight:700;letter-spacing:0.5px;">Latest Price</th>
        </tr>
      </thead>
      <tbody>
        ${stockRows}
      </tbody>
    </table>

    <div style="text-align:center;margin:28px 0 16px;">
      <a href="${escapeHtml(baseUrl)}/dashboard" style="background-color:#171916;color:#FFFDF8;display:block;padding:16px 18px;border-radius:5px;font-size:14px;font-weight:600;text-decoration:none;box-shadow:0 4px 12px rgba(0,0,0,0.08);">
        Open Markets Terminal &rarr;
      </a>
    </div>

    <p style="font-size:11px;color:#505149;text-align:center;line-height:1.5;margin:16px 0 0;">
      This update is based on your recent market activity, watchlist, and portfolio on Lumora AI. Generated automatically every 3 days.
    </p>
  `

  const text = `
Lumora AI - 3-Day Market Intelligence Digest

${greeting}

${summary}

Tracked Assets:
${stocks.map((s) => `${s.symbol} (${s.name}): ${s.price.toFixed(2)} ${s.currency} (${s.changePercent >= 0 ? "+" : ""}${s.changePercent.toFixed(2)}%)`).join("\n")}

Open your dashboard: ${baseUrl}/dashboard

Need help? lumora.verify@gmail.com
© 2026 Lumora AI
  `.trim()

  return { subject, html: renderMasterEmailFrame({ subject, greeting, contentHtml, logoUrl }), text }
}

export function buildInactiveUserEmail({
  email,
  name,
  stocks,
  summary,
}: {
  email: string
  name?: string
  stocks: Array<{
    symbol: string
    name: string
    price: number
    changePercent: number
    currency: string
  }>
  summary: string
}) {
  const subject = "We noticed you haven't visited Lumora AI in a few days"
  const baseUrl = getAppBaseUrl()
  const logoUrl = getAppLogoUrl()
  const greeting = getDynamicGreeting(name)

  const stockRows = stocks
    .map((s) => {
      const isPositive = s.changePercent >= 0
      const sign = isPositive ? "+" : ""
      const color = isPositive ? "#171916" : "#171916"
      const bg = isPositive ? "#EFEDE6" : "#EFEDE6"
      const border = isPositive ? "#D7D4CB" : "#D7D4CB"

      return `
      <tr>
        <td style="padding:12px 16px;border-bottom:1px solid #D7D4CB;background-color:#FFFDF8;">
          <div style="font-weight:700;font-size:14px;color:#171916;">${escapeHtml(s.symbol)}</div>
          <div style="font-size:12px;color:#505149;margin-top:2px;">${escapeHtml(s.name)}</div>
        </td>
        <td style="padding:12px 16px;border-bottom:1px solid #D7D4CB;text-align:right;background-color:#FFFDF8;">
          <div style="font-weight:600;font-size:14px;color:#171916;">${s.price.toFixed(2)} ${escapeHtml(s.currency)}</div>
          <div style="display:inline-block;margin-top:4px;padding:2px 8px;border-radius:6px;font-size:11px;font-weight:700;color:${color};background-color:${bg};border:1px solid ${border};">
            ${sign}${s.changePercent.toFixed(2)}%
          </div>
        </td>
      </tr>
      `
    })
    .join("")

  const contentHtml = `
    <p style="font-size:14px;color:#373831;line-height:1.6;margin:0 0 16px;">
      Markets move quickly. Here is a brief recap of key momentum and recent price action across the assets you follow on Lumora AI.
    </p>

    <div style="background-color:#EFEDE6;border:1px solid #D7D4CB;border-radius:14px;padding:18px;margin:20px 0;">
      <div style="margin-bottom:8px;">
        <span style="display:inline-block;padding:3px 8px;background-color:#171916;color:#FFFDF8;font-size:10px;font-weight:700;border-radius:4px;text-transform:uppercase;letter-spacing:0.5px;margin-right:6px;">AI Summary</span>
        <strong style="font-size:12px;color:#171916;text-transform:uppercase;letter-spacing:0.05em;">Market Developments</strong>
      </div>
      <p style="font-size:14px;color:#373831;line-height:1.6;margin:0;">
        ${escapeHtml(summary)}
      </p>
    </div>

    ${
      stocks.length > 0
        ? `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#FFFDF8;border:1px solid #D7D4CB;border-radius:12px;margin:20px 0;overflow:hidden;box-shadow:0 2px 6px rgba(0,0,0,0.02);">
      <thead>
        <tr style="background-color:#EFEDE6;border-bottom:1px solid #D7D4CB;">
          <th style="padding:10px 16px;text-align:left;font-size:11px;color:#505149;text-transform:uppercase;font-weight:700;letter-spacing:0.5px;">Asset</th>
          <th style="padding:10px 16px;text-align:right;font-size:11px;color:#505149;text-transform:uppercase;font-weight:700;letter-spacing:0.5px;">Price</th>
        </tr>
      </thead>
      <tbody>
        ${stockRows}
      </tbody>
    </table>
    `
        : ""
    }

    <div style="text-align:center;margin:28px 0 16px;">
      <a href="${escapeHtml(baseUrl)}/dashboard" style="background-color:#171916;color:#FFFDF8;display:block;padding:16px 18px;border-radius:5px;font-size:14px;font-weight:600;text-decoration:none;box-shadow:0 4px 12px rgba(0,0,0,0.08);">
        Return to Lumora AI &rarr;
      </a>
    </div>

    <p style="font-size:11px;color:#505149;text-align:center;line-height:1.5;margin:16px 0 0;">
      You can manage your notification preferences anytime from your account settings.
    </p>
  `

  const text = `
Lumora AI - Market Check-in

${greeting}

We noticed you haven't visited Lumora AI in a few days.

${summary}

${stocks.length > 0 ? `Tracked Assets:\n${stocks.map((s) => `${s.symbol}: ${s.price.toFixed(2)} ${s.currency} (${s.changePercent >= 0 ? "+" : ""}${s.changePercent.toFixed(2)}%)`).join("\n")}\n` : ""}
Return to your dashboard: ${baseUrl}/dashboard

Need help? lumora.verify@gmail.com
© 2026 Lumora AI
  `.trim()

  return { subject, html: renderMasterEmailFrame({ subject, greeting, contentHtml, logoUrl }), text }
}

export function buildWhatsNewEmail({ email, name }: { email: string; name?: string }) {
  const subject = "What's New in Lumora AI: AI research, Google Sign-In & More"
  const baseUrl = getAppBaseUrl()
  const logoUrl = getAppLogoUrl()
  const greeting = getDynamicGreeting(name)

  const contentHtml = `
    <p style="font-size:14px;color:#373831;line-height:1.6;margin:0 0 20px;">
      We have just rolled out a major production upgrade to Lumora AI, making your market intelligence faster, deeper, and more personalized.
    </p>

    <div style="background-color:#FFFDF8;border:1px solid #D7D4CB;border-radius:16px;padding:22px;margin:20px 0;box-shadow:0 2px 8px rgba(0,0,0,0.02);">
      <h3 style="font-size:15px;color:#171916;margin:0 0 16px;font-weight:700;">Key Enhancements</h3>

      <div style="margin-bottom:14px;">
        <div style="font-size:13px;font-weight:700;color:#171916;">Upgraded to the AI research engine</div>
        <div style="font-size:12px;color:#373831;line-height:1.6;margin-top:2px;">
          Structured research with deeper technical momentum analysis and crisp market trade planning.
        </div>
      </div>

      <div style="margin-bottom:14px;">
        <div style="font-size:13px;font-weight:700;color:#171916;">One-Click Google Sign-In</div>
        <div style="font-size:12px;color:#373831;line-height:1.6;margin-top:2px;">
          Seamlessly authenticate with your Google account while maintaining complete data isolation and instant access.
        </div>
      </div>

      <div style="margin-bottom:14px;">
        <div style="font-size:13px;font-weight:700;color:#171916;">Expanded Stock &amp; Derivative Universe</div>
        <div style="font-size:12px;color:#373831;line-height:1.6;margin-top:2px;">
          Universal search covering global equities, Indian NSE/BSE stocks, benchmark indices, and comprehensive option-chain analytics.
        </div>
      </div>

      <div style="margin-bottom:14px;">
        <div style="font-size:13px;font-weight:700;color:#171916;">Personalized 3-Day Stock Intelligence Digest</div>
        <div style="font-size:12px;color:#373831;line-height:1.6;margin-top:2px;">
          Automated multi-asset intelligence synthesized from your active watchlist, portfolio holdings, and search history.
        </div>
      </div>

      <div>
        <div style="font-size:13px;font-weight:700;color:#171916;">Granular Notification Preferences</div>
        <div style="font-size:12px;color:#373831;line-height:1.6;margin-top:2px;">
          Full user control over email digests, price alerts, AI research notes, and portfolio updates directly from your dashboard.
        </div>
      </div>
    </div>

    <div style="text-align:center;margin:28px 0 16px;">
      <a href="${escapeHtml(baseUrl)}/dashboard" style="background-color:#171916;color:#FFFDF8;display:block;padding:16px 18px;border-radius:5px;font-size:14px;font-weight:600;text-decoration:none;box-shadow:0 4px 12px rgba(0,0,0,0.08);">
        Explore the New Lumora AI &rarr;
      </a>
    </div>

    <p style="font-size:11px;color:#505149;text-align:center;line-height:1.5;margin:16px 0 0;">
      You received this one-time product announcement as a registered user of Lumora AI.
    </p>
  `

  const text = `
Lumora AI - What's New: AI research, Google Sign-In & More

${greeting}

Key Enhancements in Lumora AI:
- Upgraded to the AI research engine for market research
- One-Click Google Sign-In
- Expanded Stock & Derivative Coverage (Global & Indian Equities, Options, Indices)
- Personalized 3-Day Stock Intelligence Digests
- Granular Notification Preference Controls

Explore now: ${baseUrl}/dashboard

Need help? lumora.verify@gmail.com
© 2026 Lumora AI
  `.trim()

  return { subject, html: renderMasterEmailFrame({ subject, greeting, contentHtml, logoUrl }), text }
}

let lastLog: Record<string, unknown> | null = null

export async function sendOtpEmail({ email, name, otp, type }: { email: string; name?: string; otp: string; type: "verification" | "reset" }) {
  const { subject, html, text } = buildOtpEmail({ email, name, otp, type })
  const correlationId = createCorrelationId()

  console.log("[EMAIL] sendOtpEmail", JSON.stringify({ correlationId, type, provider: getActiveProviderName() }))

  const result = await sendEmail({ to: email, subject, html, text })
  lastLog = result

  if (!result.success) {
    console.warn(
      `[EMAIL] OTP email not delivered (provider ${getActiveProviderName()})`,
    )
    return { success: false, messageId: result.messageId, correlationId, accepted: result.accepted, error: result.error }
  }

  return { success: true, messageId: result.messageId, correlationId, accepted: result.accepted }
}

export async function sendWelcomeEmail({ email, name }: { email: string; name?: string }) {
  const { subject, html, text } = buildWelcomeEmail({ email, name })
  const correlationId = createCorrelationId()
  console.log("[EMAIL] sendWelcomeEmail", JSON.stringify({ correlationId, email, provider: getActiveProviderName() }))
  const result = await sendEmail({ to: email, subject, html, text })
  lastLog = result
  return { success: result.success, messageId: result.messageId, correlationId, error: result.error }
}

export async function sendForgotPasswordEmail({ email, name, otp, device, location }: { email: string; name?: string; otp: string; device?: string; location?: string }) {
  const { subject, html, text } = buildForgotPasswordEmail({ email, name, otp, device, location })
  const correlationId = createCorrelationId()
  console.log("[EMAIL] sendForgotPasswordEmail", JSON.stringify({ correlationId, email, provider: getActiveProviderName() }))
  const result = await sendEmail({ to: email, subject, html, text })
  lastLog = result
  return { success: result.success, messageId: result.messageId, correlationId, error: result.error }
}

export async function sendSecurityAlertEmail({ email, name, title, description, device, location }: { email: string; name?: string; title: string; description: string; device?: string; location?: string }) {
  const { subject, html, text } = buildSecurityAlertEmail({ email, name, title, description, device, location })
  const correlationId = createCorrelationId()
  console.log("[EMAIL] sendSecurityAlertEmail", JSON.stringify({ correlationId, email, provider: getActiveProviderName() }))
  const result = await sendEmail({ to: email, subject, html, text })
  lastLog = result
  return { success: result.success, messageId: result.messageId, correlationId, error: result.error }
}

export async function sendStockDigestEmail({
  email,
  name,
  stocks,
  summary,
}: {
  email: string
  name?: string
  stocks: Array<{
    symbol: string
    name: string
    price: number
    changePercent: number
    currency: string
  }>
  summary: string
}) {
  const { subject, html, text } = buildStockDigestEmail({ email, name, stocks, summary })
  const correlationId = createCorrelationId()
  console.log("[EMAIL] sendStockDigestEmail", JSON.stringify({ correlationId, email, provider: getActiveProviderName() }))
  const result = await sendEmail({ to: email, subject, html, text })
  lastLog = result
  return { success: result.success, messageId: result.messageId, correlationId, error: result.error }
}

export async function sendInactiveUserEmail({
  email,
  name,
  stocks,
  summary,
}: {
  email: string
  name?: string
  stocks: Array<{
    symbol: string
    name: string
    price: number
    changePercent: number
    currency: string
  }>
  summary: string
}) {
  const { subject, html, text } = buildInactiveUserEmail({ email, name, stocks, summary })
  const correlationId = createCorrelationId()
  console.log("[EMAIL] sendInactiveUserEmail", JSON.stringify({ correlationId, email, provider: getActiveProviderName() }))
  const result = await sendEmail({ to: email, subject, html, text })
  lastLog = result
  return { success: result.success, messageId: result.messageId, correlationId, error: result.error }
}

export async function sendWhatsNewEmail({
  email,
  name,
}: {
  email: string
  name?: string
}) {
  const { subject, html, text } = buildWhatsNewEmail({ email, name })
  const correlationId = createCorrelationId()
  console.log("[EMAIL] sendWhatsNewEmail", JSON.stringify({ correlationId, email, provider: getActiveProviderName() }))
  const result = await sendEmail({ to: email, subject, html, text })
  lastLog = result
  return { success: result.success, messageId: result.messageId, correlationId, error: result.error }
}

export function getLastEmailLog(): Record<string, unknown> | null {
  return lastLog
}




export async function sendPriceAlertEmail(input:{email:string;name:string;symbol:string;price:number;currency:string;target:number;direction:string}){
 const subject="Lumora price alert: "+input.symbol
 const greeting=getDynamicGreeting(input.name), url=getAppBaseUrl()+"/price-alerts"
 const text=`${input.symbol} reached your ${input.direction} threshold of ${input.target} ${input.currency}. Reported price: ${input.price} ${input.currency}. Check your alerts: ${url}\nDelayed market data; research only.`
 const html=renderMasterEmailFrame({subject,greeting,logoUrl:getAppLogoUrl(),contentHtml:`<h2 style="color:#171916;font-size:26px">Your price alert triggered.</h2><p style="color:#373831;line-height:1.7">${escapeHtml(text)}</p><a href="${escapeHtml(url)}" style="display:block;background:#171916;color:#fffdf8;padding:14px;text-align:center;border-radius:5px">View price alerts</a>`})
 return sendEmail({to:input.email,subject,text,html})
}
