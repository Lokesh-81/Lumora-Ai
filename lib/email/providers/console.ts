import type { EmailProvider, SendEmailOptions, SendEmailResult } from "../adapter"

export const consoleProvider: EmailProvider = {
  name: "console",

  async sendEmail(opts: SendEmailOptions): Promise<SendEmailResult> {
    const start = Date.now()
    console.warn("[EMAIL:CONSOLE] No message delivered: SMTP is not configured")
    return {
      success: false,
      messageId: `console-${Date.now()}`,
      provider: "console",
      latency: Date.now() - start,
      accepted: [],
      rejected: [],
      error: "SMTP is not configured",
    }
  },
}
