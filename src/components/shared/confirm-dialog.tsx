"use client"

import * as React from "react"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"

/**
 * Setiap aksi yang mengubah uang/status minta konfirmasi dengan ringkasan (PRD 12.1).
 * `reason` = wajib isi alasan (min. 3 karakter) sebelum tombol aktif.
 */
export function ConfirmDialog({
  trigger,
  title,
  description,
  confirmLabel = "Ya, lanjutkan",
  destructive,
  reason,
  reasonLabel = "Alasan",
  onConfirm,
  open,
  onOpenChange,
}: {
  trigger?: React.ReactNode
  title: string
  description?: React.ReactNode
  confirmLabel?: string
  destructive?: boolean
  reason?: boolean
  reasonLabel?: string
  onConfirm: (reason: string) => void | boolean | { ok: boolean }
  open?: boolean
  onOpenChange?: (o: boolean) => void
}) {
  const [text, setText] = React.useState("")
  const [inner, setInner] = React.useState(false)
  const isOpen = open ?? inner
  const setOpen = onOpenChange ?? setInner
  const id = React.useId()
  return (
    <AlertDialog
      open={isOpen}
      onOpenChange={(o) => {
        setOpen(o)
        if (!o) setText("")
      }}
    >
      {trigger && <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>}
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          {description && <AlertDialogDescription asChild><div className="text-sm text-muted-foreground">{description}</div></AlertDialogDescription>}
        </AlertDialogHeader>
        {reason && (
          <div className="grid gap-1.5">
            <Label htmlFor={id}>{reasonLabel} *</Label>
            <Textarea id={id} value={text} onChange={(e) => setText(e.target.value)} rows={3} autoFocus />
          </div>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel>Batal</AlertDialogCancel>
          <AlertDialogAction
            disabled={reason && text.trim().length < 3}
            className={destructive ? "bg-destructive text-white hover:bg-destructive/90" : undefined}
            onClick={(e) => {
              const r = onConfirm(text.trim())
              const failed = r === false || (typeof r === "object" && r && !r.ok)
              if (failed) e.preventDefault()
            }}
          >
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
