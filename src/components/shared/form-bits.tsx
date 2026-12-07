"use client"

import * as React from "react"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { cn } from "@/lib/utils"
import type { Currency } from "@/lib/types"
import { formatMoney, parseMoneyInput } from "@/lib/money"

/** Label terlihat + error di dekat field (ui-ux-pro-max §8). */
export function Field({ label, htmlFor, hint, error, required, children, className }: { label: string; htmlFor?: string; hint?: React.ReactNode; error?: string; required?: boolean; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("grid gap-1.5", className)}>
      <Label htmlFor={htmlFor}>
        {label}
        {required && <span className="text-destructive" aria-hidden> *</span>}
      </Label>
      {children}
      {error ? <p className="text-xs text-destructive" role="alert">{error}</p> : hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  )
}

export function MoneyInput({ id, value, onChange, currency, className, placeholder = "0,00", autoFocus, large }: { id?: string; value: string; onChange: (v: string) => void; currency: Currency; className?: string; placeholder?: string; autoFocus?: boolean; large?: boolean }) {
  const parsed = parseMoneyInput(value)
  return (
    <div className={cn("relative", className)}>
      <span className={cn("pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 font-mono text-xs text-muted-foreground", large && "text-sm")}>{currency}</span>
      <Input
        id={id}
        inputMode="decimal"
        autoComplete="off"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoFocus={autoFocus}
        aria-invalid={value !== "" && parsed === null}
        className={cn("num pl-12 text-right", large && "h-12 text-lg font-semibold")}
      />
      {value !== "" && parsed !== null && value !== formatMoney(parsed, currency, { hideCode: true }) && (
        <p className="mt-1 text-right text-xs text-muted-foreground num">= {formatMoney(parsed, currency)}</p>
      )}
    </div>
  )
}

export function SimpleSelect({ id, value, onChange, options, placeholder = "Pilih…", className, disabled }: { id?: string; value: string | undefined; onChange: (v: string) => void; options: { value: string; label: React.ReactNode; disabled?: boolean }[]; placeholder?: string; className?: string; disabled?: boolean }) {
  return (
    <Select value={value || undefined} onValueChange={onChange} disabled={disabled}>
      <SelectTrigger id={id} className={cn("w-full", className)}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value} disabled={o.disabled}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
