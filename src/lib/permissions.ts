// can(user, action) — padanan server/auth/permissions.ts (PRD 4.2). Di frontend hanya
// untuk menyembunyikan tombol; penegakan sesungguhnya nanti di server.
import type { Role, User } from "./types"

export type Action =
  | "dashboard.exec"
  | "dashboard.finance"
  | "users.manage"
  | "users.resetPassword"
  | "master.write"
  | "settings.write"
  | "kloter.write"
  | "transfer.office"
  | "fx.write"
  | "expense.approve"
  | "honor.approve"
  | "vendor.pay"
  | "receipt.write"
  | "journal.write"
  | "revaluation.run"
  | "period.close"
  | "period.reopen"
  | "kloter.cancelDeparted"
  | "reports.view"
  | "audit.view"
  | "hr.write"

const MATRIX: Record<Action, Role[]> = {
  "dashboard.exec": ["owner", "director", "finance"],
  "dashboard.finance": ["owner", "director", "finance"],
  "users.manage": ["owner"],
  "users.resetPassword": ["owner"],
  "master.write": ["finance"],
  "settings.write": ["owner", "finance"],
  "kloter.write": ["finance"],
  "transfer.office": ["finance"],
  "fx.write": ["finance"],
  "expense.approve": ["finance"],
  "honor.approve": ["finance"],
  "vendor.pay": ["finance"],
  "receipt.write": ["finance"],
  "journal.write": ["finance"],
  "revaluation.run": ["finance"],
  "period.close": ["finance"],
  "period.reopen": ["owner"],
  "kloter.cancelDeparted": ["owner"],
  "reports.view": ["owner", "director", "finance"],
  "audit.view": ["owner", "director", "finance"],
  "hr.write": ["hr"],
}

export function can(user: User | null, action: Action) {
  return Boolean(user?.roles.some((r) => MATRIX[action].includes(r)))
}

export const isOfficeUser = (u: User | null) => Boolean(u?.roles.some((r) => ["owner", "director", "finance", "hr"].includes(r)))
export const isFieldUser = (u: User | null) => Boolean(u?.roles.some((r) => r === "pic" || r === "muthowif"))
export const homeOf = (u: User | null) => (!u ? "/login" : isOfficeUser(u) ? (u.roles.includes("hr") && u.roles.length === 1 ? "/kantor/karyawan" : "/kantor/dashboard") : "/lapangan/beranda")

export const ROLE_LABEL: Record<Role, string> = {
  owner: "Owner",
  director: "Direktur",
  finance: "Finance",
  pic: "PIC",
  muthowif: "Muthowif",
  hr: "HR",
}
