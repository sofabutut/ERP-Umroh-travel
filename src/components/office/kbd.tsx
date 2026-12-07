import { cn } from "@/lib/utils"

export function Kbd({ children, className }: { children: React.ReactNode; className?: string }) {
  return <kbd className={cn("inline-grid min-w-5 place-items-center rounded border bg-muted px-1 font-mono text-[10px] font-medium text-muted-foreground", className)}>{children}</kbd>
}
