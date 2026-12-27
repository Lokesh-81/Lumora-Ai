import { NextResponse } from "next/server"
import { buildInstrumentContext } from "@/lib/context"
import { generateAnalysis, getAiErrorDiagnostic, DISCLAIMER, AiConfigError, AiBillingError, AiOverloadedError } from "@/lib/ai/provider"
import type { ReasoningObject } from "@/lib/ai/engine/reasoning"
import { verifiedAiUser, consumeAiBudget } from "@/lib/ai-budget"
import { readJson, analyzeSchema } from "@/lib/security-policy"
import { logActivity } from "@/app/actions/activity"

export const runtime = "nodejs"
export const maxDuration = 30

function log(..._args: unknown[]) {
  // Request bodies and upstream diagnostics may contain user-supplied data.
  // Keep production request payloads out of application logs.
}

export async function POST(req: Request) {
  log("=== AI ANALYSIS REQUEST ===")

  const caller=await verifiedAiUser(req)
  if("response" in caller)return caller.response
  const parsed=await readJson(req,analyzeSchema)
  if(!parsed.ok)return parsed.response
  const quota=await consumeAiBudget(caller.userId)
  if(quota)return quota
  const {symbol,horizon}=parsed.data

  logActivity({ type: "analysis", title: `Generated AI analysis for ${symbol.toUpperCase()}`, ticker: symbol.toUpperCase(), href: `/markets?symbol=${symbol.toUpperCase()}` }).catch(() => {})

  const accept = req.headers.get("accept") ?? ""
  log("Accept header:", accept)

  async function tryAnalyze(name: string, reasoning: ReasoningObject) {
    log("=== AI ANALYSIS ===")
    try {
      const analysis = await generateAnalysis({ name, horizon, context: "", reasoning })
      log("=== AI SUCCESS ===")
      log("Recommendation:", analysis.recommendation, "Confidence:", analysis.confidenceScore)
      return analysis
    } catch (err) {
      log("=== AI FAILED ===")
      log("Error type:", (err as Error).name)
      log("Error message:", (err as Error).message)
      if ((err as Error).cause) {
        log("Error cause:", (err as Error).cause)
      }
      log("Diagnostic:", JSON.stringify(getAiErrorDiagnostic(err)))
      throw err
    }
  }

  if (accept.includes("text/event-stream")) {
    const encoder = new TextEncoder()
    const stream = new ReadableStream({
      async start(controller) {
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: "started", symbol })}\n\n`))
          log("Sent: started event")

          log("Building instrument context for:", symbol)
          const built = await buildInstrumentContext(symbol, { horizon })
          if (!built) {
            log("Context build failed: no market data")
            controller.enqueue(
              encoder.encode(`data: ${JSON.stringify({ type: "error", message: "Unable to load market data for this symbol." })}\n\n`),
            )
            return
          }
          log("Context built for:", built.name)
          log("Context length:", built.context.length, "chars")
          log("Quote:", built.quote.symbol, built.quote.price, built.quote.currency)
          log("News count:", built.news.length)

          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: "loading", message: `Analyzing ${built.name}…` })}\n\n`))
          log("Sent: loading event")

          const analysis = await tryAnalyze(built.name, built.reasoning)
          log("Sending: complete event with analysis")

          controller.enqueue(
            encoder.encode(
              `data: ${JSON.stringify({
                type: "complete",
                analysis,
                meta: { symbol: built.quote.symbol, name: built.name, horizon },
              })}\n\n`,
            ),
          )
          log("=== STREAM COMPLETE ===")
        } catch (err) {
          const errorMessage = err instanceof AiBillingError
            ? "AI analysis quota is temporarily exceeded. Please try again in a few moments."
            : err instanceof AiConfigError
            ? "AI service is not configured. Please contact support."
            : err instanceof AiOverloadedError
            ? err.message
             : "AI analysis is temporarily unavailable. Please try again."
          log("=== STREAM ERROR ===", errorMessage)
          controller.enqueue(
            encoder.encode(
              `data: ${JSON.stringify({ type: "error", message: errorMessage })}\n\n`,
            ),
          )
        } finally {
          controller.close()
        }
      },
    })
    return new Response(stream, {
      headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-store", "X-Accel-Buffering": "no" },
    })
  }

  log("Building instrument context (non-stream) for:", symbol)
  const built = await buildInstrumentContext(symbol, { horizon })
  if (!built) {
    log("Context build failed: no market data")
    return NextResponse.json({ error: "Unable to load market data for this symbol." }, { status: 404 })
  }
  log("Context built for:", built.name)

  try {
    const analysis = await tryAnalyze(built.name, built.reasoning)
    log("Returning JSON response")
    return NextResponse.json(
      { analysis, meta: { symbol: built.quote.symbol, name: built.name, horizon } },
      { headers: { "Cache-Control": "no-store" } },
    )
  } catch (err) {
    const errorMessage = err instanceof AiBillingError
      ? "AI analysis quota is temporarily exceeded. Please try again in a few moments."
      : err instanceof AiConfigError
      ? "AI service is not configured. Please contact support."
      : err instanceof AiOverloadedError
      ? err.message
      : "AI analysis is temporarily unavailable. Please try again."
    return NextResponse.json({ error: errorMessage }, { status: 503 })
  }
}
