import { and, asc, eq } from "drizzle-orm"
import type { PgDatabase } from "drizzle-orm/pg-core"
import * as schema from "./db/schema"
const { chatConversation, chatMessage } = schema
type ChatDb = PgDatabase<any, typeof schema>

function ownerCondition(id: number, userId: string) {
  return and(eq(chatConversation.id, id), eq(chatConversation.userId, userId))
}

/** The caller supplies only its server-authenticated identity. */
export function ownedMessageQuery(db: ChatDb, id: number, userId: string) {
  return db.select({ message: chatMessage })
    .from(chatMessage)
    .innerJoin(chatConversation, eq(chatMessage.conversationId, chatConversation.id))
    .where(ownerCondition(id, userId))
    .orderBy(asc(chatMessage.createdAt))
}

/** Recheck ownership under lock on every write, even after a long AI stream. */
export async function appendOwnedMessage(db: ChatDb, id: number, userId: string, role: "user" | "assistant", content: string, tokens?: number) {
  return db.transaction(async tx => {
    const owner = ownerCondition(id, userId)
    const [row] = await tx.select({ id: chatConversation.id }).from(chatConversation).where(owner).for("update")
    if (!row) return false
    await tx.insert(chatMessage).values({ conversationId: id, role, content, tokens })
    await tx.update(chatConversation).set({ updatedAt: new Date() }).where(owner)
    return true
  })
}
