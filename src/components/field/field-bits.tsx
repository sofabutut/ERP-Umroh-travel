import Link from "next/link"
import { ChevronLeft } from "lucide-react"
import { cn } from "@/lib/utils"

export function FieldTitle({ title, back, sub, code }: { title: string; back?: string; sub?: string; code?: string }) {
  return (
    <div className="mb-4">
      {back && (
        <Link href={back} className="mb-1 -ml-1 inline-flex min-h-11 items-center gap-1 text-sm text-muted-foreground">
          <ChevronLeft className="size-4" /> Kembali
        </Link>
      )}
      <div className="flex items-baseline justify-between gap-2">
        <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
        {code && <span className="font-mono text-[10px] text-muted-foreground">{code}</span>}
      </div>
      {sub && <p className="mt-0.5 text-sm text-muted-foreground">{sub}</p>}
    </div>
  )
}

export function Card({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("rounded-2xl border bg-card p-4", className)}>{children}</div>
}
