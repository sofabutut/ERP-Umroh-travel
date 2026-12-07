// Selector = padanan view database (PRD 11.7) di sisi frontend.
import Decimal from "decimal.js"
import type { DB, Expense, ExpenseReport, JournalEntry, PicPosition, ReportPhase } from "./types"
import { D, sum } from "./money"
import { accountBalance, lineNet, returnedOn } from "./accounting"
import { addDays, daysBetween, inclusiveDays, monthEnd } from "./dates"
import { PHASE_LABEL, picAccountName, positionGroup } from "./positions"
import { itemLineUsd } from "./sales"

/** Nama tampilan. PIC dengan posisi tetap → nama akun, mis. "Rijal Snack Makkah" (v1.7). */
export const personName = (db: DB, id?: string) => {
  const p = db.persons.find((x) => x.id === id)
  if (!p) return "—"
  return p.personType === "pic" && p.picPosition ? picAccountName(p.fullName, p.picPosition) : p.fullName
}
export const travelOf = (db: DB, id?: string) => db.travels.find((t) => t.id === id)
export const cityName = (db: DB, id?: string) => db.cities.find((c) => c.id === id)?.name ?? "—"
export const categoryName = (db: DB, id?: string) => db.categories.find((c) => c.id === id)?.name ?? "—"
export const kloterOf = (db: DB, id?: string) => db.kloters.find((k) => k.id === id)
export const accountName = (db: DB, code: string) => db.accounts.find((a) => a.code === code)?.name ?? code
export const walletOfPerson = (db: DB, personId?: string) => db.wallets.find((w) => w.personId === personId)
export const personOfWallet = (db: DB, walletId?: string | null) => db.persons.find((p) => p.id === db.wallets.find((w) => w.id === walletId)?.personId)
export const walletLabel = (db: DB, walletId: string | null) => (walletId ? personName(db, personOfWallet(db, walletId)?.id) : "Kantor")

// ---------------- Dompet (v_wallet_ledger, v_wallet_balance) ----------------
export interface LedgerRow {
  key: string
  walletId: string
  occurredOn: string
  occurredAt: string
  docType: "transfer" | "intake" | "expense" | "expense_return" | "honor" | "sweep"
  docId: string
  docNo: string
  kloterId?: string
  description: string
  inSar: Decimal
  outSar: Decimal
  status: string
  /** pelaporan PIC (kedatangan/kepulangan) untuk baris pengeluaran */
  phase?: ReportPhase
  balance?: Decimal
}

