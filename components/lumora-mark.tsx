import Image from "next/image"

/** Shared official Lumora symbol. Transparent source pixels; no theme tint or tile. */
export function LumoraMark({ className = "h-8 w-8", showText = false }: { className?: string; showText?: boolean }) {
  return <div className="lumora-brand">
    <span className={"lumora-brand-icon " + className}>
      <Image src="/lumora-icon-v2.png" alt={showText ? "" : "Lumora AI"} width={512} height={512} className="lumora-brand-image" unoptimized />
    </span>
    {showText && <span className="lumora-brand-text">Lumora<span className="lumora-brand-ai">AI</span></span>}
  </div>
}
