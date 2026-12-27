import { LumoraMark } from "@/components/lumora-mark"

export default function GlobalLoading() {
  return (
    <div className="fixed inset-0 z-[99990] flex flex-col items-center justify-center bg-[var(--bg)]">
      <div className="flex flex-col items-center gap-4 text-center p-6">
        <div className="animate-pulse"><LumoraMark className="h-16 w-16" /></div>
        <span className="font-heading text-2xl font-bold tracking-tight text-[var(--text-primary)]">LUMORA AI</span>
        <p className="text-xs font-mono uppercase tracking-widest text-[var(--text-tertiary)]">Loading workspace&hellip;</p>
      </div>
    </div>
  )
}