export function walletLedger(db: DB, walletId: string): LedgerRow[] {
  const rows: LedgerRow[] = []
  for (const t of db.transfers) {
    if (t.status !== "confirmed") continue
    const at = t.respondedAt ?? t.requestedAt
    if (t.toWalletId === walletId)
      rows.push({ key: `t-in-${t.id}`, walletId, occurredOn: at.slice(0, 10), occurredAt: at, docType: "transfer", docId: t.id, docNo: t.docNo, kloterId: t.kloterId, description: `Dana masuk dari ${walletLabel(db, t.fromWalletId)}`, inSar: D(t.amountSar), outSar: new Decimal(0), status: t.status })
    if (t.fromWalletId === walletId) {
      const toMuthowif = Boolean(t.kloterId) && isMuthowif(db, personOfWallet(db, t.toWalletId)?.id ?? "")
      rows.push({ key: `t-out-${t.id}`, walletId, occurredOn: at.slice(0, 10), occurredAt: at, docType: "transfer", docId: t.id, docNo: t.docNo, kloterId: t.kloterId, description: toMuthowif ? `Dana operasional muthowif ${walletLabel(db, t.toWalletId)} – otomatis biaya kloter` : `Kirim ke ${walletLabel(db, t.toWalletId)}`, inSar: new Decimal(0), outSar: D(t.amountSar), status: t.status })
    }
  }
  // v1.9: dana masuk yang diinput sendiri oleh penerima
  for (const f of db.fundIntakes ?? []) {
    if (f.walletId !== walletId) continue
    const from = f.kind === "office_to_pic" ? "kantor" : f.fromPersonId ? personName(db, f.fromPersonId) : "PIC"
    rows.push({ key: `f-${f.id}`, walletId, occurredOn: f.receivedDate, occurredAt: f.createdAt, docType: "intake", docId: f.id, docNo: f.docNo, kloterId: f.kloterId, description: `Dana masuk dari ${from}${f.note ? " – " + f.note : ""}`, inSar: D(f.amountSar), outSar: new Decimal(0), status: "confirmed" })
  }
  for (const e of db.expenses) {
    if (e.walletId !== walletId || e.status === "cancelled") continue
    rows.push({ key: `e-${e.id}`, walletId, occurredOn: e.expenseDate, occurredAt: e.createdAt, docType: "expense", docId: e.id, docNo: e.docNo, kloterId: e.kloterId, phase: e.reportPhase, description: `${e.reportPhase ? PHASE_LABEL[e.reportPhase] + " · " : ""}${categoryName(db, e.categoryId)} – ${e.description}`, inSar: new Decimal(0), outSar: D(e.amountSar), status: e.status })
    if (e.status === "disallowed")
      rows.push({ key: `er-${e.id}`, walletId, occurredOn: (e.decidedAt ?? e.createdAt).slice(0, 10), occurredAt: e.decidedAt ?? e.createdAt, docType: "expense_return", docId: e.id, docNo: e.docNo, kloterId: e.kloterId, description: `Tidak diakui – kembali jadi tanggungan (BR-50a)`, inSar: D(e.amountSar), outSar: new Decimal(0), status: e.status })
  }
  for (const h of db.honorPayments) {
    if (h.payerWalletId !== walletId || h.status === "rejected" || h.method === "offset" || h.method === "migration") continue
    const self = personOfWallet(db, walletId)?.id === h.payeePersonId
    rows.push({ key: `h-${h.id}`, walletId, occurredOn: h.paymentDate, occurredAt: h.paymentDate + "T12:00:00Z", docType: "honor", docId: h.id, docNo: h.docNo, kloterId: h.kloterId, description: h.method === "deduction" ? "Potongan honor (BR-57a)" : self ? "Ambil honor sendiri" : `Bayar honor ${personName(db, h.payeePersonId)}`, inSar: new Decimal(0), outSar: D(h.amountSar), status: h.status })
  }
  for (const s of db.muthowifSweeps ?? []) {
    if (s.walletId !== walletId) continue
    const amt = D(s.amountSar)
    rows.push({ key: `s-${s.id}`, walletId, occurredOn: s.sweepDate, occurredAt: s.sweptAt, docType: "sweep", docId: s.id, docNo: s.docNo, kloterId: s.kloterId, description: amt.isNegative() ? "Tutup operasional – talangan dipotong dari dompet honor" : "Tutup operasional – sisa dipindah ke dompet honor", inSar: amt.isNegative() ? amt.abs() : new Decimal(0), outSar: amt.isNegative() ? new Decimal(0) : amt, status: "approved" })
  }
  rows.sort((a, b) => (a.occurredOn === b.occurredOn ? a.occurredAt.localeCompare(b.occurredAt) : a.occurredOn.localeCompare(b.occurredOn)))
  let run = new Decimal(0)
  for (const r of rows) {
    run = run.plus(r.inSar).minus(r.outSar)
    r.balance = run
  }
  return rows
}

export function walletBalance(db: DB, walletId: string, asOf?: string) {
  const rows = walletLedger(db, walletId).filter((r) => !asOf || r.occurredOn <= asOf)
  const balance = rows.reduce((a, r) => a.plus(r.inSar).minus(r.outSar), new Decimal(0))
  const pendingOut = sum(db.transfers.filter((t) => t.fromWalletId === walletId && t.status === "pending"), (t) => t.amountSar)
  const pendingIn = sum(db.transfers.filter((t) => t.toWalletId === walletId && t.status === "pending"), (t) => t.amountSar)
  const last = rows.at(-1)?.occurredOn
  return { balance, pendingOut, pendingIn, available: balance.minus(pendingOut), lastActivity: last, ageDays: last ? daysBetween(last, db.today) : null }
}

