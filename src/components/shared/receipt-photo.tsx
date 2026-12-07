import { ImageOff, ReceiptText } from "lucide-react"
import { cn } from "@/lib/utils"
import { formatMoney } from "@/lib/money"
import type { Expense } from "@/lib/types"

/** Placeholder foto nota untuk demo frontend. Backend nanti menyajikan file lewat /api/files/[id]. */
export function ReceiptPhoto({ expense, index = 0, className, vendor }: { expense: Expense; index?: number; className?: string; vendor?: string }) {
  if (!expense.hasReceipt || expense.photoCount === 0)
    return (
      <div className={cn("grid place-items-center gap-2 rounded-lg border border-dashed bg-muted/40 p-6 text-center text-muted-foreground", className)}>
        <ImageOff className="size-8" aria-hidden />
        <p className="text-sm font-medium">Tanpa nota</p>
        <p className="max-w-xs text-xs">Alasan: {expense.noReceiptReason}</p>
      </div>
    )
  return (
    <figure className={cn("relative overflow-hidden rounded-lg border bg-[repeating-linear-gradient(45deg,var(--muted),var(--muted)_8px,var(--background)_8px,var(--background)_16px)] p-6", className)}>
      <div className="mx-auto max-w-[240px] rotate-[-1.5deg] rounded-sm bg-white p-4 font-mono text-[11px] leading-relaxed text-slate-800 shadow-lg">
        <div className="mb-2 flex items-center justify-center gap-1 text-xs font-bold"><ReceiptText className="size-3.5" aria-hidden /> {vendor ?? "TOKO / VENDOR"}</div>
        <p className="text-center">فاتورة ضريبية مبسطة</p>
        <hr className="my-2 border-dashed border-slate-300" />
        <p>No: {expense.docNo.replace(/\//g, "")}{index ? `-${index + 1}` : ""}</p>
        <p>Tgl: {expense.expenseDate}</p>
        <p className="truncate">{expense.description}</p>
        <hr className="my-2 border-dashed border-slate-300" />
        <p className="flex justify-between font-bold"><span>TOTAL</span><span>{formatMoney(expense.amountSar, "SAR")}</span></p>
      </div>
      <figcaption className="absolute right-2 bottom-2 rounded bg-background/80 px-1.5 py-0.5 text-[10px] text-muted-foreground">Foto {index + 1}/{expense.photoCount} · demo</figcaption>
    </figure>
  )
}
