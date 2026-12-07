"use client"

import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { ClipboardCheck, HandCoins, Home, Inbox, LogOut, Menu, Plus, ReceiptText, UserRound, Wallet, FileText } from "lucide-react"
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { NotificationBell } from "@/components/shared/notification-bell"
import { ThemeToggle } from "@/components/shared/theme-toggle"
import { useStore } from "@/lib/store"
import { cn } from "@/lib/utils"
import { picAccountName } from "@/lib/positions"

/** Aplikasi lapangan mobile-first: bottom nav ≤ 5 item, tombol utama ≥ 44px (PRD 12.1). */
export function FieldShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const { db, user, logout } = useStore()
  if (!user) return null
  const isPic = user.roles.includes("pic")
  const person = db.persons.find((p) => p.id === user.personId)
  // akun per tanggung jawab di kloter yang sedang berjalan, mis. "Rijal Hotel · Rijal Snack"
  const live = new Set(db.kloters.filter((k) => ["confirmed", "departed", "returned"].includes(k.status)).map((k) => k.id))
  const accounts = isPic && person ? [...new Set(db.picAssignments.filter((a) => a.personId === person.id && live.has(a.kloterId)).map((a) => a.position))].map((p) => picAccountName(person.fullName, p)) : []
  const toReview = isPic ? db.expenses.filter((e) => e.status === "submitted" && db.persons.find((p) => p.id === e.personId)?.personType === "muthowif" && db.picAssignments.some((a) => a.kloterId === e.kloterId && a.personId === user.personId)).length : 0

  const bottom = [
    { href: "/lapangan/beranda", label: "Beranda", icon: Home },
    { href: "/lapangan/pengeluaran", label: "Pengeluaran", icon: ReceiptText },
    { href: "/lapangan/pengeluaran/baru", label: "Tambah", icon: Plus, primary: true },
    { href: "/lapangan/dompet", label: "Dompet", icon: Wallet },
  ]
  const more = [
    // v1.9: dana masuk diinput sendiri oleh penerima; fitur kirim dana dihapus
    { href: "/lapangan/dana-masuk", label: "Dana Masuk", icon: Inbox },
    { href: "/lapangan/laporan", label: "Laporan Kloter", icon: FileText },
    ...(isPic ? [{ href: "/lapangan/review", label: "Review Laporan Muthowif", icon: ClipboardCheck, badge: toReview }] : []),
    // v1.8: honor PIC dihapus — fee PIC dilaporkan sebagai pengeluaran "Fee PIC"
    ...(!isPic ? [{ href: "/lapangan/honor", label: "Dompet Honor", icon: HandCoins }] : []),
    { href: "/lapangan/profil", label: "Profil", icon: UserRound },
  ]

  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col bg-background">
      <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b bg-background/95 px-4 backdrop-blur">
        <span className="grid size-8 place-items-center rounded-lg bg-primary text-xs font-bold text-primary-foreground">4B</span>
        <div className="min-w-0 leading-tight">
          <p className="truncate text-sm font-semibold">{user.name}</p>
          <p className="truncate text-[11px] text-muted-foreground">{isPic ? (accounts.length ? accounts.join(" · ") : `PIC · ${db.cities.find((c) => c.id === person?.defaultCityId)?.name ?? "Lapangan"}`) : "Muthowif"}</p>
        </div>
        <div className="ml-auto flex items-center">
          <ThemeToggle />
          <NotificationBell />
        </div>
      </header>
      <main className="flex-1 px-4 pt-4 pb-28">
        {!user.personId || !db.persons.some((p) => p.id === user.personId) || !db.wallets.some((w) => w.personId === user.personId) ? (
          <div className="rounded-2xl border border-warning/50 bg-warning/10 p-4 text-sm">
            <p className="font-semibold">Akun belum siap dipakai</p>
            <p className="mt-1 text-muted-foreground">
              {!user.personId || !db.persons.some((p) => p.id === user.personId)
                ? "Akun ini belum ditautkan ke data PIC/muthowif. Minta Owner menautkannya di menu Users."
                : "Dompet untuk akun ini belum ada. Minta Finance memeriksa data orang di Master Data."}
            </p>
          </div>
        ) : (
          children
        )}
      </main>
      <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t bg-background/95 backdrop-blur" aria-label="Navigasi utama">
        <ul className="mx-auto grid max-w-lg grid-cols-5">
          {bottom.map((b) => {
            const active = pathname === b.href || (b.href !== "/lapangan/pengeluaran/baru" && pathname.startsWith(b.href + "/") && !pathname.endsWith("/baru"))
            return (
              <li key={b.href}>
                <Link
                  href={b.href}
                  className={cn("flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-muted-foreground", active && "text-foreground")}
                  aria-current={active ? "page" : undefined}
                >
                  {b.primary ? (
                    <span className="grid size-11 place-items-center rounded-full bg-primary text-primary-foreground shadow-md">
                      <b.icon className="size-5" />
                    </span>
                  ) : (
                    <b.icon className="size-5" />
                  )}
                  <span className={b.primary ? "sr-only" : undefined}>{b.label}</span>
                </Link>
              </li>
            )
          })}
          <li>
            <Sheet>
              <SheetTrigger className="relative flex min-h-14 w-full flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-muted-foreground">
                <Menu className="size-5" />
                Lainnya
                {toReview > 0 && <span className="absolute top-2 right-[calc(50%-18px)] size-2 rounded-full bg-destructive" aria-label="ada yang perlu tindakan" />}
              </SheetTrigger>
              <SheetContent side="bottom" className="rounded-t-2xl">
                <SheetHeader>
                  <SheetTitle>Menu</SheetTitle>
                </SheetHeader>
                <ul className="grid gap-1 px-4 pb-6">
                  {more.map((m) => (
                    <li key={m.href}>
                      <Link href={m.href} className="flex min-h-12 items-center gap-3 rounded-lg px-3 hover:bg-muted">
                        <m.icon className="size-5 text-muted-foreground" />
                        <span className="text-sm font-medium">{m.label}</span>
                        {!!m.badge && <span className="ml-auto rounded-full bg-destructive px-2 text-xs font-semibold text-white">{m.badge}</span>}
                      </Link>
                    </li>
                  ))}
                  <li>
                    <button
                      onClick={() => {
                        logout()
                        router.replace("/login")
                      }}
                      className="flex min-h-12 w-full items-center gap-3 rounded-lg px-3 text-left text-destructive hover:bg-destructive/10"
                    >
                      <LogOut className="size-5" />
                      <span className="text-sm font-medium">Keluar</span>
                    </button>
                  </li>
                </ul>
              </SheetContent>
            </Sheet>
          </li>
        </ul>
      </nav>
    </div>
  )
}