export function allWalletBalances(db: DB, asOf?: string) {
  return db.wallets.map((w) => {
    const person = db.persons.find((p) => p.id === w.personId)!
    return { wallet: w, person, ...walletBalance(db, w.id, asOf) }
  })
}

export function officeCashAvailable(db: DB, entries: JournalEntry[]) {
  const sar = accountBalance(entries, "1-1300").orig.SAR ?? new Decimal(0)
  const pending = sum(db.transfers.filter((t) => t.fromWalletId === null && t.status === "pending"), (t) => t.amountSar)
  return { sar, pending, available: sar.minus(pending) }
}

// ---------------- Dompet muthowif: operasional per kloter + honor (revisi v1.5) ----------------
const OPEN_EXPENSE: Expense["status"][] = ["draft", "submitted", "reviewed", "revision"]

export const sweepOf = (db: DB, personId: string, kloterId: string) => (db.muthowifSweeps ?? []).find((s) => s.personId === personId && s.kloterId === kloterId)

export interface MuthowifOps {
  kloterId: string
  received: Decimal
  returned: Decimal
  spent: Decimal
  /** sisa operasional (0 setelah ditutup) */
  balance: Decimal
  pendingIn: Decimal
  pendingOut: Decimal
  openExpenses: number
  sweep?: DB["muthowifSweeps"][0]
}

/** Dompet operasional muthowif untuk satu kloter. Setelah ditutup (sweep), saldo = 0. */
export function muthowifOps(db: DB, personId: string, kloterId: string): MuthowifOps {
  const w = walletOfPerson(db, personId)
  const tr = db.transfers.filter((t) => t.kloterId === kloterId && w && (t.toWalletId === w.id || t.fromWalletId === w.id))
  const intakes = (db.fundIntakes ?? []).filter((f) => f.personId === personId && f.kloterId === kloterId)
  const received = sum(tr.filter((t) => t.status === "confirmed" && t.toWalletId === w?.id), (t) => t.amountSar).plus(sum(intakes, (f) => f.amountSar))
  const returned = sum(tr.filter((t) => t.status === "confirmed" && t.fromWalletId === w?.id), (t) => t.amountSar)
  const exps = db.expenses.filter((e) => e.personId === personId && e.kloterId === kloterId && e.status !== "cancelled" && e.status !== "disallowed")
  const spent = sum(exps, (e) => e.amountSar)
  const sweep = sweepOf(db, personId, kloterId)
  const pendingIn = sum(tr.filter((t) => t.status === "pending" && t.toWalletId === w?.id), (t) => t.amountSar)
  const pendingOut = sum(tr.filter((t) => t.status === "pending" && t.fromWalletId === w?.id), (t) => t.amountSar)
  const openExpenses = db.expenses.filter((e) => e.personId === personId && e.kloterId === kloterId && OPEN_EXPENSE.includes(e.status)).length
  const balance = sweep ? new Decimal(0) : received.minus(returned).minus(spent)
  return { kloterId, received, returned, spent, balance, pendingIn, pendingOut, openExpenses, sweep }
}

/** Sisa operasional (dihitung ulang dari dokumen, abaikan sweep). */
export function muthowifOpsRemaining(db: DB, personId: string, kloterId: string) {
  const o = muthowifOps(db, personId, kloterId)
  return o.received.minus(o.returned).minus(o.spent)
}

/** Syarat tutup operasional otomatis: kloter sudah pulang/batal, laporan muthowif selesai, tidak ada transfer pending. */
export function sweepBlockers(db: DB, personId: string, kloterId: string) {
  const k = kloterOf(db, kloterId)
  const out: string[] = []
  if (!k || !["returned", "settled", "closed", "cancelled"].includes(k.status)) out.push("kloter belum pulang")
  else {
    // v1.6: laporan masih bisa dikoreksi sampai H+3 setelah pulang → honor baru dihitung setelah terkunci
    const w = expenseEditWindow(db, kloterId)
    if (!w.locked) out.push(`masa koreksi laporan s.d. ${w.lockDate}`)
  }
  const o = muthowifOps(db, personId, kloterId)
  if (o.openExpenses) out.push(`${o.openExpenses} pengeluaran belum diputus Finance`)
  if (!o.pendingIn.isZero() || !o.pendingOut.isZero()) out.push("ada transfer pending")
  return out
}

