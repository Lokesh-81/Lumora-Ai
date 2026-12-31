CREATE TABLE IF NOT EXISTS "price_alert" (
 "id" serial PRIMARY KEY,
 "userId" text NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
 "symbol" text NOT NULL,
 "currency" text NOT NULL,
 "direction" text NOT NULL CHECK ("direction" IN ('above','below')),
 "target" numeric NOT NULL CHECK ("target" > 0 AND "target" <= 1000000000),
 "emailEnabled" boolean NOT NULL DEFAULT false,
 "triggeredAt" timestamp,
 "checkedAt" timestamp,
 "emailState" text NOT NULL DEFAULT 'not-sent',
 "createdAt" timestamp NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS price_alert_user_idx ON "price_alert" ("userId");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS price_alert_pending_idx ON "price_alert" ("checkedAt" NULLS FIRST,"id") WHERE "triggeredAt" IS NULL;
