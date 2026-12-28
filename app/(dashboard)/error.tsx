"use client"
import { ErrorScreen } from "@/components/error-screen"
export default function DashboardError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ErrorScreen code={500} reset={reset} compact />
}
