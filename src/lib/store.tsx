"use client"

// Store frontend (STUB service layer). Setiap aksi memvalidasi aturan bisnis PRD Bab 5
// dan mengembalikan pesan error "manusiawi (BR-xx)". Saat backend dibangun, isi fungsi
// ini diganti pemanggilan Server Action dengan kontrak yang sama.
import * as React from "react"
import { toast } from "sonner"
import type {
  Currency,
  DB,
  Expense,
  HonorPayment,
  Invoice,
  JournalEntry,
  JournalLine,
  Kloter,
  KloterItem,
  KloterStatus,
  FlightInfo,
  Person,
  PicPosition,
  ReportPhase,
  Role,
  User,
} from "./types"
import { buildSeed, currentToday, migrateDB } from "./mock/seed"
import { accountBalance, BusinessError, computeRevaluation, deriveJournals, getRateToUsd, returnedOn, safeRate } from "./accounting"
import { cityOfPosition, PHASE_LABEL, PIC_GROUP_LABEL, picAccountName, positionFullLabel, positionGroup } from "./positions"
import { DEFAULT_SAR_PER_USD, isTime, toUsd } from "./sales"
import { buildInvoiceContent, formatInvoiceNo, invoiceSeqKey, kloterNoForTravel } from "./invoice"
import { D, formatMoney, m2, r8, sum } from "./money"
import { addDays, fmtDate, monthEnd, rangesOverlap } from "./dates"
import {
  entitlements,
  expenseEditWindow,
  isAssigned,
  isMuthowif,
  isPeriodClosed,
  kloterOf,
  muthowifOpsRemaining,
  officeCashAvailable,
  periodChecklist,
  personName,
  POST_SUBMIT_EDITABLE,
  settlementBlockers,
  sweepBlockers,
  sweepOf,
  walletBalance,
  walletOfPerson,
  travelOf,
} from "./selectors"
import Decimal from "decimal.js"

const DB_KEY = "erp4b-db"
const SESSION_KEY = "erp4b-session"

type Result = { ok: true; id?: string } | { ok: false; error: string }

interface StoreValue {
  db: DB
  journals: JournalEntry[]
  user: User | null
  ready: boolean
  login: (userId: string) => void
  logout: () => void
  resetDemo: () => void
  actions: ReturnType<typeof makeActions>
}

