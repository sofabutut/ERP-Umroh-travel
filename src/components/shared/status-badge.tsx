import { cn } from "@/lib/utils"
import { PHASE_LABEL } from "@/lib/positions"
import type { ReportPhase } from "@/lib/types"

// Warna status seragam di seluruh aplikasi (PRD 12.1).
type Tone = "gray" | "blue" | "yellow" | "green" | "red" | "black"

const TONE: Record<Tone, string> = {
  gray: "bg-muted text-muted-foreground ring-border",
  blue: "bg-info/10 text-info ring-info/25",
  yellow: "bg-warning/15 text-warning-foreground ring-warning/40 dark:text-warning",
  green: "bg-success/10 text-success ring-success/25",
  red: "bg-destructive/10 text-destructive ring-destructive/25",
  black: "bg-foreground text-background ring-foreground",
}

const MAP: Record<string, [string, Tone]> = {
  // kloter
  draft: ["Draft", "gray"],
  confirmed: ["Dikonfirmasi", "blue"],
  departed: ["Berangkat", "blue"],
  returned: ["Pulang", "yellow"],
  settled: ["Settled", "green"],
  closed: ["Ditutup", "black"],
  cancelled: ["Dibatalkan", "black"],
  // transfer
  pending: ["Menunggu", "blue"],
  rejected: ["Ditolak", "red"],
  // pengeluaran
  submitted: ["Diajukan", "blue"],
  reviewed: ["Direview PIC", "blue"],
  revision: ["Perlu revisi", "yellow"],
  approved: ["Disetujui", "green"],
  disallowed: ["Tidak diakui", "red"],
  in_review: ["Diproses", "blue"],
  edited: ["Dikoreksi", "yellow"],
  // honor
  requested: ["Diajukan", "blue"],
  received: ["Sudah terima", "green"],
  not_received: ["Belum terima", "red"],
  // jurnal & periode
  posted: ["Posted", "green"],
  reversed: ["Dibalik", "black"],
  open: ["Terbuka", "green"],
  // lain
  overdue: ["Terlambat settlement", "red"],
  active: ["Aktif", "green"],
  inactive: ["Nonaktif", "black"],
}

export function StatusBadge({ status, label, className }: { status: string; label?: string; className?: string }) {
  const [text, tone] = MAP[status] ?? [status, "gray" as Tone]
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset",
        TONE[tone],
        className,
      )}
    >
      {label ?? text}
    </span>
  )
}

export function statusLabel(status: string) {
  return MAP[status]?.[0] ?? status
}

/** Label pelaporan PIC: Kedatangan / Kepulangan. Muthowif tidak punya fase → tidak tampil. */
export function PhaseBadge({ phase, className, prefix }: { phase?: ReportPhase | null; className?: string; prefix?: boolean }) {
  if (!phase) return null
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-md px-1.5 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset",
        phase === "arrival" ? "bg-chart-1/10 text-foreground ring-chart-1/40" : "bg-chart-2/10 text-foreground ring-chart-2/40",
        className,
      )}
    >
      {prefix ? `Pelaporan ${PHASE_LABEL[phase].toLowerCase()}` : PHASE_LABEL[phase]}
    </span>
  )
}