export interface HonorWalletRow {
  key: string
  date: string
  at: string
  kind: "sweep" | "adjustment"
  docNo: string
  kloterId: string
  description: string
  amount: Decimal
  balance?: Decimal
}

/** Dompet honor muthowif = Σ sisa operasional yang ditutup + koreksi Finance. */
export function muthowifHonorLedger(db: DB, personId: string) {
  const rows: HonorWalletRow[] = []
  for (const s of db.muthowifSweeps ?? []) if (s.personId === personId) rows.push({ key: `s-${s.id}`, date: s.sweepDate, at: s.sweptAt, kind: "sweep", docNo: s.docNo, kloterId: s.kloterId, description: "Sisa dana operasional", amount: D(s.amountSar) })
  for (const a of db.muthowifHonorAdjustments ?? []) if (a.personId === personId) rows.push({ key: `a-${a.id}`, date: a.adjDate, at: a.createdAt, kind: "adjustment", docNo: a.docNo, kloterId: a.kloterId, description: `Koreksi Finance: ${a.reason}`, amount: D(a.amountSar) })
  rows.sort((a, b) => a.at.localeCompare(b.at))
  let run = new Decimal(0)
  for (const r of rows) {
    run = run.plus(r.amount)
    r.balance = run
  }
  return { rows, balance: run }
}

export function muthowifHonorOfKloter(db: DB, personId: string, kloterId: string) {
  const s = sweepOf(db, personId, kloterId)
  const sweep = s ? D(s.amountSar) : new Decimal(0)
  const adjustments = sum((db.muthowifHonorAdjustments ?? []).filter((a) => a.personId === personId && a.kloterId === kloterId), (a) => a.amountSar)
  return { sweep, adjustments, total: sweep.plus(adjustments), swept: Boolean(s) }
}

// ---------------- Koreksi laporan setelah diajukan/disetujui (revisi v1.6) ----------------
export const EDIT_WINDOW_DAYS = 3

/** Masa koreksi pengeluaran per kloter: terbuka sampai H+3 setelah kloter dinyatakan pulang.
 *  Kloter belum pulang = masih terbuka. Kloter ditutup/batal = terkunci. */
export function expenseEditWindow(db: DB, kloterId: string): { locked: boolean; lockDate: string | null; returnedOn: string | null } {
  const k = kloterOf(db, kloterId)
  if (!k) return { locked: true, lockDate: null, returnedOn: null }
  if (k.status === "cancelled") return { locked: true, lockDate: k.statusChangedAt.slice(0, 10), returnedOn: null }
  const declared = db.kloterHistory.filter((h) => h.kloterId === kloterId && h.to === "returned").map((h) => h.at.slice(0, 10)).sort()[0]
  const reached = ["returned", "settled", "closed"].includes(k.status)
  const returnedOn = reached ? declared ?? k.returnDate : null
  const lockDate = returnedOn ? addDays(returnedOn, EDIT_WINDOW_DAYS) : null
  return { locked: k.status === "closed" || (lockDate !== null && db.today > lockDate), lockDate, returnedOn }
}

/** Status yang bisa dikoreksi lewat fitur edit (draft/revisi tetap lewat form biasa). */
export const POST_SUBMIT_EDITABLE: Expense["status"][] = ["submitted", "reviewed", "approved"]

// ---------------- Dana operasional muthowif (otomatis biaya kloter, revisi v1.6) ----------------
/** LEGACY (≤ v1.8): transfer ke muthowif yang dikunci ke kloter. Sejak v1.9 dana PIC → muthowif dicatat
 *  sebagai pengeluaran PIC kategori "Dana ke Muthowif", jadi fungsi ini hanya menampilkan data lama. */
export function muthowifFundings(db: DB, f: { kloterId?: string; fromPersonId?: string; includePending?: boolean } = {}) {
  const fromW = f.fromPersonId ? walletOfPerson(db, f.fromPersonId)?.id : undefined
  return db.transfers
    .filter((t) => t.kloterId && (t.status === "confirmed" || (f.includePending !== false && t.status === "pending")))
    .filter((t) => (!f.kloterId || t.kloterId === f.kloterId) && (!f.fromPersonId || t.fromWalletId === fromW))
    .filter((t) => isMuthowif(db, personOfWallet(db, t.toWalletId)?.id ?? ""))
    .sort((a, b) => a.requestedAt.localeCompare(b.requestedAt))
}