const StoreContext = React.createContext<StoreValue | null>(null)

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [db, setDb] = React.useState<DB>(() => buildSeed())
  const [userId, setUserId] = React.useState<string | null>(null)
  const [ready, setReady] = React.useState(false)

  React.useEffect(() => {
    // hidrasi dari localStorage hanya sekali setelah mount (tidak tersedia saat SSR)
    /* eslint-disable react-hooks/set-state-in-effect */
    let loaded: DB | null = null
    try {
      const raw = localStorage.getItem(DB_KEY)
      if (raw) {
        loaded = migrateDB(JSON.parse(raw) as DB)
      }
      // sesi per tab (sessionStorage) supaya tab Finance & tab PIC bisa berdampingan;
      // tab baru memakai login terakhir sebagai awal
      setUserId(sessionStorage.getItem(SESSION_KEY) ?? localStorage.getItem(SESSION_KEY))
    } catch {
      /* storage tidak tersedia: tetap jalan dengan seed */
    }
    // tanggal asli dipasang setelah mount (bukan saat render) — berlaku juga untuk seed baru
    const today = currentToday()
    setDb((prev) => ({ ...(loaded ?? prev), today }))
    setReady(true)
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [])

  // Sinkron antar tab: perubahan di tab lain langsung dimuat di tab ini.
  const lastSaved = React.useRef<string | null>(null)
  React.useEffect(() => {
    function onStorage(e: StorageEvent) {
      if (e.key !== DB_KEY || !e.newValue || e.newValue === lastSaved.current) return
      try {
        const parsed = migrateDB(JSON.parse(e.newValue) as DB)
        if (!parsed) return
        lastSaved.current = e.newValue
        setDb({ ...parsed, today: currentToday() })
      } catch {
        /* abaikan data rusak */
      }
    }
    window.addEventListener("storage", onStorage)
    return () => window.removeEventListener("storage", onStorage)
  }, [])

  // Ganti hari otomatis kalau aplikasi dibiarkan terbuka melewati tengah malam.
  React.useEffect(() => {
    const id = window.setInterval(() => {
      const t = currentToday()
      setDb((prev) => (prev.today === t ? prev : { ...prev, today: t }))
    }, 60_000)
    return () => window.clearInterval(id)
  }, [])

  React.useEffect(() => {
    if (!ready) return
    try {
      const raw = JSON.stringify(db)
      if (raw === lastSaved.current) return
      lastSaved.current = raw
      localStorage.setItem(DB_KEY, raw)
    } catch {
      /* abaikan */
    }
  }, [db, ready])

  const user = React.useMemo(() => db.users.find((u) => u.id === userId) ?? null, [db.users, userId])
  const journals = React.useMemo(() => deriveJournals(db), [db])
  // v1.6: dompet operasional muthowif ditutup otomatis setelah masa koreksi H+3 lewat —
  // dicek saat aplikasi dibuka & saat tanggal berganti, tidak menunggu aksi user.
  React.useEffect(() => {
    if (!ready) return
    // eslint-disable-next-line react-hooks/set-state-in-effect -- job otomatis (padanan cron backend)
    setDb((prev) => {
      const draft = structuredClone(prev)
      // salinan dangkal: identitas baru supaya cache jurnal yang dihitung dari draft (di tengah mutasi) tidak terpakai
      return autoSweep(draft) + autoSettle(draft) > 0 ? { ...draft } : prev
    })
  }, [ready, db.today])
  // Aksi membaca state terbaru lewat ref, hanya di event handler (bukan saat render).
  const latest = React.useRef({ db, user })
  React.useLayoutEffect(() => {
    latest.current = { db, user }
  })
  // eslint-disable-next-line react-hooks/refs -- closure hanya dipanggil dari event handler, bukan saat render
  const [actions] = React.useState(() =>
    makeActions(
      () => latest.current.db,
      (next) => {
        latest.current = { ...latest.current, db: next }
        setDb(next)
      },
      () => latest.current.user,
    ),
  )

  const value: StoreValue = {
    db,
    journals,
    user,
    ready,
    actions,
    login: (id) => {
      setUserId(id)
      try {
        sessionStorage.setItem(SESSION_KEY, id)
        localStorage.setItem(SESSION_KEY, id)
      } catch {}
      setDb((d) => ({ ...d, auditLogs: [log(d, d.users.find((u) => u.id === id)?.name ?? "", "login", "users", d.users.find((u) => u.id === id)?.email ?? d.users.find((u) => u.id === id)?.loginPhone ?? ""), ...d.auditLogs] }))
    },
    logout: () => {
      setUserId(null)
      try {
        sessionStorage.removeItem(SESSION_KEY)
        localStorage.removeItem(SESSION_KEY)
      } catch {}
    },
    resetDemo: () => {
      setDb({ ...buildSeed(), today: currentToday() })
      toast.success("Data demo dikembalikan ke kondisi awal")
    },
  }
  // TEMP-QA-HOOK: hanya untuk tes otomatis di mode development
  if (typeof window !== "undefined" && process.env.NODE_ENV === "development") {
    ;(window as unknown as Record<string, unknown>).__erp = { db: () => latest.current.db, journals: () => deriveJournals(latest.current.db), actions, login: value.login, user: () => latest.current.user }
  }
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

export function useStore() {
  const ctx = React.useContext(StoreContext)
  if (!ctx) throw new Error("useStore harus di dalam StoreProvider")
  return ctx
}

// ---------------- util ----------------
let idCounter = 0
const uid = (p: string) => `${p}-${Date.now().toString(36)}-${(idCounter++).toString(36)}`
const stamp = (db: DB) => `${db.today}T${new Date().toISOString().slice(11)}`

function nextDoc(db: DB, type: string, date: string) {
  const period = type === "KLT" ? date.slice(0, 4) : date.slice(0, 7)
  const key = `${type}:${period}`
  db.sequences[key] = (db.sequences[key] ?? 0) + 1
  const n = String(db.sequences[key]).padStart(4, "0")
  return type === "KLT" ? `KLT-${period}-${n}` : `${type}/${period.replace("-", "/")}/${n}`
}

function log(db: DB, userName: string, action: DB["auditLogs"][0]["action"], tableName: string, recordLabel: string, note?: string) {
  return { id: uid("al"), at: stamp(db), userName, action, tableName, recordLabel, note }
}

function notify(db: DB, n: Omit<DB["notifications"][0], "id" | "read" | "at">) {
  db.notifications.unshift({ ...n, id: uid("n"), read: false, at: stamp(db) })
}

export const hasRole = (u: User | null, ...roles: Role[]) => Boolean(u && u.roles.some((r) => roles.includes(r)))

function requirePeriodOpen(db: DB, date: string, what = "Transaksi") {
  if (isPeriodClosed(db, date)) throw new BusinessError("BR-77", `${what} bertanggal ${date} jatuh di periode yang sudah dikunci`)
}
function requireRate(db: DB, c: Currency, date: string) {
  return getRateToUsd(db, c, date)
}

// ---------------- Aksi ----------------
function makeActions(get: () => DB, set: (next: DB) => void, getUser: () => User | null) {
  function run(label: string, fn: (d: DB, user: User) => string | void, opts: { silent?: boolean } = {}): Result {
    const user = getUser()
    if (!user) return { ok: false, error: "Sesi berakhir, silakan login ulang" }
    const draft = structuredClone(get())
    try {
      const id = fn(draft, user)
      autoSweep(draft)
      // salinan dangkal = identitas baru → cache deriveJournals dari draft (dihitung sebelum mutasi selesai) tidak terpakai
      set({ ...draft })
      if (!opts.silent) toast.success(label)
      return { ok: true, id: id || undefined }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      toast.error(msg)
      return { ok: false, error: msg }
    }
  }
  const audit = (d: DB, u: User, action: DB["auditLogs"][0]["action"], table: string, rec: string, note?: string) => d.auditLogs.unshift(log(d, u.name, action, table, rec, note))
  const journalsOf = (d: DB) => deriveJournals(d)

  return {
    // ===== Dana masuk diinput sendiri oleh penerima (revisi v1.9, menggantikan kirim dana + konfirmasi) =====
    /** PIC: dana dari kantor (tanpa kloter). Muthowif: dana operasional dari PIC untuk satu kloter.
     *  Saldo langsung bertambah, tanpa persetujuan & tanpa koreksi. */
    recordFundIntake(input: { personId: string; amountSar: string; receivedDate: string; note: string; kloterId?: string; fromPersonId?: string }) {
      return run("Dana masuk dicatat, saldo bertambah", (d, u) => {
        if (u.personId !== input.personId) throw new BusinessError("F-04", "Dana masuk hanya bisa diinput oleh penerimanya sendiri")
        const p = d.persons.find((x) => x.id === input.personId)
        const w = walletOfPerson(d, input.personId)
        if (!p || !w) throw new BusinessError("F-04", "Dompet tidak ditemukan")
        const amt = D(input.amountSar || "0")
        if (!amt.greaterThan(0)) throw new BusinessError("BR-03", "Jumlah harus lebih dari 0")
        if (!input.receivedDate) throw new BusinessError("BR-34", "Tanggal terima wajib diisi")
        if (input.receivedDate > d.today) throw new BusinessError("BR-34", "Tanggal terima tidak boleh di masa depan")
        if (input.note.trim().length < 3) throw new BusinessError("BR-34", "Catatan wajib diisi (minimal 3 karakter)")
        requirePeriodOpen(d, input.receivedDate, "Dana masuk")
        const muth = p.personType === "muthowif"
        let kloterId: string | undefined
        let fromPersonId: string | undefined
        if (muth) {
          const k = kloterOf(d, input.kloterId)
          if (!k) throw new BusinessError("BR-41", "Pilih kloter yang Anda pegang")
          if (!d.muthowifAssignments.some((a) => a.personId === p.id && a.kloterId === k.id)) throw new BusinessError("BR-41", `Anda tidak ditugaskan di ${k.code}`)
          if (["draft", "closed", "cancelled"].includes(k.status)) throw new BusinessError("BR-41", `${k.code} tidak sedang berjalan`)
          if (sweepOf(d, p.id, k.id)) throw new BusinessError("BR-42", `Dana operasional ${k.code} sudah ditutup (sisa sudah pindah ke dompet honor)`)
          kloterId = k.id
          if (input.fromPersonId) {
            if (!d.picAssignments.some((a) => a.kloterId === k.id && a.personId === input.fromPersonId)) throw new BusinessError("BR-41", `PIC tersebut tidak ditugaskan di ${k.code}`)
            fromPersonId = input.fromPersonId
          }
        } else {
          if (p.personType !== "pic") throw new BusinessError("F-04", "Hanya PIC & muthowif yang punya dompet lapangan")
          // jurnal J-05 bertanggal terima → kurs SAR hari itu wajib ada
          requireRate(d, "SAR", input.receivedDate)
        }
        const f = { id: uid("dms"), docNo: nextDoc(d, "DMS", input.receivedDate), kind: muth ? ("pic_to_muthowif" as const) : ("office_to_pic" as const), personId: p.id, walletId: w.id, amountSar: m2(amt), receivedDate: input.receivedDate, note: input.note.trim(), kloterId, fromPersonId, createdBy: u.name, createdAt: stamp(d) }
        d.fundIntakes.unshift(f)
        const k = kloterOf(d, kloterId)
        if (muth) {
          if (fromPersonId) notify(d, { recipientPersonId: fromPersonId, template: "fund_intake", title: "Muthowif mencatat dana dari Anda", body: `${personName(d, p.id)} mencatat terima ${formatMoney(amt, "SAR")} untuk ${k?.code}. Pastikan Anda sudah mencatat pengeluaran "Dana ke Muthowif".`, href: "/lapangan/pengeluaran" })
        } else notify(d, { recipientRole: "finance", template: "fund_intake", title: "Dana masuk PIC", body: `${personName(d, p.id)} mencatat terima ${formatMoney(amt, "SAR")} dari kantor (${fmtDate(input.receivedDate)}). Pilih rekening asal dananya.`, href: "/kantor/dompet/dana-masuk" })
        audit(d, u, "create", "fund_intakes", f.docNo, `${formatMoney(amt, "SAR")}${k ? " – " + k.code : " dari kantor"}: ${f.note}`)
        return f.id
      })
    },
    /** Finance memilih rekening kantor asal dana PIC (J-05b). Bisa diganti selama periode tanggal pemilihan masih terbuka. */
    setIntakeSource(id: string, source: "CASH_SAR" | "BANK_USD") {
      return run("Rekening asal dana disimpan", (d, u) => {
        if (!hasRole(u, "finance")) throw new BusinessError("F-04", "Hanya Finance yang memilih rekening asal dana")
        const f = d.fundIntakes.find((x) => x.id === id)
        if (!f || f.kind !== "office_to_pic") throw new Error("Dana masuk tidak ditemukan")
        if (f.sourceSetAt) requirePeriodOpen(d, f.sourceSetAt.slice(0, 10), "Pemilihan rekening sebelumnya")
        requirePeriodOpen(d, d.today, "Pemilihan rekening")
        const before = f.sourceAccount
        f.sourceAccount = source
        f.sourceSetBy = u.name
        f.sourceSetAt = stamp(d)
        audit(d, u, "update", "fund_intakes", f.docNo, `Rekening asal: ${before ? INTAKE_SOURCE_LABEL[before] + " → " : ""}${INTAKE_SOURCE_LABEL[source]}`)
      })
    },

    // ===== Pengeluaran (Alur D) =====
    saveExpense(input: ExpenseInput & { id?: string; personId: string; kloterId: string }) {
      return run(input.id ? "Pengeluaran diperbarui" : "Pengeluaran tersimpan sebagai draft", (d, u) => {
        const k = kloterOf(d, input.kloterId)
        if (!k) throw new BusinessError("BR-45", "Kloter wajib dipilih")
        if (!isAssigned(d, input.personId, k.id)) throw new BusinessError("BR-46", "Anda tidak ditugaskan di kloter ini")
        if (["closed", "cancelled"].includes(k.status)) throw new BusinessError("BR-25", "Kloter sudah ditutup/batal, tidak bisa menambah pengeluaran")
        if (isMuthowif(d, input.personId) && sweepOf(d, input.personId, k.id)) throw new BusinessError("BR-42", "Dana operasional kloter ini sudah ditutup, pengeluaran tidak bisa ditambah")
        const reportPhase = validateExpenseInput(d, k, input.personId, input, input.id ? d.expenses.find((x) => x.id === input.id)?.categoryId : undefined)
        const wallet = walletOfPerson(d, input.personId)!
        if (input.id) {
          const e = d.expenses.find((x) => x.id === input.id)!
          if (!["draft", "revision"].includes(e.status)) throw new BusinessError("INVALID_TRANSITION", "Hanya draft/revisi yang bisa diubah")
          Object.assign(e, { ...input, reportPhase, picPosition: input.picPosition || undefined, muthowifPersonId: input.muthowifPersonId || undefined, amountSar: m2(input.amountSar) })
          d.expenseEvents.push({ id: uid("ev"), expenseId: e.id, action: "update", actor: u.name, at: stamp(d) })
          audit(d, u, "update", "expenses", e.docNo)
          return e.id
        }
        const e: Expense = { id: uid("exp"), docNo: nextDoc(d, "EXP", d.today), source: "app", walletId: wallet.id, personId: input.personId, createdByUserId: u.id, kloterId: input.kloterId, cityId: input.cityId, reportPhase, picPosition: input.picPosition || (reportPhase ? d.persons.find((p) => p.id === input.personId)?.picPosition : undefined), categoryId: input.categoryId, muthowifPersonId: input.muthowifPersonId || undefined, expenseDate: input.expenseDate, amountSar: m2(input.amountSar), description: input.description, hasReceipt: input.hasReceipt, noReceiptReason: input.hasReceipt ? undefined : input.noReceiptReason, photoCount: input.photoCount, vendorId: input.vendorId || undefined, status: "draft", createdAt: stamp(d) }
        d.expenses.unshift(e)
        d.expenseEvents.push({ id: uid("ev"), expenseId: e.id, action: "create", actor: u.name, at: stamp(d) })
        audit(d, u, "create", "expenses", e.docNo, formatMoney(e.amountSar, "SAR"))
        return e.id
      })
    },
    cancelExpense(id: string, reason?: string) {
      return run("Pengeluaran dibatalkan, saldo dompet kembali", (d, u) => {
        const e = d.expenses.find((x) => x.id === id)!
        if (!["draft", "revision"].includes(e.status)) throw new BusinessError("INVALID_TRANSITION", "Hanya draft/revisi yang bisa dibatalkan")
        if (e.status === "revision" && !(reason && reason.trim().length >= 3)) throw new BusinessError("INVALID_TRANSITION", "Alasan wajib untuk membatalkan baris revisi")
        e.status = "cancelled"
        e.decisionNote = reason ?? e.decisionNote
        d.expenseEvents.push({ id: uid("ev"), expenseId: e.id, action: "cancel", actor: u.name, note: reason, at: stamp(d) })
        audit(d, u, "status_change", "expenses", e.docNo, "→ cancelled")
      })
    },
    /** PIC: per fase (kedatangan/kepulangan). Muthowif: tanpa fase — satu laporan per kloter (v1.6). */
    submitReport(personId: string, kloterId: string, phase?: ReportPhase) {
      return run(phase ? `Laporan ${PHASE_LABEL[phase].toLowerCase()} diajukan` : "Laporan pengeluaran diajukan", (d, u) => {
        const muth = isMuthowif(d, personId)
        if (!muth && !phase) throw new BusinessError("F-42", "Pilih pelaporan kedatangan atau kepulangan")
        const ph = muth ? undefined : phase
        const what = ph ? `pelaporan ${PHASE_LABEL[ph].toLowerCase()}` : "laporan pengeluaran"
        const drafts = d.expenses.filter((e) => e.personId === personId && e.kloterId === kloterId && (muth || (e.reportPhase ?? "arrival") === ph) && (e.status === "draft" || e.status === "revision"))
        if (!drafts.length) throw new BusinessError("F-42", `Tidak ada pengeluaran draft/revisi untuk ${what}`)
        const newOnes = drafts.filter((e) => e.status === "draft")
        let reportId: string | undefined
        if (newOnes.length) {
          reportId = uid("rpt")
          d.expenseReports.unshift({ id: reportId, docNo: nextDoc(d, "RPT", d.today), kloterId, personId, phase: ph, submittedAt: stamp(d) })
        }
        for (const e of drafts) {
          const wasRevision = e.status === "revision"
          e.status = "submitted"
          if (!wasRevision) e.reportId = reportId
          e.reviewedBy = undefined
          d.expenseEvents.push({ id: uid("ev"), expenseId: e.id, action: wasRevision ? "resubmit" : "submit", actor: u.name, at: stamp(d) })
        }
        const k = kloterOf(d, kloterId)!
        if (muth) {
          notifyPics(d, kloterId, { template: "report_submitted", title: "Laporan muthowif menunggu review", body: `Laporan pengeluaran ${personName(d, personId)} untuk ${k.code} menunggu review.`, href: "/lapangan/review" })
        } else notify(d, { recipientRole: "finance", template: "report_submitted", title: "Laporan PIC diajukan", body: `${personName(d, personId)} mengajukan ${what} ${k.code} (${drafts.length} baris).`, href: "/kantor/approval" })
        audit(d, u, "status_change", "expense_reports", k.code, `${what[0].toUpperCase()}${what.slice(1)}: ${drafts.length} baris diajukan`)
        if (k.status === "settled") {
          k.status = "returned"
          k.statusChangedAt = stamp(d)
          d.kloterHistory.push({ id: uid("kh"), kloterId: k.id, from: "settled", to: "returned", at: stamp(d), by: "Sistem", reason: "Laporan susulan" })
        }
        return reportId
      })
    },
    /** v1.6: koreksi pengeluaran yang sudah diajukan / disetujui (salah input, anomali).
     *  Pembuat (PIC/muthowif) → baris kembali "Diajukan" dan perlu persetujuan ulang.
     *  Finance → langsung berlaku (status tetap), tercatat di riwayat & audit.
     *  Terkunci H+3 setelah kloter dinyatakan pulang. */
    editExpense(id: string, input: ExpenseInput, reason: string) {
      return run("Koreksi pengeluaran disimpan", (d, u) => {
        const e = d.expenses.find((x) => x.id === id)
        if (!e) throw new Error("Pengeluaran tidak ditemukan")
        const k = kloterOf(d, e.kloterId)!
        const isOwner = Boolean(u.personId) && u.personId === e.personId
        const isFinance = hasRole(u, "finance")
        if (!isOwner && !isFinance) throw new BusinessError("F-04", "Hanya pembuat laporan atau Finance yang bisa mengoreksi pengeluaran ini")
        if (!POST_SUBMIT_EDITABLE.includes(e.status)) throw new BusinessError("INVALID_TRANSITION", "Hanya pengeluaran yang sudah diajukan / disetujui yang dikoreksi lewat fitur ini")
        const w = expenseEditWindow(d, k.id)
        if (w.locked) throw new BusinessError("BR-52a", `Masa koreksi ${k.code} sudah berakhir${w.lockDate ? ` (terkunci setelah ${fmtDate(w.lockDate)}, H+3 kepulangan)` : ""}`)
        if (reason.trim().length < 5) throw new BusinessError("BR-52a", "Alasan koreksi minimal 5 karakter")
        const muth = isMuthowif(d, e.personId)
        if (muth && sweepOf(d, e.personId, k.id)) throw new BusinessError("BR-42", "Dana operasional kloter ini sudah ditutup")
        const reportPhase = validateExpenseInput(d, k, e.personId, input, e.categoryId)
        if (e.status === "approved") {
          requirePeriodOpen(d, e.expenseDate, `Pengeluaran ${e.docNo}`)
          requirePeriodOpen(d, input.expenseDate, `Pengeluaran ${e.docNo}`)
          requireRate(d, "SAR", input.expenseDate)
        }
        const next = { ...input, reportPhase, picPosition: input.picPosition || undefined, muthowifPersonId: input.muthowifPersonId || undefined, vendorId: input.vendorId || undefined, amountSar: m2(input.amountSar), noReceiptReason: input.hasReceipt ? undefined : input.noReceiptReason?.trim() }
        const changes = describeChanges(d, e, next)
        if (!changes.length) throw new BusinessError("BR-52a", "Tidak ada perubahan")
        const before = e.status
        Object.assign(e, next, { photoCount: input.hasReceipt ? Math.max(1, input.photoCount) : 0 })
        e.editCount = (e.editCount ?? 0) + 1
        e.lastEditedBy = u.name
        e.lastEditedAt = stamp(d)
        e.lastEditReason = reason.trim()
        const note = `${changes.join("; ")} — ${reason.trim()}`
        if (isOwner && !isFinance) {
          // koreksi oleh pembuat → wajib disetujui ulang (pemisahan tugas)
          e.status = "submitted"
          e.reviewedBy = e.reviewedAt = e.decidedBy = e.decidedAt = e.decisionNote = undefined
          if (muth) notifyPics(d, k.id, { template: "expense_edited", title: "Koreksi laporan muthowif", body: `${personName(d, e.personId)} mengoreksi ${e.docNo} (${k.code}). Mohon review ulang.`, href: "/lapangan/review" })
          else notify(d, { recipientRole: "finance", template: "expense_edited", title: "Koreksi laporan PIC", body: `${personName(d, e.personId)} mengoreksi ${e.docNo} (${k.code})${before === "approved" ? " yang sudah disetujui" : ""}. Perlu persetujuan ulang.`, href: e.reportId ? `/kantor/approval/${e.reportId}` : "/kantor/approval" })
          if (k.status === "settled") addHistory(d, k, "returned", "Sistem", "Koreksi laporan setelah settled")
        } else {
          notify(d, { recipientPersonId: e.personId, template: "expense_edited", title: "Pengeluaran dikoreksi Finance", body: `${e.docNo} (${k.code}) dikoreksi: ${note}`, href: `/lapangan/pengeluaran/${e.id}` })
        }
        d.expenseEvents.push({ id: uid("ev"), expenseId: e.id, action: "edit", actor: u.name, note, at: stamp(d) })
        audit(d, u, "update", "expenses", e.docNo, `Koreksi (${before} → ${e.status}): ${note}`)
        if (e.status === "approved") autoSettle(d)
        return e.id
      })
    },
    picReview(ids: string[], action: "continue" | "return", note?: string) {
      return run(action === "continue" ? "Diteruskan ke Finance" : "Dikembalikan ke muthowif", (d, u) => {
        if (action === "return" && !(note && note.trim().length >= 3)) throw new BusinessError("BR-50", "Alasan pengembalian wajib diisi")
        for (const id of ids) {
          const e = d.expenses.find((x) => x.id === id)!
          if (e.status !== "submitted") continue
          if (!u.personId || !d.picAssignments.some((a) => a.kloterId === e.kloterId && a.personId === u.personId)) throw new BusinessError("BR-49", "Hanya PIC yang ditugaskan di kloter ini yang bisa mereview")
          e.status = action === "continue" ? "reviewed" : "revision"
          e.reviewedBy = u.name
          e.reviewedAt = stamp(d)
          if (action === "return") {
            e.decisionNote = note
            e.returnedBy = "pic"
          }
          d.expenseEvents.push({ id: uid("ev"), expenseId: e.id, action: action === "continue" ? "review" : "revision", actor: u.name, note, at: stamp(d) })
        }
        if (action === "return") {
          const e = d.expenses.find((x) => x.id === ids[0])
          if (e) notify(d, { recipientPersonId: e.personId, template: "expense_revision", title: "Pengeluaran perlu diperbaiki", body: `${ids.length} pengeluaran di ${kloterOf(d, e.kloterId)?.code} perlu diperbaiki.`, href: "/lapangan/pengeluaran" })
        }
        audit(d, u, "status_change", "expenses", `${ids.length} baris`, action === "continue" ? "submitted → reviewed" : "→ revision")
      })
    },
    financeDecide(ids: string[], decision: "approve" | "revision" | "disallow", note?: string) {
      const label = { approve: "Pengeluaran disetujui, jurnal dibuat", revision: "Dikembalikan untuk revisi", disallow: "Ditandai tidak diakui" }[decision]
      return run(label, (d, u) => {
        if (decision !== "approve" && !(note && note.trim().length >= 3)) throw new BusinessError("BR-50", "Alasan wajib diisi")
        for (const id of ids) {
          const e = d.expenses.find((x) => x.id === id)!
          const okFrom = e.status === "reviewed" || (e.status === "submitted" && !isMuthowif(d, e.personId)) || (decision === "disallow" && e.status === "revision")
          if (!okFrom) throw new BusinessError("INVALID_TRANSITION", `${e.docNo} belum bisa diproses Finance`)
          if (e.createdByUserId === u.id) throw new BusinessError("4.3-2", `Anda tidak boleh menyetujui pengeluaran yang Anda input sendiri (${e.docNo})`)
          if (decision === "approve") {
            requirePeriodOpen(d, e.expenseDate, `Pengeluaran ${e.docNo}`)
            requireRate(d, "SAR", e.expenseDate)
            e.status = "approved"
          } else if (decision === "revision") {
            e.status = "revision"
            e.returnedBy = "finance"
          } else e.status = "disallowed"
          e.decidedBy = u.name
          e.decidedAt = stamp(d)
          e.decisionNote = note
          d.expenseEvents.push({ id: uid("ev"), expenseId: e.id, action: decision === "approve" ? "approve" : decision === "revision" ? "revision" : "disallow", actor: u.name, note, at: stamp(d) })
          audit(d, u, "status_change", "expenses", e.docNo, `→ ${e.status}${note ? ": " + note : ""}`)
        }
        const first = d.expenses.find((x) => x.id === ids[0])
        if (first && decision === "revision") notify(d, { recipientPersonId: first.personId, template: "expense_revision", title: "Pengeluaran perlu diperbaiki", body: `${ids.length} pengeluaran di ${kloterOf(d, first.kloterId)?.code} perlu diperbaiki.`, href: "/lapangan/pengeluaran" })
        autoSettle(d)
      })
    },

    // ===== Honor (Alur E) =====
    requestHonor(input: { assignmentId: string; amountSar: string; method: HonorPayment["method"]; payerWalletId: string | null; note?: string }) {
      return run(input.method === "cash" ? "Permintaan honor dibuat, menunggu persetujuan Finance" : "Honor dicatat, menunggu persetujuan", (d, u) => {
        const ent = entitlements(d).find((e) => e.assignmentId === input.assignmentId)
        if (!ent && d.picAssignments.some((a) => a.id === input.assignmentId)) throw new BusinessError("v1.8", "Honor PIC sudah dihapus — fee PIC dilaporkan sebagai pengeluaran kategori “Fee PIC”")
        if (ent?.type === "muthowif") throw new BusinessError("BR-52", "Honor muthowif berasal dari sisa dana operasional (dompet honor), tidak dibayar terpisah")
        if (!ent || !ent.active) throw new BusinessError("BR-56", "Hak honor belum aktif (kloter belum dikonfirmasi)")
        const amt = D(input.amountSar)
        if (!amt.greaterThan(0)) throw new BusinessError("BR-58", "Jumlah harus lebih dari 0")
        if (amt.greaterThan(ent.remaining)) throw new BusinessError("BR-58", `Melebihi sisa hak honor (${formatMoney(ent.remaining, "SAR")})`)
        if (input.payerWalletId) {
          const bal = walletBalance(d, input.payerWalletId)
          if (input.method === "deduction" && amt.greaterThan(bal.balance)) throw new BusinessError("BR-57a", "Potongan tidak boleh melebihi saldo dompet orang tersebut")
        }
        if (input.method === "offset") {
          let over = new Decimal(0)
          for (const e of journalsOf(d)) for (const l of e.lines) if (l.accountCode === "1-1420" && l.partyId === ent.personId) over = over.plus(D(l.amountOrig))
          if (amt.greaterThan(over)) throw new BusinessError("BR-59", `Saldo kelebihan bayar honor ${personName(d, ent.personId)} hanya ${formatMoney(over, "SAR")}`)
        }
        requireRate(d, "SAR", d.today)
        const h: HonorPayment = { id: uid("hnr"), docNo: nextDoc(d, "HNR", d.today), assignmentId: ent.assignmentId, assignmentType: ent.type, kloterId: ent.kloterId, method: input.method, payerWalletId: input.payerWalletId, payeePersonId: ent.personId, amountSar: m2(amt), paymentDate: d.today, status: "requested", payeeAckStatus: undefined, createdBy: u.name, decisionNote: input.note }
        d.honorPayments.unshift(h)
        if (h.payeeAckStatus === "pending") notify(d, { recipientPersonId: ent.personId, template: "honor_ack_request", title: "Konfirmasi honor", body: `${u.name} mencatat bayar honor ${formatMoney(amt, "SAR")} untuk ${kloterOf(d, ent.kloterId)?.code}. Mohon konfirmasi.`, href: "/lapangan/beranda" })
        audit(d, u, "create", "honor_payments", h.docNo, `${input.method} ${formatMoney(amt, "SAR")}`)
        return h.id
      })
    },
    ackHonor(id: string, received: boolean, note?: string) {
      return run(received ? "Terima kasih, penerimaan honor dikonfirmasi" : "Laporan belum terima dikirim ke Finance", (d, u) => {
        const h = d.honorPayments.find((x) => x.id === id)!
        if (h.payeePersonId !== u.personId) throw new BusinessError("BR-57", "Hanya penerima honor yang bisa mengonfirmasi")
        if (!received && !(note && note.trim().length >= 3)) throw new BusinessError("BR-57", "Alasan wajib diisi")
        h.payeeAckStatus = received ? "received" : "not_received"
        h.payeeAckNote = note
        h.payeeAckAt = stamp(d)
        audit(d, u, "update", "honor_payments", h.docNo, received ? "muthowif: sudah terima" : `muthowif: belum terima — ${note}`)
      })
    },
    decideHonor(id: string, approve: boolean, note?: string) {
      return run(approve ? "Honor disetujui, jurnal HPP dibuat" : "Honor ditolak, saldo dompet dikembalikan", (d, u) => {
        const h = d.honorPayments.find((x) => x.id === id)!
        if (h.status !== "requested") throw new BusinessError("INVALID_TRANSITION", "Honor sudah diproses")
        if (h.createdBy === u.name) throw new BusinessError("4.3-2", "Tidak boleh menyetujui honor yang Anda buat sendiri")
        if (!approve && !(note && note.trim().length >= 3)) throw new BusinessError("6.4", "Alasan penolakan wajib diisi")
        if (approve) {
          if (h.payeeAckStatus && h.payeeAckStatus !== "received") throw new BusinessError("BR-57", "Muthowif belum mengonfirmasi sudah menerima honor")
          requirePeriodOpen(d, h.paymentDate)
        }
        h.status = approve ? "approved" : "rejected"
        h.decidedBy = u.name
        h.decidedAt = stamp(d)
        h.decisionNote = note ?? h.decisionNote
        if (approve) notify(d, { recipientPersonId: h.payeePersonId, template: "honor_approved", title: "Honor disetujui", body: `Honor ${kloterOf(d, h.kloterId)?.code} ${formatMoney(h.amountSar, "SAR")} sudah disetujui.`, href: "/lapangan/honor" })
        audit(d, u, "status_change", "honor_payments", h.docNo, `requested → ${h.status}`)
        autoSettle(d)
      })
    },

    // ===== Kloter =====
    saveKloter(input: { id?: string; label?: string; travelId: string; arrivalDate: string; arrivalTime?: string; returnDate: string; returnTime?: string; arrivalAirport?: string; arrivalFlightNo?: string; arrivalAirline?: string; returnAirport?: string; returnFlightNo?: string; returnAirline?: string; sarPerUsd?: string; pax: number; notes?: string; items: (Omit<KloterItem, "id" | "kloterId" | "lineNo" | "unitPriceUsd" | "unitPrice" | "fxRate"> & { unitPrice: string })[] }) {
      return run(input.id ? "Kloter diperbarui" : "Kloter dibuat (draft)", (d, u) => {
        if (input.returnDate < input.arrivalDate) throw new BusinessError("F-20", "Tanggal pulang harus ≥ tanggal tiba")
        if (!(input.pax > 0)) throw new BusinessError("F-20", "Pax harus lebih dari 0")
        for (const t of [input.arrivalTime, input.returnTime]) if (t && !isTime(t)) throw new BusinessError("F-20", "Format jam harus JJ:MM (mis. 14:30)")
        if (input.arrivalTime && input.returnTime && input.returnDate === input.arrivalDate && input.returnTime <= input.arrivalTime) throw new BusinessError("F-20", "Jam takeoff pulang harus setelah jam landing")
        const sarRate = input.sarPerUsd ?? d.settings.sarPerUsd ?? DEFAULT_SAR_PER_USD
        if (input.items.some((i) => i.currency === "SAR") && !D(sarRate).greaterThan(0)) throw new BusinessError("F-20", "Kurs SAR → USD harus lebih dari 0")
        const txt = (v?: string, upper = false) => (v?.trim() ? (upper ? v.trim().toUpperCase() : v.trim()) : undefined)
        const times = {
          arrivalTime: input.arrivalTime || undefined,
          returnTime: input.returnTime || undefined,
          arrivalAirport: txt(input.arrivalAirport),
          arrivalFlightNo: txt(input.arrivalFlightNo, true),
          arrivalAirline: txt(input.arrivalAirline),
          returnAirport: txt(input.returnAirport),
          returnFlightNo: txt(input.returnFlightNo, true),
          returnAirline: txt(input.returnAirline),
          sarPerUsd: m2(sarRate),
        }
        let k: Kloter
        if (input.id) {
          k = d.kloters.find((x) => x.id === input.id)!
          if (REACHED(k.status)) throw new BusinessError("BR-26", "Tanggal & item kloter tidak bisa diubah setelah returned")
          Object.assign(k, { label: input.label, travelId: input.travelId, arrivalDate: input.arrivalDate, returnDate: input.returnDate, pax: input.pax, notes: input.notes, ...times })
          audit(d, u, "update", "kloters", k.code)
        } else {
          k = { id: uid("k"), code: nextDoc(d, "KLT", d.today), label: input.label, travelId: input.travelId, arrivalDate: input.arrivalDate, returnDate: input.returnDate, pax: input.pax, status: "draft", statusChangedAt: stamp(d), notes: input.notes, ...times }
          d.kloters.unshift(k)
          d.kloterHistory.push({ id: uid("kh"), kloterId: k.id, from: null, to: "draft", at: stamp(d), by: u.name })
          audit(d, u, "create", "kloters", k.code)
        }
        d.kloterItems = d.kloterItems.filter((i) => i.kloterId !== k.id)
        input.items.forEach((it, i) => {
          const currency = it.currency ?? "USD"
          const fxRate = currency === "SAR" ? m2(sarRate) : "1.00"
          const unitPrice = m2(it.unitPrice)
          d.kloterItems.push({ ...it, id: uid("ki"), kloterId: k.id, lineNo: i + 1, qty: m2(it.qty), currency, unitPrice, fxRate, unitPriceUsd: D(unitPrice).div(D(fxRate)).toDecimalPlaces(6).toFixed(6) })
        })
        return k.id
      })
    },
    /** v1.7: Finance memilih akun PIC saja (boleh beberapa sekaligus) — posisi mengikuti akun (Person.picPosition). */
    addPicAssignment(input: { kloterId: string; personIds: string[]; startDate: string; endDate: string }) {
      return run(input.personIds.length > 1 ? `${input.personIds.length} PIC ditambahkan` : "Penugasan PIC ditambahkan", (d, u) => {
        const k = kloterOf(d, input.kloterId)!
        if (k.status === "closed" || k.status === "cancelled") throw new BusinessError("BR-25", "Kloter terkunci")
        if (!input.personIds.length) throw new BusinessError("F-21", "Pilih minimal satu akun PIC")
        if (input.startDate < k.arrivalDate || input.endDate > k.returnDate || input.endDate < input.startDate) throw new BusinessError("F-21", "Rentang penugasan harus di dalam tanggal kloter")
        const ids: string[] = []
        for (const personId of input.personIds) {
          const p = d.persons.find((x) => x.id === personId)
          if (!p || p.personType !== "pic" || !p.isActive) throw new BusinessError("F-21", "Akun PIC tidak ditemukan / nonaktif")
          const position = p.picPosition
          if (!position) throw new BusinessError("F-21", `${p.fullName} belum punya posisi akun — atur di Master › Orang`)
          const city = cityOfPosition(d, position)
          if (!city) throw new BusinessError("F-21", "Kota untuk posisi ini belum ada di master kota")
          if (d.picAssignments.some((a) => a.kloterId === k.id && a.personId === personId && rangesOverlap(a.startDate, a.endDate, input.startDate, input.endDate))) throw new BusinessError("F-22", `${personName(d, personId)} sudah ditugaskan di ${k.code}`)
          if (d.picAssignments.some((a) => a.kloterId === k.id && a.position === position && rangesOverlap(a.startDate, a.endDate, input.startDate, input.endDate))) throw new BusinessError("BR-22", `Posisi ${positionFullLabel(d, position)} sudah punya PIC di tanggal yang bertumpuk`)
          const id = uid("pa")
          d.picAssignments.push({ id, kloterId: k.id, position, cityId: city.id, personId, startDate: input.startDate, endDate: input.endDate })
          audit(d, u, "create", "kloter_pic_assignments", k.code, `${personName(d, personId)} – ${positionFullLabel(d, position)}`)
          ids.push(id)
        }
        return ids[0]
      })
    },
    addMuthowifAssignment(input: MuthowifInput) {
      return run("Penugasan muthowif ditambahkan", (d, u) => {
        const k = kloterOf(d, input.kloterId)!
        if (k.status === "closed" || k.status === "cancelled") throw new BusinessError("BR-25", "Kloter terkunci")
        validateMuthowifInput(input)
        if (d.muthowifAssignments.some((a) => a.personId === input.personId && a.kloterId === k.id)) throw new BusinessError("F-22", `${personName(d, input.personId)} sudah ditugaskan di ${k.code}`)
        const clash = d.muthowifAssignments.find((a) => a.personId === input.personId && a.kloterId !== k.id && rangesOverlap(a.startDate, a.endDate, input.startDate, input.endDate))
        if (clash) toast.warning(`Peringatan: ${personName(d, input.personId)} juga bertugas di ${kloterOf(d, clash.kloterId)?.code} pada tanggal bertumpuk (F-22)`)
        const id = uid("ma")
        d.muthowifAssignments.push({ id, kloterId: k.id, personId: input.personId, startDate: input.startDate, arrival: cleanFlight(input.arrival), endDate: input.endDate, departure: cleanFlight(input.departure) })
        audit(d, u, "create", "kloter_muthowif_assignments", k.code, `${personName(d, input.personId)} · landing ${input.startDate} ${input.arrival.time} ${input.arrival.flightNo}`)
        return id
      })
    },
    updateMuthowifAssignment(assignmentId: string, input: Omit<MuthowifInput, "kloterId" | "personId">, reason?: string) {
      return run("Data penerbangan muthowif diperbarui", (d, u) => {
        const a = d.muthowifAssignments.find((x) => x.id === assignmentId)
        if (!a) throw new Error("Penugasan tidak ditemukan")
        const k = kloterOf(d, a.kloterId)!
        if (k.status === "closed" || k.status === "cancelled") throw new BusinessError("BR-25", "Kloter terkunci")
        if (REACHED(k.status) && !(reason && reason.trim().length >= 3)) throw new BusinessError("BR-26", "Setelah returned, perubahan penugasan wajib dengan alasan")
        validateMuthowifInput(input)
        Object.assign(a, { startDate: input.startDate, arrival: cleanFlight(input.arrival), endDate: input.endDate, departure: cleanFlight(input.departure) })
        audit(d, u, "update", "kloter_muthowif_assignments", k.code, `${personName(d, a.personId)}: ${input.startDate} ${input.arrival.time} ${input.arrival.flightNo} → ${input.endDate} ${input.departure.time} ${input.departure.flightNo}${reason ? ": " + reason : ""}`)
      })
    },
    adjustMuthowifHonor(personId: string, kloterId: string, amountSar: string, reason: string) {
      return run("Koreksi dompet honor disimpan", (d, u) => {
        if (!hasRole(u, "finance")) throw new BusinessError("4.3-2", "Hanya Finance yang bisa mengoreksi dompet honor")
        const k = kloterOf(d, kloterId)
        if (!k) throw new BusinessError("BR-43", "Kloter wajib dipilih")
        if (!sweepOf(d, personId, kloterId)) throw new BusinessError("BR-43", "Dana operasional kloter ini belum ditutup; koreksi baru bisa setelah sisa masuk dompet honor")
        const amt = D(amountSar)
        if (amt.isZero()) throw new BusinessError("BR-43", "Jumlah koreksi tidak boleh 0")
        if (reason.trim().length < 5) throw new BusinessError("BR-43", "Alasan koreksi minimal 5 karakter")
        requirePeriodOpen(d, d.today, "Koreksi honor")
        requireRate(d, "SAR", d.today)
        const docNo = nextDoc(d, "HAJ", d.today)
        d.muthowifHonorAdjustments.unshift({ id: uid("haj"), docNo, kloterId, personId, amountSar: m2(amt), reason: reason.trim(), adjDate: d.today, createdBy: u.name, createdAt: stamp(d) })
        notify(d, { recipientPersonId: personId, template: "honor_adjusted", title: "Dompet honor dikoreksi", body: `Finance ${amt.isNegative() ? "mengurangi" : "menambah"} honor ${k.code} sebesar ${formatMoney(amt.abs(), "SAR")}: ${reason.trim()}`, href: "/lapangan/honor" })
        audit(d, u, "create", "muthowif_honor_adjustments", docNo, `${personName(d, personId)} ${k.code} ${amt.isNegative() ? "−" : "+"}${formatMoney(amt.abs(), "SAR")}: ${reason.trim()}`)
      })
    },
    updateAssignmentDates(assignmentId: string, startDate: string, endDate: string, reason?: string) {
      return run("Tanggal penugasan diperbarui, hak honor dihitung ulang", (d, u) => {
        const a = d.picAssignments.find((x) => x.id === assignmentId) ?? d.muthowifAssignments.find((x) => x.id === assignmentId)
        if (!a) throw new Error("Penugasan tidak ditemukan")
        const k = kloterOf(d, a.kloterId)!
        if (k.status === "closed" || k.status === "cancelled") throw new BusinessError("BR-25", "Kloter terkunci")
        if (REACHED(k.status) && !(reason && reason.trim().length >= 3)) throw new BusinessError("BR-26", "Setelah returned, perubahan tanggal penugasan wajib dengan alasan")
        if (startDate < k.arrivalDate || endDate > k.returnDate || endDate < startDate) throw new BusinessError("F-21", "Rentang penugasan harus di dalam tanggal kloter")
        a.startDate = startDate
        a.endDate = endDate
        audit(d, u, "update", "assignments", k.code, `Tanggal ${startDate} – ${endDate}${reason ? ": " + reason : ""}`)
      })
    },
    removeAssignment(assignmentId: string) {
      return run("Penugasan dihapus", (d, u) => {
        if (d.honorPayments.some((h) => h.assignmentId === assignmentId && h.status !== "rejected")) throw new BusinessError("BR-05", "Penugasan sudah punya pembayaran honor, tidak bisa dihapus")
        const a = d.picAssignments.find((x) => x.id === assignmentId) ?? d.muthowifAssignments.find((x) => x.id === assignmentId)
        const k = kloterOf(d, a?.kloterId)
        if (k && k.status !== "draft" && k.status !== "confirmed") throw new BusinessError("BR-26", "Penugasan hanya bisa dihapus sebelum kloter berangkat")
        const w = walletOfPerson(d, a?.personId)
        if (a && w && isMuthowif(d, a.personId) && d.transfers.some((t) => t.kloterId === a.kloterId && t.status !== "rejected" && t.status !== "cancelled" && (t.toWalletId === w.id || t.fromWalletId === w.id))) throw new BusinessError("BR-05", "Muthowif sudah menerima dana operasional kloter ini, penugasan tidak bisa dihapus")
        d.picAssignments = d.picAssignments.filter((x) => x.id !== assignmentId)
        d.muthowifAssignments = d.muthowifAssignments.filter((x) => x.id !== assignmentId)
        audit(d, u, "update", "assignments", k?.code ?? "", "Penugasan dihapus")
      })
    },
    overrideHonor(assignmentId: string, amountSar: string | null, reason: string) {
      return run("Override honor disimpan", (d, u) => {
        if (reason.trim().length < 3) throw new BusinessError("BR-53", "Alasan override wajib diisi")
        const a = d.picAssignments.find((x) => x.id === assignmentId)!
        a.honorOverrideSar = amountSar ? m2(amountSar) : undefined
        a.honorOverrideReason = amountSar ? reason : undefined
        audit(d, u, "update", "kloter_pic_assignments", kloterOf(d, a.kloterId)?.code ?? "", `Override honor ${amountSar ?? "dihapus"}: ${reason}`)
      })
    },
    setManualEntitlement(assignmentId: string, amountSar: string, reason: string) {
      return run("Hak honor manual disimpan", (d, u) => {
        if (reason.trim().length < 3) throw new BusinessError("BR-60", "Alasan wajib diisi")
        d.honorManual = d.honorManual.filter((m) => m.assignmentId !== assignmentId)
        d.honorManual.push({ assignmentId, amountSar: m2(amountSar), reason })
        audit(d, u, "update", "honor_entitlements", assignmentId, `Manual ${amountSar}: ${reason}`)
      })
    },
    transitionKloter(id: string, to: KloterStatus, reason?: string) {
      return run(`Status kloter → ${to}`, (d, u) => transition(d, id, to, u.name, u, reason))
    },
    runDailyJob() {
      return run("Job harian kloter-auto-status dijalankan", (d, u) => {
        let n = 0
        for (const k of d.kloters) {
          if (k.status === "confirmed" && d.today >= k.arrivalDate) {
            transition(d, k.id, "departed", "Sistem")
            n++
          }
          if (k.status === "departed" && d.today >= k.returnDate) {
            transition(d, k.id, "returned", "Sistem")
            n++
          }
        }
        n += autoSettle(d)
        audit(d, u, "status_change", "kloters", "job kloter-auto-status", `${n} transisi`)
      })
    },

    // ===== Kas & bank =====
    createExchange(input: { exchangeDate: string; fromAmountUsd: string; toCurrency: "SAR" | "IDR"; toAmount: string; bankFeeUsd: string; note?: string }) {
      return run("Tukar valuta tercatat, jurnal dibuat", (d, u) => {
        requirePeriodOpen(d, input.exchangeDate)
        requireRate(d, input.toCurrency, input.exchangeDate)
        if (!D(input.fromAmountUsd).greaterThan(0) || !D(input.toAmount).greaterThan(0)) throw new BusinessError("BR-03", "Jumlah harus lebih dari 0")
        const bank = officeAccount(d, "1-1100", "USD")
        if (D(input.fromAmountUsd).plus(D(input.bankFeeUsd || 0)).greaterThan(bank)) throw new BusinessError("BR-38", "Saldo Bank USD tidak cukup")
        const x = { id: uid("fx"), docNo: nextDoc(d, "FX", input.exchangeDate), ...input, fromAmountUsd: m2(input.fromAmountUsd), toAmount: m2(input.toAmount), bankFeeUsd: m2(input.bankFeeUsd || "0"), createdBy: u.name }
        d.currencyExchanges.unshift(x)
        audit(d, u, "create", "currency_exchanges", x.docNo)
        return x.id
      })
    },
    createVendorPayment(input: Omit<DB["vendorPayments"][0], "id" | "docNo" | "createdBy">) {
      return run("Pembayaran vendor tercatat, jurnal dibuat", (d, u) => {
        requirePeriodOpen(d, input.paymentDate)
        requireRate(d, input.currency, input.paymentDate)
        if (!D(input.amountOrig).greaterThan(0)) throw new BusinessError("BR-03", "Jumlah harus lebih dari 0")
        const acc = { BANK_USD: "1-1100", CASH_SAR: "1-1300", CASH_IDR: "1-1200" }[input.paidFrom]
        const cur = { BANK_USD: "USD", CASH_SAR: "SAR", CASH_IDR: "IDR" }[input.paidFrom] as Currency
        if (cur !== input.currency) throw new BusinessError("F-47", `Mata uang harus ${cur} untuk akun ini`)
        if (D(input.amountOrig).greaterThan(officeAccount(d, acc, cur))) throw new BusinessError("BR-38", "Saldo akun asal tidak cukup")
        if (input.paymentKind === "kloter_cost") {
          const k = kloterOf(d, input.kloterId)
          if (!k || !input.categoryId) throw new BusinessError("F-47", "Kloter & kategori wajib untuk biaya kloter")
          if (k.status === "closed") throw new BusinessError("BR-25", "Kloter terkunci")
        }
        const v = { id: uid("vp"), docNo: nextDoc(d, "VPY", input.paymentDate), ...input, amountOrig: m2(input.amountOrig), createdBy: u.name }
        d.vendorPayments.unshift(v)
        audit(d, u, "create", "vendor_payments", v.docNo)
        return v.id
      })
    },
    createAllocation(input: Omit<DB["vendorAllocations"][0], "id" | "docNo" | "createdBy">) {
      return run("Uang muka vendor dialokasikan ke kloter", (d, u) => {
        requirePeriodOpen(d, input.allocationDate)
        const remaining = vendorAdvanceRemaining(d, input.vendorId, input.currency)
        if (D(input.amountOrig).greaterThan(remaining)) throw new BusinessError("F-47a", `Melebihi sisa uang muka vendor (${formatMoney(remaining, input.currency)})`)
        const a = { id: uid("vaa"), docNo: nextDoc(d, "VAA", input.allocationDate), ...input, amountOrig: m2(input.amountOrig), createdBy: u.name }
        d.vendorAllocations.unshift(a)
        audit(d, u, "create", "vendor_advance_allocations", a.docNo)
        return a.id
      })
    },
    createOfficeExpense(input: Omit<DB["officeExpenses"][0], "id" | "docNo" | "createdBy">) {
      return run("Biaya kantor tercatat", (d, u) => {
        requirePeriodOpen(d, input.expenseDate)
        requireRate(d, input.currency, input.expenseDate)
        const acc = input.paidFrom === "BANK_USD" ? "1-1100" : "1-1200"
        if (D(input.amountOrig).greaterThan(officeAccount(d, acc, input.currency))) throw new BusinessError("BR-38", "Saldo akun asal tidak cukup")
        const o = { id: uid("opx"), docNo: nextDoc(d, "OPX", input.expenseDate), ...input, amountOrig: m2(input.amountOrig), createdBy: u.name }
        d.officeExpenses.unshift(o)
        audit(d, u, "create", "office_expenses", o.docNo)
        return o.id
      })
    },
    createReceipt(input: Omit<DB["travelReceipts"][0], "id" | "docNo" | "createdBy">) {
      return run("Penerimaan travel tercatat", (d, u) => {
        requirePeriodOpen(d, input.receiptDate)
        // v1.8: travel boleh bayar USD / SAR / IDR; Finance mengisi kurs (1 USD = x), masuk ke rekening USD senilai amountOrig ÷ kurs
        const currency = input.currency ?? "USD"
        if (currency !== "USD") {
          if (!D(input.fxRate).greaterThan(0)) throw new BusinessError("BR-03", `Kurs 1 USD = ? ${currency} wajib diisi`)
          if (!D(input.amountOrig).greaterThan(0)) throw new BusinessError("BR-03", "Jumlah harus lebih dari 0")
          input = { ...input, currency, amountOrig: m2(input.amountOrig!), fxRate: input.fxRate, amountUsd: m2(toUsd(input.amountOrig!, input.fxRate!)) }
        } else input = { ...input, currency: "USD", amountOrig: m2(input.amountUsd), fxRate: "1" }
        /** bagian dari penerimaan (pecahan piutang / deposit) dalam mata uang asli */
        const origPart = (usd: Decimal) => (currency === "USD" ? m2(D(usd)) : m2(D(usd).times(D(input.fxRate))))
        if (!D(input.amountUsd).greaterThan(0)) throw new BusinessError("BR-03", "Jumlah harus lebih dari 0")
        if (input.receiptType === "kloter_payment" && !input.kloterId) throw new BusinessError("F-57", "Pilih kloter untuk pembayaran kloter")
        if (input.receiptType === "deposit") input = { ...input, kloterId: undefined }
        const k = kloterOf(d, input.kloterId)
        if (k && k.travelId !== input.travelId) throw new BusinessError("F-57", "Kloter bukan milik travel ini")
        if (k?.status === "cancelled") throw new BusinessError("F-57", "Kloter batal — catat sebagai deposit")
        // v1.7: bayar setelah kloter pulang melebihi sisa piutang → kelebihannya otomatis jadi deposit travel
        const ret = k ? returnedOn(k) : null
        if (k && ret && input.receiptDate >= ret) {
          const ar = Decimal.max(accountBalance(deriveJournals(d), "1-1500", { kloterId: k.id }).usd, 0)
          const excess = D(input.amountUsd).minus(ar)
          if (excess.greaterThan(0)) {
            const ids: string[] = []
            if (ar.greaterThan(0)) {
              const r1 = { id: uid("rcv"), docNo: nextDoc(d, "RCV", input.receiptDate), ...input, amountUsd: m2(ar), amountOrig: origPart(ar), createdBy: u.name }
              d.travelReceipts.unshift(r1)
              ids.push(r1.id)
            }
            const r2 = { id: uid("rcv"), docNo: nextDoc(d, "RCV", input.receiptDate), ...input, receiptType: "deposit" as const, kloterId: undefined, amountUsd: m2(excess), amountOrig: currency === "USD" ? m2(excess) : m2(D(input.amountOrig).minus(origPart(ar))), note: `Kelebihan bayar ${k.code}${input.note ? ` – ${input.note}` : ""}`, createdBy: u.name }
            d.travelReceipts.unshift(r2)
            ids.push(r2.id)
            audit(d, u, "create", "travel_receipts", r2.docNo, `${formatMoney(input.amountUsd, "USD")}: ${formatMoney(ar, "USD")} pelunasan piutang ${k.code}, ${formatMoney(excess, "USD")} ke deposit`)
            toast.info(`Kelebihan ${formatMoney(excess, "USD")} dicatat sebagai deposit ${travelOf(d, input.travelId)?.code ?? ""}`)
            return ids[0]
          }
        }
        const r = { id: uid("rcv"), docNo: nextDoc(d, "RCV", input.receiptDate), ...input, amountUsd: m2(input.amountUsd), createdBy: u.name }
        d.travelReceipts.unshift(r)
        audit(d, u, "create", "travel_receipts", r.docNo, formatMoney(r.amountUsd, "USD"))
        return r.id
      })
    },
    // ===== Invoice travel (v1.8) — dokumen penagihan, tidak membuat jurnal (PRD 9.6) =====
    createInvoice(kloterId: string, invoiceDate: string) {
      return run("Invoice dibuat", (d, u) => {
        const k = kloterOf(d, kloterId)
        if (!k) throw new BusinessError("F-70", "Kloter tidak ditemukan")
        if (k.status === "cancelled") throw new BusinessError("F-70", "Kloter batal tidak bisa ditagih")
        if (!/^\d{4}-\d{2}-\d{2}$/.test(invoiceDate)) throw new BusinessError("F-70", "Tanggal invoice wajib diisi")
        const travel = travelOf(d, k.travelId)
        if (!travel) throw new BusinessError("F-70", "Travel kloter tidak ditemukan")
        d.invoices ??= []
        const active = d.invoices.find((x) => x.kloterId === k.id && x.status === "issued")
        if (active) throw new BusinessError("BR-17", `Kloter ini sudah punya invoice ${active.docNo}. Batalkan dulu bila ingin membuat ulang.`)
        const content = buildInvoiceContent(d, k)
        if (!content.lines.length) throw new BusinessError("F-70", "Kloter belum punya item penjualan")
        if (!D(content.totalUsd).greaterThan(0)) throw new BusinessError("F-70", "Total invoice harus lebih dari 0 — cek harga item")
        const key = invoiceSeqKey(travel.code, invoiceDate)
        d.sequences[key] = (d.sequences[key] ?? 0) + 1
        const docNo = formatInvoiceNo(travel.code, invoiceDate, d.sequences[key])
        const inv: Invoice = {
          id: uid("inv"), docNo, kloterId: k.id, travelId: k.travelId, invoiceDate, kloterNo: kloterNoForTravel(d, k),
          arrivalDate: k.arrivalDate, arrivalTime: k.arrivalTime, returnDate: k.returnDate, returnTime: k.returnTime, pax: k.pax,
          ...content, status: "issued", createdBy: u.name, createdAt: stamp(d),
        }
        d.invoices.unshift(inv)
        audit(d, u, "create", "invoices", docNo, `${k.code} · ${formatMoney(inv.totalUsd, "USD")}`)
        return inv.id
      })
    },
    voidInvoice(id: string, reason: string) {
      return run("Invoice dibatalkan", (d, u) => {
        const inv = (d.invoices ?? []).find((x) => x.id === id)
        if (!inv) throw new Error("Invoice tidak ditemukan")
        if (inv.status === "void") throw new BusinessError("INVALID_TRANSITION", "Invoice sudah dibatalkan")
        if (reason.trim().length < 5) throw new BusinessError("6.5", "Alasan pembatalan minimal 5 karakter")
        inv.status = "void"
        inv.voidReason = reason.trim()
        inv.voidedBy = u.name
        inv.voidedAt = stamp(d)
        audit(d, u, "status_change", "invoices", inv.docNo, `issued → void: ${reason.trim()}`)
      })
    },
    createRefund(input: Omit<DB["refunds"][0], "id" | "docNo" | "createdBy">) {
      return run("Refund tercatat", (d, u) => {
        requirePeriodOpen(d, input.refundDate)
        const dep = depositOf(d, input.travelId)
        if (D(input.amountUsd).greaterThan(dep)) throw new BusinessError("F-59", `Refund melebihi saldo deposit (${formatMoney(dep, "USD")})`)
        const r = { id: uid("rfd"), docNo: nextDoc(d, "RFD", input.refundDate), ...input, amountUsd: m2(input.amountUsd), createdBy: u.name }
        d.refunds.unshift(r)
        audit(d, u, "create", "refunds", r.docNo)
        return r.id
      })
    },

    // ===== Akuntansi =====
    createManualJournal(input: { entryDate: string; memo: string; lines: { accountCode: string; currency: Currency; amountOrig: string; side: "debit" | "credit"; partyType?: JournalLine["partyType"]; partyId?: string; kloterId?: string }[] }) {
      return run("Jurnal manual diposting", (d, u) => {
        requirePeriodOpen(d, input.entryDate, "Jurnal")
        if (input.lines.length < 2) throw new BusinessError("BR-75", "Minimal 2 baris")
        const lines: JournalLine[] = input.lines.map((l) => {
          const acc = d.accounts.find((a) => a.code === l.accountCode)
          if (!acc || acc.isHeader || acc.isVirtual) throw new BusinessError("F-52", `Akun ${l.accountCode} tidak bisa dipakai di jurnal`)
          if (acc.partyType && acc.partyType !== "kloter" && !l.partyId) throw new BusinessError("F-52", `Akun ${acc.code} wajib diisi party (${acc.partyType})`)
          const rate = getRateToUsd(d, l.currency, input.entryDate)
          const usd = m2(D(l.amountOrig).times(D(rate)))
          const signed = l.side === "debit" ? D(l.amountOrig) : D(l.amountOrig).negated()
          return { accountCode: l.accountCode, currency: l.currency, amountOrig: m2(signed), fxRateToUsd: r8(rate), debitUsd: l.side === "debit" ? usd : "0.00", creditUsd: l.side === "credit" ? usd : "0.00", partyType: l.partyType, partyId: l.partyId, kloterId: l.kloterId }
        })
        const diff = lines.reduce((a, l) => a.plus(D(l.debitUsd)).minus(D(l.creditUsd)), new Decimal(0))
        if (!diff.isZero()) {
          if (diff.abs().lessThanOrEqualTo(0.05)) lines.push({ accountCode: "7-3100", currency: "USD", amountOrig: m2(diff.negated()), fxRateToUsd: "1.00000000", debitUsd: diff.isNegative() ? m2(diff.abs()) : "0.00", creditUsd: diff.isNegative() ? "0.00" : m2(diff) })
          else throw new BusinessError("BR-75", "Total debit dan kredit (USD) harus sama")
        }
        const j: JournalEntry = { id: uid("jv-man"), entryNo: "", entryDate: input.entryDate, sourceType: "manual", ruleCode: "MANUAL", memo: input.memo, status: "posted", lines, createdBy: u.name }
        d.manualJournals.push(j)
        audit(d, u, "create", "journal_entries", input.memo)
        return j.id
      })
    },
    reverseJournal(entry: JournalEntry, date: string) {
      return run("Jurnal dibalik (reversal)", (d, u) => {
        if (entry.status === "reversed") throw new BusinessError("BR-76", "Jurnal ini sudah dibalik")
        requirePeriodOpen(d, date, "Reversal")
        const lines = entry.lines.map((l) => ({ ...l, amountOrig: m2(D(l.amountOrig).negated()), debitUsd: l.creditUsd, creditUsd: l.debitUsd }))
        d.manualJournals.push({ id: uid("jv-rvs"), entryNo: "", entryDate: date, sourceType: "reversal", ruleCode: "REVERSAL", memo: `Reversal ${entry.entryNo} – ${entry.memo}`, status: "posted", reversalOfId: entry.id, lines, createdBy: u.name })
        if (entry.sourceType === "fx_revaluation") {
          const rv = d.revaluations.find((r) => r.journalId === entry.id)
          if (rv) rv.isReversed = true
        }
        audit(d, u, "create", "journal_entries", entry.entryNo, "Reversal")
      })
    },
    runRevaluation(period: string) {
      return run(`Revaluasi ${period} diposting`, (d, u) => {
        if (d.revaluations.some((r) => r.period === period && !r.isReversed)) throw new BusinessError("F-56", "Revaluasi bulan ini sudah dijalankan")
        const date = monthEnd(period)
        requirePeriodOpen(d, date, "Revaluasi")
        if (date > d.today) throw new BusinessError("F-56", "Revaluasi hanya untuk bulan yang sudah berakhir")
        getRateToUsd(d, "SAR", date)
        const id = uid("rev")
        d.revaluations.push({ id, period, revaluationDate: date, journalId: `jv-rev-${id}`, isReversed: false, details: [] })
        audit(d, u, "create", "fx_revaluations", period)
      })
    },
    closePeriod(period: string) {
      return run(`Periode ${period} ditutup`, (d, u) => {
        const c = periodChecklist(d, period)
        if (!c.ok) throw new BusinessError("BR-78", "Checklist tutup buku belum hijau")
        const p = d.fiscalPeriods.find((x) => x.period === period)!
        p.status = "closed"
        p.closedAt = stamp(d)
        p.closedBy = u.name
        audit(d, u, "update", "fiscal_periods", period, "Periode ditutup")
      })
    },
    reopenPeriod(period: string, reason: string) {
      return run(`Periode ${period} dibuka kembali`, (d, u) => {
        if (!hasRole(u, "owner")) throw new BusinessError("4.3-1", "Hanya Owner yang bisa membuka kembali periode")
        if (reason.trim().length < 5) throw new BusinessError("4.3-1", "Alasan wajib diisi")
        if (d.fiscalPeriods.some((x) => x.period > period && x.status === "closed")) throw new BusinessError("BR-78", "Buka dulu periode setelahnya")
        const p = d.fiscalPeriods.find((x) => x.period === period)!
        p.status = "open"
        p.reopenedAt = stamp(d)
        p.reopenedBy = u.name
        p.reopenReason = reason
        audit(d, u, "period_reopen", "fiscal_periods", period, reason)
      })
    },

    // ===== Master data =====
    upsert<K extends MasterKey>(key: K, item: DB[K][number] & { id?: string }) {
      return run("Data master disimpan", (d, u) => {
        const list = d[key] as unknown as { id: string }[]
        const it = item as unknown as { id?: string }
        if (it.id && list.some((x) => x.id === it.id)) {
          const idx = list.findIndex((x) => x.id === it.id)
          list[idx] = { ...list[idx], ...it } as { id: string }
          if (key === "persons") personRules(d, list[idx] as unknown as Person)
          audit(d, u, "update", key, it.id)
        } else {
          const id = uid(key.slice(0, 3))
          list.push({ ...it, id } as { id: string })
          if (key === "persons") personRules(d, list[list.length - 1] as unknown as Person)
          if (key === "persons") {
            const p = item as unknown as DB["persons"][0]
            if (p.personType === "pic" || p.personType === "muthowif") d.wallets.push({ id: uid("w"), personId: id, isActive: true }) // BR-30
          }
          audit(d, u, "create", key, id)
          return id
        }
      })
    },
    addHonorRate(rateType: "muthowif_daily" | "pic_assignment", amountSar: string, validFrom: string) {
      return run("Tarif honor disimpan", (d, u) => {
        if (!D(amountSar).greaterThan(0)) throw new BusinessError("F-16", "Tarif harus lebih dari 0")
        const old = d.honorRates.find((r) => r.rateType === rateType && !r.validTo)
        if (old && old.validFrom >= validFrom) throw new BusinessError("F-16", "Tanggal berlaku harus setelah tarif yang sedang berlaku")
        if (old) old.validTo = addDays(validFrom, -1)
        d.honorRates.push({ id: uid("hr"), rateType, amountSar: m2(amountSar), validFrom, validTo: null })
        audit(d, u, "create", "honor_rates", rateType, `${amountSar} mulai ${validFrom}`)
      })
    },
    togglePersonActive(personId: string) {
      return run("Status orang diperbarui", (d, u) => {
        const p = d.persons.find((x) => x.id === personId)!
        const w = walletOfPerson(d, personId)
        if (p.isActive && w && !walletBalance(d, w.id).balance.isZero()) throw new BusinessError("BR-40", "Orang dengan saldo dompet ≠ 0 tidak bisa dinonaktifkan")
        p.isActive = !p.isActive
        audit(d, u, "update", "persons", p.fullName, p.isActive ? "aktif" : "nonaktif")
      })
    },
    saveAccount(acc: DB["accounts"][0], isNew: boolean) {
      return run("Akun disimpan", (d, u) => {
        if (isNew && d.accounts.some((a) => a.code === acc.code)) throw new BusinessError("F-50", "Kode akun sudah dipakai")
        if (isNew) d.accounts.push(acc)
        else Object.assign(d.accounts.find((a) => a.code === acc.code)!, acc)
        d.accounts.sort((a, b) => a.code.localeCompare(b.code))
        audit(d, u, isNew ? "create" : "update", "accounts", acc.code)
      })
    },
    saveRate(rate: DB["exchangeRates"][0]) {
      return run("Kurs disimpan", (d, u) => {
        if (!D(rate.usdIdr).greaterThan(0) || !D(rate.sarIdr).greaterThan(0)) throw new BusinessError("F-17", "Kurs harus lebih dari 0")
        const existing = d.exchangeRates.find((r) => r.rateDate === rate.rateDate)
        if (existing) Object.assign(existing, rate)
        else d.exchangeRates.push(rate)
        d.exchangeRates.sort((a, b) => a.rateDate.localeCompare(b.rateDate))
        audit(d, u, existing ? "update" : "create", "exchange_rates", rate.rateDate, `USD/IDR ${rate.usdIdr}, SAR/IDR ${rate.sarIdr}`)
      })
    },
    saveSettings(s: DB["settings"]) {
      return run("Pengaturan disimpan", (d, u) => {
        d.settings = s
        audit(d, u, "update", "settings", "settings")
      })
    },
    saveUser(input: Omit<User, "id"> & { id?: string }) {
      return run(input.id ? "User diperbarui" : "User dibuat, wajib ganti password saat login pertama", (d, u) => {
        if (!hasRole(u, "owner")) throw new BusinessError("F-03", "Hanya Owner yang bisa mengelola user")
        if (!input.email && !input.loginPhone) throw new BusinessError("F-01", "Isi email atau nomor WhatsApp untuk login")
        if (input.roles.some((r) => r === "pic" || r === "muthowif") && !input.personId) throw new BusinessError("F-03", "Role PIC/muthowif wajib ditautkan ke data orang")
        if (input.id) Object.assign(d.users.find((x) => x.id === input.id)!, input)
        else d.users.push({ ...input, id: uid("u"), mustChangePassword: true })
        audit(d, u, input.id ? "update" : "create", "users", input.email ?? input.loginPhone ?? "")
      })
    },
    toggleUser(id: string) {
      return run("Status user diperbarui", (d, u) => {
        if (!hasRole(u, "owner")) throw new BusinessError("F-03", "Hanya Owner")
        const x = d.users.find((y) => y.id === id)!
        if (x.id === u.id) throw new BusinessError("F-03", "Tidak bisa menonaktifkan diri sendiri")
        x.isActive = !x.isActive
        audit(d, u, "update", "users", x.name, x.isActive ? "aktif" : "nonaktif")
      })
    },
    resetPassword(id: string) {
      return run("Password sementara dibuat (ditampilkan sekali)", (d, u) => {
        if (!hasRole(u, "owner")) throw new BusinessError("F-02", "Hanya Owner yang bisa reset password user lapangan")
        const x = d.users.find((y) => y.id === id)!
        x.mustChangePassword = true
        audit(d, u, "update", "users", x.name, "Reset password")
      })
    },
    changeOwnPassword() {
      return run("Password berhasil diganti", (d, u) => {
        const x = d.users.find((y) => y.id === u.id)!
        x.mustChangePassword = false
        audit(d, u, "update", "users", u.name, "Ganti password")
      })
    },
    markNotificationsRead(ids: string[]) {
      return run("", (d) => {
        d.notifications.forEach((n) => {
          if (ids.includes(n.id)) n.read = true
        })
      }, { silent: true })
    },
  }
}

type MasterKey = "travels" | "persons" | "vendors" | "cities" | "categories" | "packages" | "packagePrices" | "honorRates"

export const INTAKE_SOURCE_LABEL = { CASH_SAR: "Kas SAR Kantor (1-1300)", BANK_USD: "Bank USD (1-1100)" } as const

const REACHED = (s: KloterStatus) => ["returned", "settled", "closed"].includes(s)

function officeAccount(d: DB, code: string, cur: Currency) {
  const entries = deriveJournals(d)
  let v = new Decimal(0)
  for (const e of entries) for (const l of e.lines) if (l.accountCode === code && l.currency === cur) v = v.plus(D(l.amountOrig))
  if (code === "1-1300") v = v.minus(sum(d.transfers.filter((t) => t.fromWalletId === null && t.status === "pending"), (t) => t.amountSar))
  return v
}

export function vendorAdvanceRemaining(d: DB, vendorId: string, cur: Currency) {
  let v = new Decimal(0)
  for (const e of deriveJournals(d)) for (const l of e.lines) if (l.accountCode === "1-1600" && l.partyId === vendorId && l.currency === cur) v = v.plus(D(l.amountOrig))
  return v
}

function depositOf(d: DB, travelId: string) {
  let v = new Decimal(0)
  for (const e of deriveJournals(d)) for (const l of e.lines) if (l.accountCode === "2-1200" && l.partyId === travelId) v = v.minus(D(l.debitUsd)).plus(D(l.creditUsd))
  return v
}

function addHistory(d: DB, k: Kloter, to: KloterStatus, by: string, reason?: string) {
  d.kloterHistory.push({ id: uid("kh"), kloterId: k.id, from: k.status, to, at: stamp(d), by, reason })
  k.status = to
  k.statusChangedAt = stamp(d)
}

function transition(d: DB, id: string, to: KloterStatus, by: string, user?: User, reason?: string) {
  const k = d.kloters.find((x) => x.id === id)!
  const from = k.status
  const allowed: Record<KloterStatus, KloterStatus[]> = {
    draft: ["confirmed", "cancelled"],
    confirmed: ["departed", "cancelled"],
    departed: ["returned", "cancelled"],
    returned: ["settled"],
    settled: ["closed", "returned"],
    closed: [],
    cancelled: [],
  }
  if (!allowed[from].includes(to)) throw new BusinessError("INVALID_TRANSITION", `Transisi ${from} → ${to} tidak diizinkan`)
  if (to === "confirmed") {
    if (!d.picAssignments.some((a) => a.kloterId === id)) throw new BusinessError("6.1", "Minimal satu penugasan PIC")
    if (!d.kloterItems.some((i) => i.kloterId === id)) throw new BusinessError("6.1", "Minimal satu item kloter dengan harga")
  }
  if (to === "departed" && d.today < k.arrivalDate) throw new BusinessError("6.1", `Belum tanggal tiba (${k.arrivalDate})`)
  if (to === "returned" && from === "departed") {
    if (d.today < k.returnDate) throw new BusinessError("6.1", `Belum tanggal pulang (${k.returnDate})`)
    requirePeriodOpen(d, k.returnDate, "Pengakuan pendapatan")
    k.settlementDueDate = addDays(k.returnDate, d.settings.settlementDays)
  }
  if (to === "settled") {
    const b = settlementBlockers(d, id)
    if (b.length) throw new BusinessError("6.1", `Belum bisa settled: ${b.join(", ")}`)
  }
  if (to === "cancelled") {
    if (!(reason && reason.trim().length >= 5)) throw new BusinessError("6.1", "Alasan pembatalan wajib diisi")
    if (from === "departed" && !hasRole(user ?? null, "owner")) throw new BusinessError("6.1", "Kloter yang sudah berangkat hanya bisa dibatalkan Owner")
    k.cancelReason = reason
  }
  if (to === "returned" && from === "settled") {
    /* laporan susulan; tidak membuat ulang jurnal J-15 */
  }
  addHistory(d, k, to, by, reason)
  if (user) d.auditLogs.unshift(log(d, user.name, "status_change", "kloters", k.code, `${from} → ${to}${reason ? ": " + reason : ""}`))
  if (to === "departed") {
    d.picAssignments.filter((a) => a.kloterId === id).forEach((a) => notify(d, { recipientPersonId: a.personId, template: "kloter_departed", title: "Jamaah tiba", body: `${k.code} sudah tiba di Saudi. Selamat bertugas.`, href: "/lapangan/beranda" }))
  }
}

/** v1.7: akun PIC wajib punya satu posisi tetap; kota default & nama user lapangan mengikuti posisi. */
function personRules(d: DB, p: Person) {
  if (p.personType !== "pic") {
    delete p.picPosition
    return
  }
  if (!p.picPosition) throw new BusinessError("F-21", "Akun PIC wajib punya posisi (mis. Hotel Makkah)")
  p.defaultCityId = cityOfPosition(d, p.picPosition)?.id ?? p.defaultCityId
  for (const u of d.users) if (u.personId === p.id && u.roles.includes("pic")) u.name = picAccountName(p.fullName, p.picPosition)
}

/** Isian pengeluaran yang bisa diubah (form lapangan & koreksi). */
export interface ExpenseInput {
  cityId: string
  reportPhase?: ReportPhase
  picPosition?: PicPosition
  categoryId: string
  /** v1.9: wajib untuk kategori "Dana ke Muthowif" */
  muthowifPersonId?: string
  expenseDate: string
  amountSar: string
  description: string
  hasReceipt: boolean
  noReceiptReason?: string
  photoCount: number
  vendorId?: string
}

/** Validasi bersama form & koreksi. Mengembalikan fase pelaporan final (muthowif = tanpa fase). */
/** `prevCategoryId`: kategori lama baris yang dikoreksi — kategori sebelum revisi v1.8 tetap boleh dipertahankan. */
function validateExpenseInput(d: DB, k: Kloter, personId: string, input: ExpenseInput, prevCategoryId?: string): ReportPhase | undefined {
  const muth = isMuthowif(d, personId)
  if (!muth && input.reportPhase !== "arrival" && input.reportPhase !== "return") throw new BusinessError("BR-45", "Pilih pelaporan: kedatangan atau kepulangan")
  if (input.picPosition && !d.picAssignments.some((a) => a.kloterId === k.id && a.personId === personId && a.position === input.picPosition)) throw new BusinessError("BR-46", "Anda tidak memegang posisi ini di kloter tersebut")
  if (!d.cities.some((c) => c.id === input.cityId)) throw new BusinessError("BR-45", "Kota wajib dipilih")
  const tol = d.settings.expenseDateToleranceDays
  if (input.expenseDate < addDays(k.arrivalDate, -tol) || input.expenseDate > addDays(k.returnDate, tol)) throw new BusinessError("BR-46", `Tanggal harus di antara ${addDays(k.arrivalDate, -tol)} dan ${addDays(k.returnDate, tol)}`)
  if (input.expenseDate > d.today) throw new BusinessError("BR-46", "Tanggal pengeluaran tidak boleh di masa depan")
  if (!D(input.amountSar).greaterThan(0)) throw new BusinessError("BR-45", "Jumlah harus lebih dari 0")
  if (!input.description.trim()) throw new BusinessError("BR-45", "Keterangan wajib diisi")
  if (!input.hasReceipt && (input.noReceiptReason ?? "").trim().length < 10) throw new BusinessError("BR-47", "Tanpa nota: alasan minimal 10 karakter")
  const lim = D(d.settings.noReceiptLimitSar)
  if (!input.hasReceipt && lim.greaterThan(0) && D(input.amountSar).greaterThan(lim)) throw new BusinessError("BR-47", `Pengeluaran tanpa nota maksimal ${formatMoney(lim, "SAR")}`)
  const cat = d.categories.find((c) => c.id === input.categoryId)
  // v1.9: PIC memberi uang cash ke muthowif → dicatat sebagai pengeluaran kloter kategori "Dana ke Muthowif"
  if (cat?.systemKey === "OPS_MUTHOWIF") {
    if (muth) throw new BusinessError("BR-45", "Kategori ini hanya untuk PIC")
    const m = input.muthowifPersonId
    if (!m || !d.muthowifAssignments.some((a) => a.kloterId === k.id && a.personId === m)) throw new BusinessError("BR-45", `Pilih muthowif penerima yang ditugaskan di ${k.code}`)
    if (sweepOf(d, m, k.id)) throw new BusinessError("BR-42", `Dana operasional ${personName(d, m)} di ${k.code} sudah ditutup`)
    return input.reportPhase
  }
  if (input.muthowifPersonId) input.muthowifPersonId = undefined
  const keepLegacy = Boolean(cat && prevCategoryId === cat.id && !cat.isSystem)
  if (!keepLegacy && (!cat || cat.isSystem || !cat.allowedFor.includes(muth ? "muthowif" : "pic"))) throw new BusinessError("BR-45", "Kategori tidak boleh dipakai oleh peran ini")
  if (!cat) throw new BusinessError("BR-45", "Kategori wajib dipilih")
  if (!muth && cat.picGroup && !keepLegacy) {
    // v1.8: PIC hanya memakai kategori kelompok posisinya (airport / snack / catering / hotel)
    const group = positionGroup(input.picPosition ?? d.persons.find((p) => p.id === personId)?.picPosition)
    if (group !== cat.picGroup) throw new BusinessError("BR-45", `Kategori “${cat.name}” hanya untuk PIC ${PIC_GROUP_LABEL[cat.picGroup]}`)
  }
  if (cat.requiresNote && input.description.trim().length < 10) throw new BusinessError("BR-45", `Kategori “${cat.name}”: keterangan minimal 10 karakter`)
  return muth ? undefined : input.reportPhase
}

/** Ringkasan perubahan untuk riwayat & audit, mis. "Jumlah SAR 100 → SAR 120; Kategori A → B". */
function describeChanges(d: DB, e: Expense, n: Partial<Expense>) {
  const out: string[] = []
  const add = (label: string, a: unknown, b: unknown, fmt: (v: unknown) => string = (v) => String(v ?? "—")) => {
    if ((a ?? "") !== (b ?? "")) out.push(`${label} ${fmt(a)} → ${fmt(b)}`)
  }
  if (!D(e.amountSar).equals(D(n.amountSar ?? e.amountSar))) out.push(`Jumlah ${formatMoney(e.amountSar, "SAR")} → ${formatMoney(n.amountSar!, "SAR")}`)
  add("Tanggal", e.expenseDate, n.expenseDate)
  add("Kategori", e.categoryId, n.categoryId, (v) => d.categories.find((c) => c.id === v)?.name ?? "—")
  add("Kota", e.cityId, n.cityId, (v) => d.cities.find((c) => c.id === v)?.name ?? "—")
  add("Pelaporan", e.reportPhase, n.reportPhase, (v) => (v ? PHASE_LABEL[v as ReportPhase] : "—"))
  add("Posisi", e.picPosition, n.picPosition, (v) => (v ? positionFullLabel(d, v as PicPosition) : "—"))
  add("Keterangan", e.description, n.description, (v) => `"${v ?? ""}"`)
  add("Nota", e.hasReceipt ? "ada" : "tanpa", n.hasReceipt ? "ada" : "tanpa")
  if (!n.hasReceipt) add("Alasan tanpa nota", e.noReceiptReason, n.noReceiptReason)
  add("Muthowif penerima", e.muthowifPersonId, n.muthowifPersonId, (v) => (v ? personName(d, v as string) : "—"))
  add("Vendor", e.vendorId, n.vendorId, (v) => d.vendors.find((x) => x.id === v)?.name ?? "—")
  return out
}

function notifyPics(d: DB, kloterId: string, n: Omit<DB["notifications"][0], "id" | "read" | "at" | "recipientPersonId" | "recipientRole">) {
  for (const pid of new Set(d.picAssignments.filter((a) => a.kloterId === kloterId).map((a) => a.personId))) notify(d, { ...n, recipientPersonId: pid })
}

interface MuthowifInput {
  kloterId: string
  personId: string
  startDate: string
  arrival: FlightInfo
  endDate: string
  departure: FlightInfo
}
const cleanFlight = (f: FlightInfo): FlightInfo => ({ time: f.time.trim(), flightNo: f.flightNo.trim().toUpperCase(), airline: f.airline.trim() })
function validateMuthowifInput(i: Omit<MuthowifInput, "kloterId" | "personId">) {
  if (!i.startDate || !i.arrival.time || !i.arrival.flightNo.trim() || !i.arrival.airline.trim()) throw new BusinessError("F-22", "Mulai: tanggal, jam landing, no. flight & maskapai wajib diisi")
  if (!i.endDate || !i.departure.time || !i.departure.flightNo.trim() || !i.departure.airline.trim()) throw new BusinessError("F-22", "Selesai: tanggal, jam, no. flight & maskapai wajib diisi")
  if (`${i.endDate}T${i.departure.time}` <= `${i.startDate}T${i.arrival.time}`) throw new BusinessError("F-22", "Waktu selesai harus setelah waktu landing")
}

/** v1.5: tutup dompet operasional muthowif per kloter saat laporannya selesai → sisa pindah ke dompet honor. */
function autoSweep(d: DB) {
  let n = 0
  for (const a of d.muthowifAssignments) {
    if (sweepOf(d, a.personId, a.kloterId)) continue
    if (sweepBlockers(d, a.personId, a.kloterId).length) continue
    const w = walletOfPerson(d, a.personId)
    if (!w || isPeriodClosed(d, d.today) || !safeRate(d, "SAR", d.today)) continue
    const amt = muthowifOpsRemaining(d, a.personId, a.kloterId)
    const k = kloterOf(d, a.kloterId)!
    const docNo = nextDoc(d, "SWP", d.today)
    d.muthowifSweeps.push({ id: uid("swp"), docNo, kloterId: a.kloterId, personId: a.personId, walletId: w.id, amountSar: m2(amt), sweepDate: d.today, sweptAt: stamp(d) })
    notify(d, { recipientPersonId: a.personId, template: "ops_swept", title: "Dana operasional ditutup", body: `Laporan ${k.code} selesai. Sisa operasional ${formatMoney(amt, "SAR")} masuk ke dompet honor Anda.`, href: "/lapangan/honor" })
    d.auditLogs.unshift(log(d, "Sistem", "create", "muthowif_sweeps", docNo, `${personName(d, a.personId)} ${k.code}: sisa ${formatMoney(amt, "SAR")} → dompet honor`))
    n++
  }
  return n
}

/** Cek otomatis returned → settled (dipanggil setelah approval, PRD 6.1). */
function autoSettle(d: DB) {
  autoSweep(d)
  let n = 0
  for (const k of d.kloters.filter((x) => x.status === "returned")) {
    if (!settlementBlockers(d, k.id).length) {
      addHistory(d, k, "settled", "Sistem")
      n++
    }
  }
  return n
}

export { returnedOn, computeRevaluation }
export type { Result }
