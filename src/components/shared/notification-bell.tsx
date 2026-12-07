"use client"

import Link from "next/link"
import { Bell } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { useStore } from "@/lib/store"
import { fmtDateTime } from "@/lib/dates"
import { cn } from "@/lib/utils"

export function NotificationBell({ className }: { className?: string }) {
  const { db, user, actions } = useStore()
  if (!user) return null
  const mine = db.notifications.filter((n) => (n.recipientPersonId && n.recipientPersonId === user.personId) || (n.recipientRole && user.roles.includes(n.recipientRole))).slice(0, 20)
  const unread = mine.filter((n) => !n.read)
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className={cn("relative", className)} aria-label={`Notifikasi, ${unread.length} belum dibaca`}>
          <Bell />
          {unread.length > 0 && (
            <span className="absolute -top-0.5 -right-0.5 grid min-w-4 place-items-center rounded-full bg-destructive px-1 text-[10px] leading-4 font-semibold text-white" aria-hidden>
              {unread.length}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between border-b px-3 py-2">
          <span className="text-sm font-semibold">Notifikasi</span>
          {unread.length > 0 && (
            <button className="text-xs text-muted-foreground hover:text-foreground" onClick={() => actions.markNotificationsRead(unread.map((n) => n.id))}>
              Tandai semua dibaca
            </button>
          )}
        </div>
        <ul className="max-h-96 overflow-y-auto">
          {mine.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted-foreground">Belum ada notifikasi</li>}
          {mine.map((n) => (
            <li key={n.id} className="border-b last:border-0">
              <Link href={n.href ?? "#"} onClick={() => actions.markNotificationsRead([n.id])} className={cn("block px-3 py-2.5 hover:bg-muted", !n.read && "bg-info/5")}>
                <div className="flex items-start gap-2">
                  {!n.read && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-info" aria-label="belum dibaca" />}
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{n.title}</p>
                    <p className="text-xs text-muted-foreground">{n.body}</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">{fmtDateTime(n.at)}</p>
                  </div>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  )
}