// ---------------- Dana masuk diinput penerima (revisi v1.9) ----------------
export const fundIntakesOf = (db: DB, personId: string) => (db.fundIntakes ?? []).filter((f) => f.personId === personId).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
/** Dana PIC dari kantor yang rekening asalnya belum dipilih Finance (masih di 1-1390). */
export const untaggedIntakes = (db: DB) => (db.fundIntakes ?? []).filter((f) => f.kind === "office_to_pic" && !f.sourceAccount)

/** Kategori sistem "Dana ke Muthowif" (= Dana Operasional Muthowif, akun 5-7200). */
export const opsMuthowifCategory = (db: DB) => db.categories.find((c) => c.systemKey === "OPS_MUTHOWIF")
export const isMuthowifFundingExpense = (db: DB, e: Pick<Expense, "categoryId">) => opsMuthowifCategory(db)?.id === e.categoryId

export interface FundingCheckRow {
  personId: string
  /** dicatat PIC sebagai pengeluaran "Dana ke Muthowif" (+ transfer lama) → dasar biaya kloter */
  picRecorded: Decimal
  /** diinput muthowif sebagai dana operasional → dasar saldo muthowif */
  muthowifRecorded: Decimal
  /** picRecorded − muthowifRecorded; ≠ 0 = perlu dicek */
  gap: Decimal
}

/** v1.9: cocokkan dana PIC → muthowif per kloter. Biaya kloter memakai angka PIC, saldo muthowif memakai angka muthowif. */
export function muthowifFundingCheck(db: DB, kloterId: string): FundingCheckRow[] {
  const opsId = opsMuthowifCategory(db)?.id
  return db.muthowifAssignments
    .filter((a) => a.kloterId === kloterId)
    .map((a) => {
      const w = walletOfPerson(db, a.personId)?.id
      const legacy = sum(db.transfers.filter((t) => t.kloterId === kloterId && t.status === "confirmed" && t.toWalletId === w && t.fromWalletId !== null), (t) => t.amountSar)
      const picRecorded = sum(db.expenses.filter((e) => e.kloterId === kloterId && e.categoryId === opsId && e.muthowifPersonId === a.personId && e.status !== "cancelled" && e.status !== "disallowed"), (e) => e.amountSar).plus(legacy)
      const muthowifRecorded = sum((db.fundIntakes ?? []).filter((f) => f.kloterId === kloterId && f.personId === a.personId), (f) => f.amountSar).plus(legacy)
      return { personId: a.personId, picRecorded, muthowifRecorded, gap: picRecorded.minus(muthowifRecorded) }
    })
}

// ---------------- Penugasan & honor ----------------
export const isAssigned = (db: DB, personId: string, kloterId: string) =>
  db.picAssignments.some((a) => a.personId === personId && a.kloterId === kloterId) ||
  db.muthowifAssignments.some((a) => a.personId === personId && a.kloterId === kloterId)

export function kloterIdsOfPerson(db: DB, personId: string) {
  const ids = new Set<string>()
  db.picAssignments.filter((a) => a.personId === personId).forEach((a) => ids.add(a.kloterId))
  db.muthowifAssignments.filter((a) => a.personId === personId).forEach((a) => ids.add(a.kloterId))
  return [...ids]
}

export function kloterRevenueEstimate(db: DB, kloterId: string) {
  return db.kloterItems.filter((i) => i.kloterId === kloterId).reduce((a, i) => a.plus(itemLineUsd(i)), new Decimal(0))
}

export interface Entitlement {
  assignmentId: string
  type: "pic" | "muthowif"
  kloterId: string
  personId: string
  cityId?: string
  startDate: string
  endDate: string
  days?: number
  position?: DB["picAssignments"][0]["position"]
  /** muthowif: false = dana operasional belum ditutup */
  swept?: boolean
  rateSar: Decimal
  amount: Decimal
  isManual: boolean
  manualReason?: string
  isOverride: boolean
  paid: Decimal
  approved: Decimal
  remaining: Decimal
  active: boolean
}

