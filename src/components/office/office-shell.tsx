"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import {
  ArrowLeftRight,
  BarChart3,
  BookOpen,
  Building2,
  CheckSquare,
  ClipboardList,
  Database,
  FileClock,
  FileText,
  HandCoins,
  Landmark,
  LayoutDashboard,
  LogOut,
  Plane,
  RotateCcw,
  Settings,
  ShieldCheck,
  Users,
  Wallet,
} from "lucide-react"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
} from "@/components/ui/sidebar"
import { Separator } from "@/components/ui/separator"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { NotificationBell } from "@/components/shared/notification-bell"
import { ThemeToggle } from "@/components/shared/theme-toggle"
import { useStore } from "@/lib/store"
import { can, ROLE_LABEL, type Action } from "@/lib/permissions"
import { pendingFinanceExpenses, untaggedIntakes } from "@/lib/selectors"
import { fmtDate } from "@/lib/dates"

interface NavItem {
  href: string
  label: string
  icon: React.ComponentType<{ className?: string }>
  need?: Action
  badge?: number
}

export function OfficeShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const { db, user, logout, resetDemo } = useStore()
  if (!user) return null

  const approvals = pendingFinanceExpenses(db).length + db.honorPayments.filter((h) => h.status === "requested").length + untaggedIntakes(db).length
  const groups: { label: string; items: NavItem[] }[] = [
    {
      label: "Utama",
      items: [
        { href: "/kantor/dashboard", label: "Dashboard", icon: LayoutDashboard, need: "dashboard.exec" },
        { href: "/kantor/kloter", label: "Kloter", icon: Plane, need: "reports.view" },
        { href: "/kantor/approval", label: "Approval", icon: CheckSquare, need: "reports.view", badge: approvals },
      ],
    },
    {
      label: "Keuangan",
      items: [
        { href: "/kantor/dompet", label: "Dompet & Transfer", icon: Wallet, need: "reports.view" },
        { href: "/kantor/kas-bank", label: "Kas & Bank", icon: Landmark, need: "reports.view" },
        { href: "/kantor/invoice", label: "Invoice Travel", icon: FileText, need: "reports.view" },
        { href: "/kantor/penerimaan-travel", label: "Penerimaan Travel", icon: HandCoins, need: "reports.view" },
        { href: "/kantor/akuntansi/jurnal", label: "Akuntansi", icon: BookOpen, need: "reports.view" },
        { href: "/kantor/laporan", label: "Laporan", icon: BarChart3, need: "reports.view" },
      ],
    },
    {
      label: "Administrasi",
      items: [
        { href: "/kantor/master/travel", label: "Master Data", icon: Database, need: "reports.view" },
        { href: "/kantor/pengaturan", label: "Pengaturan", icon: Settings, need: "reports.view" },
        { href: "/kantor/users", label: "Manajemen User", icon: ShieldCheck, need: "users.manage" },
        { href: "/kantor/audit-log", label: "Audit Log", icon: FileClock, need: "audit.view" },
        { href: "/kantor/karyawan", label: "Data Karyawan", icon: Users },
      ],
    },
  ]
  const isActive = (href: string) => {
    const base = href.split("/").slice(0, 3).join("/")
    return pathname === href || pathname.startsWith(base + "/") || pathname === base
  }
  const rateToday = db.exchangeRates.some((r) => r.rateDate === db.today)

  return (
    <SidebarProvider>
      <Sidebar collapsible="icon">
        <SidebarHeader>
          <Link href="/kantor/dashboard" className="flex items-center gap-2 rounded-lg px-1 py-1.5">
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-sidebar-primary font-bold text-sidebar-primary-foreground">4B</span>
            <span className="flex min-w-0 flex-col leading-tight group-data-[collapsible=icon]:hidden">
              <span className="truncate text-sm font-semibold">ERP 4 Brothers</span>
              <span className="truncate text-[11px] text-sidebar-foreground/70">Keuangan · Land Arrangement</span>
            </span>
          </Link>
        </SidebarHeader>
        <SidebarContent>
          {groups.map((g) => {
            const items = g.items.filter((i) => !i.need || can(user, i.need) || (i.href === "/kantor/karyawan" && user.roles.includes("hr")))
            const visible = items.filter((i) => i.href !== "/kantor/karyawan" || user.roles.some((r) => ["hr", "owner", "director", "finance"].includes(r)))
            if (!visible.length) return null
            return (
              <SidebarGroup key={g.label}>
                <SidebarGroupLabel>{g.label}</SidebarGroupLabel>
                <SidebarGroupContent>
                  <SidebarMenu>
                    {visible.map((i) => (
                      <SidebarMenuItem key={i.href}>
                        <SidebarMenuButton asChild isActive={isActive(i.href)} tooltip={i.label}>
                          <Link href={i.href}>
                            <i.icon />
                            <span>{i.label}</span>
                          </Link>
                        </SidebarMenuButton>
                        {!!i.badge && <SidebarMenuBadge className="bg-sidebar-primary text-sidebar-primary-foreground">{i.badge}</SidebarMenuBadge>}
                      </SidebarMenuItem>
                    ))}
                  </SidebarMenu>
                </SidebarGroupContent>
              </SidebarGroup>
            )
          })}
        </SidebarContent>
        <SidebarFooter>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton tooltip="Reset data demo" onClick={resetDemo}>
                <RotateCcw />
                <span>Reset data demo</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
        <SidebarRail />
      </Sidebar>
      <SidebarInset className="min-w-0">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b bg-background/90 px-3 backdrop-blur sm:px-4">
          <SidebarTrigger aria-label="Buka/tutup menu" />
          <Separator orientation="vertical" className="mx-1 h-5" />
          <div className="hidden items-center gap-2 text-xs text-muted-foreground md:flex">
            <Building2 className="size-3.5" aria-hidden />
            <span>Hari ini {fmtDate(db.today)}</span>
            {!rateToday && (
              <Link href="/kantor/master/kurs" className="rounded-md bg-warning/15 px-1.5 py-0.5 font-medium text-warning-foreground ring-1 ring-warning/40 hover:bg-warning/25 dark:text-warning">
                Kurs BI hari ini belum diinput
              </Link>
            )}
          </div>
          <div className="ml-auto flex items-center gap-1">
            <ThemeToggle />
            <NotificationBell />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="ml-1 flex items-center gap-2 rounded-lg px-1.5 py-1 hover:bg-muted" aria-label="Menu akun">
                  <Avatar className="size-7">
                    <AvatarFallback className="bg-primary text-[11px] text-primary-foreground">{user.name.split(" ").map((s) => s[0]).slice(0, 2).join("")}</AvatarFallback>
                  </Avatar>
                  <span className="hidden text-left leading-tight sm:block">
                    <span className="block text-xs font-medium">{user.name}</span>
                    <span className="block text-[11px] text-muted-foreground">{user.roles.map((r) => ROLE_LABEL[r]).join(" · ")}</span>
                  </span>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="font-normal">
                  <p className="text-sm font-medium">{user.name}</p>
                  <p className="text-xs text-muted-foreground">{user.email}</p>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link href="/kantor/profil">
                    <ClipboardList /> Profil & password
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/login">
                    <ArrowLeftRight /> Ganti akun demo
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={() => {
                    logout()
                    router.replace("/login")
                  }}
                >
                  <LogOut /> Keluar
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-5 sm:px-6">{children}</main>
      </SidebarInset>
    </SidebarProvider>
  )
}
