"use client"

import Link from "next/link"
import { useSessionHint } from "@/lib/session-hint"

interface StartFreeButtonProps {
  children?: React.ReactNode
  className?: string
}

export function StartFreeButton({
  children = "Start free",
  className = "btn btn--gold",
}: StartFreeButtonProps) {
  const knownSession = useSessionHint()
  const href = knownSession ? "/dashboard" : "/sign-up"

  return (
    <Link prefetch={false} href={href} className={className}>
      {children}
    </Link>
  )
}