export function entitlements(db: DB, filter: { kloterId?: string; personId?: string } = {}): Entitlement[] {
  const out: Entitlement[] = []
  // v1.8: honor PIC dihapus — PIC melaporkan fee-nya sebagai pengeluaran kategori "Fee PIC".
  // Yang tersisa hanya honor muthowif (= sisa dana operasional + koreksi Finance).
  for (const a of db.muthowifAssignments) {
    if (filter.kloterId && a.kloterId !== filter.kloterId) continue
    if (filter.personId && a.personId !== filter.personId) continue
    // v1.5: honor muthowif = sisa dana operasional (+ koreksi Finance); uangnya sudah dipegang muthowif → sisa bayar 0
    const days = inclusiveDays(a.startDate, a.endDate)
    const h = muthowifHonorOfKloter(db, a.personId, a.kloterId)
    out.push({ assignmentId: a.id, type: "muthowif", kloterId: a.kloterId, personId: a.personId, startDate: a.startDate, endDate: a.endDate, days, rateSar: new Decimal(0), amount: h.total, isManual: false, isOverride: false, paid: h.total, approved: h.total, remaining: new Decimal(0), active: h.swept, swept: h.swept })
  }
  return out
}

// ---------------- Laporan pengeluaran ----------------
export type ReportStatus = "draft" | "submitted" | "in_review" | "revision" | "approved"
export function reportStatus(db: DB, report: ExpenseReport): ReportStatus {
  const lines = db.expenses.filter((e) => e.reportId === report.id && e.status !== "cancelled")
  if (!lines.length) return "approved"
  if (lines.some((l) => l.status === "revision")) return "revision"
  if (lines.every((l) => l.status === "approved" || l.status === "disallowed")) return "approved"
  if (lines.some((l) => ["approved", "disallowed", "reviewed"].includes(l.status))) return "in_review"
  return "submitted"
}

export const pendingFinanceExpenses = (db: DB) =>
  db.expenses.filter((e) => {
    if (e.status === "reviewed") return true
    if (e.status !== "submitted") return false
    // laporan muthowif harus direview PIC dulu (BR-49)
    return db.persons.find((p) => p.id === e.personId)?.personType !== "muthowif"
  })

export const isMuthowif = (db: DB, personId: string) => db.persons.find((p) => p.id === personId)?.personType === "muthowif"

// ---------------- Kloter P&L (v_kloter_pnl) ----------------
export function kloterPnl(db: DB, entries: JournalEntry[], kloterId: string) {
  const k = kloterOf(db, kloterId)!
  const recognized = Boolean(returnedOn(k))
  let revenue = new Decimal(0)
  const costByCat = new Map<string, Decimal>()
  for (const e of entries)
    for (const l of e.lines) {
      if (l.kloterId !== kloterId) continue
      if (l.accountCode.startsWith("4-")) revenue = revenue.minus(lineNet(l))
      if (l.accountCode === "1-1700" || l.accountCode.startsWith("5-")) {
        const key = l.categoryId ?? "lain"
        costByCat.set(key, (costByCat.get(key) ?? new Decimal(0)).plus(lineNet(l)))
      }
    }
  if (!recognized && k.status !== "cancelled") revenue = kloterRevenueEstimate(db, kloterId)
  const cost = [...costByCat.values()].reduce((a, b) => a.plus(b), new Decimal(0))
  const gross = revenue.minus(cost)
  const margin = revenue.isZero() ? new Decimal(0) : gross.div(revenue).times(100)
  const honor = (costByCat.get("c-hon-m") ?? new Decimal(0)).plus(costByCat.get("c-hon-p") ?? new Decimal(0))
  // biaya lapangan yang belum disetujui (estimasi)
  // muthowif tidak dihitung: dana operasionalnya sudah tercatat sebagai biaya kloter saat transfer diterima
  const pendingSar = sum(db.expenses.filter((e) => e.kloterId === kloterId && ["draft", "submitted", "reviewed", "revision"].includes(e.status) && !isMuthowif(db, e.personId)), (e) => e.amountSar)
  return { kloter: k, recognized, revenue, cost, gross, margin, costByCat, honor, pendingSar, costPerPax: k.pax ? cost.div(k.pax) : new Decimal(0) }
}

