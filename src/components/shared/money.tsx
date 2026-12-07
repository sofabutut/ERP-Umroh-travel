import type Decimal from "decimal.js"
import { formatMoney } from "@/lib/money"
import type { Currency, Money as MoneyStr } from "@/lib/types"
import { cn } from "@/lib/utils"

export function Money({
  value,
  currency,
  className,
  signed,
  hideCode,
  tone,
}: {
  value: MoneyStr | Decimal | number
  currency: Currency
  className?: string
  /** warnai negatif merah */
  signed?: boolean
  hideCode?: boolean
  tone?: "positive" | "negative" | "muted"
}) {
  const str = formatMoney(value, currency, { hideCode })
  const neg = str.includes("-")
  return (
    <span
      className={cn(
        "num whitespace-nowrap",
        signed && neg && "text-destructive",
        tone === "positive" && "text-success",
        tone === "negative" && "text-destructive",
        tone === "muted" && "text-muted-foreground",
        className,
      )}
    >
      {str}
    </span>
  )
}
