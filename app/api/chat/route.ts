import { auth } from "@/lib/auth"
import { headers } from "next/headers"
import { db } from "@/lib/db"
import { chatConversation, chatMessage } from "@/lib/db/schema"
import { streamChat, chatMarketContext, CHAT_SYSTEM, type ChatMessageInput } from "@/lib/ai/provider"
import { buildInstrumentContext } from "@/lib/context"
import { eq, and } from "drizzle-orm"
import { enforceRateLimit, clientIp } from "@/lib/ratelimit"
import { logActivity } from "@/app/actions/activity"

export const runtime = "nodejs"
export const maxDuration = 60

type IncomingMessage = { role: "user" | "assistant"; content: string }

const MAX_MESSAGE_LENGTH = 4_000
const MAX_HISTORY_MESSAGES = 12
const MAX_HISTORY_MESSAGE_LENGTH = 6_000

// Build grounded market context once. A selected symbol already supplies live
// quote/news/technical context, so do not make a second ticker-context lookup
// or a separate AI-analysis call before the actual chat completion.
async function buildChatContext(message: string, symbol?: string, timeframe?: string): Promise<{ block: string; sources: string[] }> {
  const sources = new Set<string>()
  const parts: string[] = []
  let hasSelectedContext = false

  if (symbol && symbol.trim()) {
    try {
      const built = await buildInstrumentContext(symbol.trim(), {
        horizon: timeframe || "swing",
        newsCount: 6,
      })
      if (built) {
        hasSelectedContext = true
        sources.add("Live quote")
        sources.add("Technical indicators")
        sources.add("Recent news")
        parts.push(`SELECTED SYMBOL CONTEXT (${timeframe || "swing"} horizon):
${built.context}`)
      }
    } catch {
      // Fall through to ticker detection if selected-symbol context is unavailable.
    }
  }

  // Only detect/fetch context from the message when no selected-symbol context
  // was successfully built. This avoids duplicate market-data work per turn.
  if (!hasSelectedContext) {
    try {
      const detected = await chatMarketContext(message)
      if (detected) {
        sources.add("Live quote")
        parts.push(detected)
      }
    } catch {
      // Market context is best-effort; chat remains available without it.
    }
  }

  return { block: parts.join("\n\n"), sources: [...sources] }
}

const STRUCTURE_RULES = `

RESPONSE FORMAT RULES (apply to every reply):
- Prefer structured, scannable answers over long essays. Use clearly labelled cards/sections such as:
  Recommendation, Confidence, Entry, Target, Stop Loss, Risk, Reasoning, Sources.
- Use markdown tables, bullet lists, and bold labels. Keep prose tight.
- If you reference a price, level, or metric, cite it from LIVE MARKET DATA above.
- End trading-style answers with "Educational purposes only." and a Sources line (e.g., Technical Indicators, Live Market Data, Recent News).
- NEVER say "I don't have live market data" or "I lack real-time data" when SELECTED SYMBOL CONTEXT or LIVE MARKET DATA is present — you DO have it. Use it.`

export async function POST(req: Request) {
  const rateLimitResponse = await enforceRateLimit(`chat:${clientIp(req)}`, 5, 60_000)
  if (rateLimitResponse) return rateLimitResponse

  let body: {
    conversationId?: number
    message?: string
    history?: IncomingMessage[]
    symbol?: string
    timeframe?: string
  }
  try {
    body = await req.json()
  } catch {
    return Response.json({ error: "Invalid request body." }, { status: 400 })
  }

  const message = typeof body.message === "string" ? body.message.trim() : ""
  if (!message) {
    return Response.json({ error: "A message is required." }, { status: 400 })
  }
  if (message.length > MAX_MESSAGE_LENGTH) {
    return Response.json({ error: "Message is too long. Please keep it under 4,000 characters." }, { status: 413 })
  }

  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 })
  }
  const userId = session.user.id

  let conversationId = body.conversationId
  let isNewConversation = false
  try {
    if (!conversationId) {
      const [conv] = await db
        .insert(chatConversation)
        .values({ userId, title: message.slice(0, 60) || "New chat" })
        .returning()
      conversationId = conv.id
      isNewConversation = true
    } else {
      const conv = await db
        .select({ id: chatConversation.id })
        .from(chatConversation)
        .where(and(eq(chatConversation.id, conversationId), eq(chatConversation.userId, userId)))
        .limit(1)
      if (!conv.length) {
        return Response.json({ error: "Conversation not found." }, { status: 404 })
      }
    }

    await db.insert(chatMessage).values({
      conversationId,
      role: "user",
      content: message,
    })

    if (isNewConversation) {
      const preview = message.length > 60 ? message.slice(0, 60).trimEnd() + "…" : message
      logActivity({ type: "chat", title: `Asked Lumora AI: ${preview}`, href: "/chat" }).catch(() => {})
    }
  } catch {
    console.error("[Chat] conversation setup failed")
    return Response.json({ error: "Could not start the chat. Please try again." }, { status: 500 })
  }

  // Bound client-supplied history to keep prompt size and per-request work stable.
  const history: ChatMessageInput[] = Array.isArray(body.history)
    ? body.history
        .filter((m): m is IncomingMessage =>
          !!m &&
          (m.role === "user" || m.role === "assistant") &&
          typeof m.content === "string" &&
          m.content.trim().length > 0,
        )
        .slice(-MAX_HISTORY_MESSAGES)
        .map((m) => ({
          role: m.role,
          content: m.content.slice(0, MAX_HISTORY_MESSAGE_LENGTH),
        }))
    : []

  const fullHistory: ChatMessageInput[] = [...history, { role: "user", content: message }]

  const encoder = new TextEncoder()
  const stream = new ReadableStream({
    async start(controller) {
      let assistantText = ""
      let usageTokens = 0
      const send = (event: unknown) =>
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`))

      try {
        const { block: marketContext, sources } = await buildChatContext(
          message,
          typeof body.symbol === "string" ? body.symbol.slice(0, 100) : undefined,
          typeof body.timeframe === "string" ? body.timeframe.slice(0, 40) : undefined,
        )

        const systemExtra = marketContext
          ? `${CHAT_SYSTEM}\n\n${marketContext}${STRUCTURE_RULES}`
          : `${CHAT_SYSTEM}${STRUCTURE_RULES}`

        for await (const event of streamChat(
          fullHistory,
          marketContext || sources.length ? { system: systemExtra } : undefined,
        )) {
          if (event.type === "delta") {
            assistantText += event.text
            send({ type: "token", token: event.text })
          } else if (event.type === "done") {
            usageTokens = event.usage.completionTokens
            send({ type: "done", conversationId, tokens: usageTokens })
          } else if (event.type === "error") {
            send({ type: "error", message: event.message })
          }
        }
      } catch {
        console.error("[Chat] model request failed")
        send({ type: "error", message: "Analysis failed. Please try again." })
      } finally {
        if (assistantText) {
          await db.insert(chatMessage).values({
            conversationId,
            role: "assistant",
            content: assistantText,
            tokens: usageTokens,
          })
          await db
            .update(chatConversation)
            .set({ updatedAt: new Date() })
            .where(eq(chatConversation.id, conversationId))
        }
        controller.close()
      }
    },
  })

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  })
}