/** Posisi tagihan satu kloter (v1.7 diperjelas).
 *  - total       : tagihan kloter (pax × harga item)
 *  - received    : dibayar langsung oleh travel untuk kloter ini
 *  - fromDeposit : dipotong otomatis dari deposit travel saat kloter pulang (J-15)
 *  - outstanding : sisa tagihan (> 0) — sebelum pulang = tagihan − dibayar; sesudah pulang = saldo piutang
 *  - overpaid    : kelebihan bayar (sebelum pulang; dipindah ke deposit saat pulang, J-17)
 *  - depositAvailable / coveredByDeposit : deposit travel yang akan otomatis menutup sisa saat pulang */
export function kloterPaymentSummary(db: DB, entries: JournalEntry[], kloterId: string) {
  const k = kloterOf(db, kloterId)!
  const receipts = db.travelReceipts.filter((r) => r.kloterId === kloterId)
  const received = sum(receipts, (r) => r.amountUsd)
  const ar = accountBalance(entries, "1-1500", { kloterId }).usd
  const prepaid = accountBalance(entries, "2-1300", { kloterId }).usd.negated()
  const fromDeposit = entries
    .filter((e) => e.ruleCode === "J-15" && e.sourceId === kloterId)
    .flatMap((e) => e.lines)
    .filter((l) => l.accountCode === "2-1200")
    .reduce((a, l) => a.plus(lineNet(l)), new Decimal(0))
  const total = kloterRevenueEstimate(db, kloterId)
  const recognized = Boolean(returnedOn(k))
  const cancelled = k.status === "cancelled"
  const raw = cancelled ? new Decimal(0) : recognized ? ar : total.minus(received)
  const outstanding = Decimal.max(raw, 0)
  const overpaid = cancelled ? new Decimal(0) : Decimal.max(raw.negated(), 0)
  const depositAvailable = Decimal.max(accountBalance(entries, "2-1200", { partyId: k.travelId }).usd.negated(), 0)
  const coveredByDeposit = recognized || cancelled ? new Decimal(0) : Decimal.min(depositAvailable, outstanding)
  const state: "paid" | "partial" | "unpaid" | "overpaid" | "cancelled" = cancelled ? "cancelled" : overpaid.greaterThan(0) ? "overpaid" : outstanding.isZero() ? "paid" : received.isZero() && fromDeposit.isZero() ? "unpaid" : "partial"
  return { receipts, received, ar, prepaid, fromDeposit, total, outstanding, overpaid, depositAvailable, coveredByDeposit, recognized, state }
}

export const PAYMENT_STATE_LABEL = { paid: "Lunas", partial: "Sebagian", unpaid: "Belum bayar", overpaid: "Lebih bayar", cancelled: "Batal" } as const

/** Kartu travel: mutasi piutang / deposit / dibayar di muka per transaksi, dengan saldo berjalan. */
export function travelStatement(db: DB, entries: JournalEntry[], travelId: string) {
  let ar = new Decimal(0)
  let dep = new Decimal(0)
  let pre = new Decimal(0)
  const rows: { id: string; date: string; doc: string; rule?: string; memo: string; kloterCode?: string; dAr: Decimal; dDep: Decimal; dPre: Decimal; ar: Decimal; dep: Decimal; pre: Decimal; net: Decimal }[] = []
  for (const e of entries) {
    let dAr = new Decimal(0)
    let dDep = new Decimal(0)
    let dPre = new Decimal(0)
    let kloterId: string | undefined
    for (const l of e.lines) {
      if (l.partyId !== travelId) continue
      if (l.accountCode === "1-1500") dAr = dAr.plus(lineNet(l))
      else if (l.accountCode === "2-1200") dDep = dDep.minus(lineNet(l))
      else if (l.accountCode === "2-1300") dPre = dPre.minus(lineNet(l))
      else continue
      kloterId ??= l.kloterId
    }
    if (dAr.isZero() && dDep.isZero() && dPre.isZero()) continue
    ar = ar.plus(dAr)
    dep = dep.plus(dDep)
    pre = pre.plus(dPre)
    rows.push({ id: e.id, date: e.entryDate, doc: e.sourceDocNo ?? e.entryNo, rule: e.ruleCode, memo: e.memo, kloterCode: kloterOf(db, kloterId)?.code, dAr, dDep, dPre, ar, dep, pre, net: dep.plus(pre).minus(ar) })
  }
  return rows
}

