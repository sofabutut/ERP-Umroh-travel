import Link from "next/link"
import { ArrowRight } from "lucide-react"
import { cn } from "@/lib/utils"

export function StatCard({
  label,
  value,
  sub,
  icon,
  href,
  tone,
  className,
}: {
  label: string
  value: React.ReactNode
  sub?: React.ReactNode
  icon?: React.ReactNode
  href?: string
  tone?: "default" | "warning" | "danger" | "success"
  className?: string
}) {
  const body = (
    <div
      className={cn(
        "group flex h-full flex-col gap-1.5 rounded-xl border bg-card p-4 transition-colors",
        href && "hover:border-ring/50",
        tone === "warning" && "border-warning/50 bg-warning/5",
        tone === "danger" && "border-destructive/40 bg-destructive/5",
        tone === "success" && "border-success/40 bg-success/5",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2 text-xs font-medium text-muted-foreground">
        <span className="flex items-center gap-1.5 [&_svg]:size-3.5">
          {icon}
          {label}
        </span>
        {href && <ArrowRight className="size-3.5 opacity-0 transition-opacity group-hover:opacity-100" aria-hidden />}
      </div>
      <div className="num text-xl font-semibold tracking-tight">{value}</div>
      {sub && <div className="text-xs text-muted-foreground">{sub}</div>}
    </div>
  )
  return href ? (
    <Link href={href} className="block rounded-xl focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
      {body}
    </Link>
  ) : (
    body
  )
}
