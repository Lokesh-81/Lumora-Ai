import { NextResponse } from "next/server"
import { buildInstrumentContext } from "@/lib/context"
import { generateInvestmentResearch, getAiErrorDiagnostic, DISCLAIMER, AiConfigError, AiBillingError } from "@/lib/ai/provider"
import { verifiedAiUser, consumeAiBudget } from "@/lib/ai-budget"
import { readJson, researchSchema } from "@/lib/security-policy"

export const runtime = "nodejs"
export const maxDuration = 60

export async function POST(req: Request) {
  const caller=await verifiedAiUser(req)
  if("response" in caller)return caller.response
  const parsed=await readJson(req,researchSchema)
  if(!parsed.ok)return parsed.response
  const quota=await consumeAiBudget(caller.userId)
  if(quota)return quota
  const {symbol}=parsed.data
  const built = await buildInstrumentContext(symbol, { newsCount: 8 })
  if (!built) {
    return NextResponse.json({ error: "Unable to load market data for this symbol." }, { status: 404 })
  }

  try {
    const research = await generateInvestmentResearch({ name: built.name, context: built.context })
    return NextResponse.json(
      { research, meta: { symbol: built.quote.symbol, name: built.name } },
      { headers: { "Cache-Control": "no-store" } },
    )
  } catch (err) {
    const message =
      err instanceof AiBillingError
        ? "Research is temporarily unavailable — quota exceeded."
        : err instanceof AiConfigError
          ? "Research is temporarily unavailable. Please try again later."
          : "Research is temporarily unavailable — the model provider returned an error."
    console.error("[Lumora AI] research failed", getAiErrorDiagnostic(err))
    return NextResponse.json({ error: message, disclaimer: DISCLAIMER }, { status: 200 })
  }
}