export function travelBalances(db: DB, entries: JournalEntry[], travelId: string, asOf?: string) {
  const f = { partyId: travelId, to: asOf }
  return {
    ar: accountBalance(entries, "1-1500", f).usd,
    deposit: accountBalance(entries, "2-1200", f).usd.negated(),
    prepaid: accountBalance(entries, "2-1300", f).usd.negated(),
  }
}

// ---------------- Settlement & periode ----------------
export function settlementBlockers(db: DB, kloterId: string) {
  const blockers: string[] = []
  const exps = db.expenses.filter((e) => e.kloterId === kloterId && e.status !== "cancelled")
  const open = exps.filter((e) => !["approved", "disallowed"].includes(e.status))
  if (open.length) blockers.push(`${open.length} pengeluaran belum selesai diproses`)
  const pending = db.transfers.filter((t) => t.kloterId === kloterId && t.status === "pending")
  if (pending.length) blockers.push(`${pending.length} transfer masih pending`)
  const unswept = db.muthowifAssignments.filter((a) => a.kloterId === kloterId && !sweepOf(db, a.personId, kloterId))
  if (unswept.length) blockers.push(`${unswept.length} dana operasional muthowif belum ditutup`)
  const honorPending = db.honorPayments.filter((h) => h.kloterId === kloterId && h.status === "requested")
  if (honorPending.length) blockers.push(`${honorPending.length} pembayaran honor lama menunggu persetujuan`)
  return blockers
}

export function periodChecklist(db: DB, period: string) {
  const end = monthEnd(period)
  const start = period + "-01"
  const inPeriod = (d: string) => d >= start && d <= end
  const kloters = db.kloters.filter((k) => inPeriod(k.returnDate) && !["settled", "closed", "cancelled"].includes(k.status))
  const expenses = db.expenses.filter((e) => inPeriod(e.expenseDate) && ["draft", "submitted", "reviewed", "revision"].includes(e.status))
  const honors = db.honorPayments.filter((h) => inPeriod(h.paymentDate) && h.status === "requested")
  // v1.9: dana PIC dari kantor yang rekening asalnya belum dipilih Finance (saldo akun 1-1390)
  const untagged = untaggedIntakes(db).filter((f) => inPeriod(f.receivedDate))
  const reval = db.revaluations.some((r) => r.period === period && !r.isReversed)
  const prev = db.fiscalPeriods.filter((p) => p.period < period)
  const prevClosed = prev.every((p) => p.status === "closed" || p.period < "2026-09")
  const ok = !kloters.length && !expenses.length && !honors.length && reval && prevClosed
  return { kloters, expenses, honors, untagged, reval, prevClosed, ok }
}

export const isPeriodClosed = (db: DB, date: string) => db.fiscalPeriods.find((p) => p.period === date.slice(0, 7))?.status === "closed"

export function expensesForPerson(db: DB, personId: string): Expense[] {
  return db.expenses.filter((e) => e.personId === personId)
}

/** v1.8: kategori pengeluaran yang boleh dipilih. PIC hanya kategori kelompok posisinya
 *  (airport / snack / catering / hotel); muthowif kategori umum. `keepId` = kategori lama baris yang dikoreksi. */
export function expenseCategoriesFor(db: DB, role: "pic" | "muthowif", picPosition?: PicPosition, keepId?: string) {
  const group = positionGroup(picPosition)
  return db.categories
    .filter((c) => c.id === keepId || (c.isActive && !c.isSystem && c.allowedFor.includes(role) && (role !== "pic" || !c.picGroup || c.picGroup === group)) || (role === "pic" && c.systemKey === "OPS_MUTHOWIF"))
    .sort((a, b) => a.sortOrder - b.sortOrder)
}
