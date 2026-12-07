// Mesin akuntansi sisi frontend (STUB). Di backend nanti logika ini pindah ke
// server/accounting/posting.ts + rules/*.ts (PRD Bab 15.2). Jurnal di sini DITURUNKAN
// dari dokumen sumber sehingga semua layar membaca angka yang sama (PRD Bab 13).
import Decimal from "decimal.js"
import type { Currency, DB, JournalEntry, JournalLine, Kloter, Money } from "./types"
import { D, m2, r8 } from "./money"
import { addDays, monthEnd, periodOf } from "./dates"
import { picAccountName } from "./positions"
import { itemLineUsd } from "./sales"

export class BusinessError extends Error {
  constructor(public code: string, message: string) {
    super(`${message} (${code})`)
  }
}

// ---------------- Kurs (BR-70, BR-71) ----------------
export function findRate(db: DB, date: string) {
  const max = db.settings.rateMaxLookbackDays
  const minDate = addDays(date, -max)
  let best: DB["exchangeRates"][0] | undefined
  for (const r of db.exchangeRates) {
    if (r.rateDate <= date && r.rateDate >= minDate && (!best || r.rateDate > best.rateDate)) best = r
  }
  return best
}

export function getRateToUsd(db: DB, currency: Currency, date: string): Money {
  if (currency === "USD") return "1.00000000"
  const r = findRate(db, date)
  if (!r) throw new BusinessError("BR-71", `Kurs belum diinput untuk ${date}`)
  if (currency === "IDR") return r8(D(1).div(D(r.usdIdr)))
  return r8(D(r.sarIdr).div(D(r.usdIdr)))
}

export function safeRate(db: DB, currency: Currency, date: string): Money | null {
  try {
    return getRateToUsd(db, currency, date)
  } catch {
    return null
  }
}

export const toUsd = (amount: Money, rate: Money) => m2(D(amount).times(D(rate)))

// ---------------- Pembentuk baris jurnal ----------------
type Dims = Pick<JournalLine, "kloterId" | "cityId" | "partyType" | "partyId" | "categoryId" | "description">

/** amountOrig positif = debit, negatif = kredit. */
function line(accountCode: string, currency: Currency, amountOrig: Money | Decimal, rate: Money, dims: Dims = {}): JournalLine {
  const a = D(amountOrig)
  const usd = D(m2(a.abs().times(D(rate))))
  return {
    accountCode,
    currency,
    amountOrig: m2(a),
    fxRateToUsd: r8(rate),
    debitUsd: a.isNegative() ? "0.00" : m2(usd),
    creditUsd: a.isNegative() ? m2(usd) : "0.00",
    ...dims,
  }
}

/** Baris yang hanya mengubah nilai USD (revaluasi / pemindahan biaya). */
function usdLine(accountCode: string, currency: Currency, usd: Decimal, dims: Dims = {}, origAmount: Decimal = new Decimal(0), rate: Money = "1"): JournalLine {
  return {
    accountCode,
    currency,
    amountOrig: m2(origAmount),
    fxRateToUsd: r8(rate),
    debitUsd: usd.isNegative() ? "0.00" : m2(usd),
    creditUsd: usd.isNegative() ? m2(usd.abs()) : "0.00",
    ...dims,
  }
}

function balanceRounding(lines: JournalLine[]) {
  const diff = lines.reduce((acc, l) => acc.plus(D(l.debitUsd)).minus(D(l.creditUsd)), new Decimal(0))
  if (!diff.isZero() && diff.abs().lessThanOrEqualTo(0.05)) {
    lines.push(usdLine("7-3100", "USD", diff.negated(), { description: "Selisih pembulatan" }))
  }
  return lines
}

/** Nama tampilan orang (PIC = nama akun posisi, v1.7). Salinan kecil personName agar tidak impor melingkar. */
function displayName(db: DB, personId?: string) {
  const p = db.persons.find((x) => x.id === personId)
  if (!p) return ""
  return p.personType === "pic" && p.picPosition ? picAccountName(p.fullName, p.picPosition) : p.fullName
}

export const lineNet = (l: JournalLine) => D(l.debitUsd).minus(D(l.creditUsd))

// ---------------- Status kloter terhadap waktu ----------------
const REACHED_RETURN: Kloter["status"][] = ["returned", "settled", "closed"]
export function returnedOn(k: Kloter): string | null {
  return REACHED_RETURN.includes(k.status) ? k.returnDate : null
}
export function cancelledOn(k: Kloter): string | null {
  return k.status === "cancelled" ? k.statusChangedAt.slice(0, 10) : null
}

/** BR-79: 1-1700 jika kloter belum `returned` saat biaya disetujui; akun HPP kategori jika sudah. */
function costAccount(db: DB, kloterId: string, categoryId: string, decidedDate: string) {
  const k = db.kloters.find((x) => x.id === kloterId)
  const cat = db.categories.find((c) => c.id === categoryId)
  if (!k || !cat) return "1-1700"
  const ret = returnedOn(k) ?? cancelledOn(k)
  if (ret && decidedDate >= ret) return cat.accountCode
  return "1-1700"
}

const CASH_ACCOUNT = { BANK_USD: "1-1100", CASH_SAR: "1-1300", CASH_IDR: "1-1200" } as const

function personAdvanceAccount(db: DB, personId: string) {
  const p = db.persons.find((x) => x.id === personId)
  return p?.personType === "muthowif" ? "1-1410" : "1-1400"
}
function walletPerson(db: DB, walletId: string | null) {
  return db.wallets.find((w) => w.id === walletId)?.personId
}
const isMuthowifPerson = (db: DB, personId?: string) => db.persons.find((x) => x.id === personId)?.personType === "muthowif"
/** Kategori sistem "Dana Operasional Muthowif" (v1.5). */
export function opsMuthowifCategoryId(db: DB) {
  return db.categories.find((c) => c.systemKey === "OPS_MUTHOWIF")?.id ?? "c-ops-m"
}
const honorMuthowifCategoryId = (db: DB) => db.categories.find((c) => c.systemKey === "HONOR_MUTHOWIF")?.id ?? "c-hon-m"

// ---------------- Penurunan jurnal ----------------
interface Draft extends Omit<JournalEntry, "entryNo" | "status"> {
  order: number
}

let cache: { db: DB; result: JournalEntry[] } | null = null
const revalDetails = new Map<string, DB["revaluations"][0]["details"]>()
export const getRevaluationDetails = (db: DB, id: string) => {
  deriveJournals(db)
  return revalDetails.get(id) ?? []
}

export function deriveJournals(db: DB): JournalEntry[] {
  if (cache && cache.db === db) return cache.result
  const drafts: Draft[] = []
  const push = (d: Omit<Draft, "order"> & { order?: number }) => {
    try {
      d.lines = balanceRounding(d.lines.filter((l) => !(D(l.debitUsd).isZero() && D(l.creditUsd).isZero() && D(l.amountOrig).isZero())))
      if (d.lines.length >= 2) drafts.push({ order: 5, ...d })
    } catch {
      /* dokumen tanpa kurs diabaikan dari jurnal */
    }
  }
  const rate = (c: Currency, date: string) => getRateToUsd(db, c, date)
  const kName = (id?: string) => db.kloters.find((k) => k.id === id)?.code ?? ""

  // J-23 saldo awal (migrasi) — diambil dari data, bukan ditulis tetap
  if (db.openingBalance?.lines.length) {
    const date = db.openingBalance.date
    const lines = db.openingBalance.lines.map((l) => line(l.accountCode, l.currency, l.amountOrig, rate(l.currency, date)))
    const total = lines.reduce((a, l) => a.plus(D(l.debitUsd)), new Decimal(0))
    lines.push(usdLine("3-9000", "USD", total.negated(), {}, total.negated()))
    push({ id: "jv-opening", entryDate: date, sourceType: "opening", ruleCode: "J-23", memo: "Saldo awal pembukuan ERP", lines, createdBy: "Siti Rahmawati", order: 0 })
  }

  // J-01 / J-02 / J-03 penerimaan travel
  for (const r of db.travelReceipts) {
    const k = db.kloters.find((x) => x.id === r.kloterId)
    const party = { partyType: "travel" as const, partyId: r.travelId }
    let credit = "2-1200"
    let rule = "J-01"
    if (r.receiptType === "kloter_payment" && k) {
      const ret = returnedOn(k)
      if (ret && r.receiptDate >= ret) {
        credit = "1-1500"
        rule = "J-03"
      } else {
        credit = "2-1300"
        rule = "J-02"
      }
    }
    push({
      id: `jv-rcv-${r.id}`,
      entryDate: r.receiptDate,
      sourceType: "travel_receipt",
      sourceId: r.id,
      sourceDocNo: r.docNo,
      ruleCode: rule,
      memo: `Penerimaan ${r.docNo} – ${db.travels.find((t) => t.id === r.travelId)?.code}${k ? " – " + k.code : " – Deposit"}`,
      lines: [line("1-1100", "USD", r.amountUsd, "1"), line(credit, "USD", D(r.amountUsd).negated(), "1", { ...party, kloterId: r.kloterId })],
      createdBy: r.createdBy,
    })
  }

  // J-04 tukar valuta
  for (const fx of db.currencyExchanges) {
    const cash = fx.toCurrency === "SAR" ? "1-1300" : "1-1200"
    const lines = [line(cash, fx.toCurrency, fx.toAmount, rate(fx.toCurrency, fx.exchangeDate))]
    if (D(fx.bankFeeUsd).greaterThan(0)) lines.push(line("7-3000", "USD", fx.bankFeeUsd, "1", { description: "Biaya bank" }))
    lines.push(line("1-1100", "USD", D(fx.fromAmountUsd).plus(D(fx.bankFeeUsd)).negated(), "1"))
    const diff = lines.reduce((a, l) => a.plus(lineNet(l)), new Decimal(0))
    if (!diff.isZero()) lines.push(usdLine("7-1000", "USD", diff.negated(), { description: diff.isNegative() ? "Rugi selisih kurs terealisasi" : "Laba selisih kurs terealisasi" }))
    push({ id: `jv-fx-${fx.id}`, entryDate: fx.exchangeDate, sourceType: "currency_exchange", sourceId: fx.id, sourceDocNo: fx.docNo, ruleCode: "J-04", memo: `Tukar valuta ${fx.docNo} USD → ${fx.toCurrency}`, lines, createdBy: fx.createdBy })
  }

  // J-05..J-09 transfer dana (dicatat saat dikonfirmasi)
  for (const t of db.transfers.filter((x) => x.status === "confirmed")) {
    const date = (t.respondedAt ?? t.requestedAt).slice(0, 10)
    const rt = rate("SAR", date)
    const fromP = walletPerson(db, t.fromWalletId)
    const toP = walletPerson(db, t.toWalletId)
    const rule = { office_to_pic: "J-05", office_to_muthowif: "J-07", pic_to_pic: "J-06", pic_to_muthowif: "J-07", muthowif_to_pic: "J-08", pic_to_office: "J-09" }[t.transferType]
    // v1.5: dana ke/dari muthowif dikunci ke kloter → langsung biaya kloter (kategori Dana Operasional Muthowif)
    const opsCat = opsMuthowifCategoryId(db)
    const opsSide = (personId: string | undefined, amount: Decimal) =>
      t.kloterId && isMuthowifPerson(db, personId)
        ? line(costAccount(db, t.kloterId, opsCat, date), "SAR", amount, rt, { kloterId: t.kloterId, categoryId: opsCat, partyType: "person", partyId: personId, description: "Dana operasional muthowif" })
        : null
    const debit = opsSide(toP, D(t.amountSar)) ?? line(t.toWalletId ? personAdvanceAccount(db, toP!) : "1-1300", "SAR", t.amountSar, rt, toP ? { partyType: "person", partyId: toP } : {})
    const credit = opsSide(fromP, D(t.amountSar).negated()) ?? line(t.fromWalletId ? personAdvanceAccount(db, fromP!) : "1-1300", "SAR", D(t.amountSar).negated(), rt, fromP ? { partyType: "person", partyId: fromP } : {})
    push({
      id: `jv-trf-${t.id}`,
      entryDate: date,
      sourceType: "wallet_transfer",
      sourceId: t.id,
      sourceDocNo: t.docNo,
      ruleCode: rule,
      memo: `Transfer ${t.docNo}${t.kloterId ? " – " + kName(t.kloterId) : ""}`,
      lines: [debit, credit],
      createdBy: t.requestedBy,
    })
  }

  // v1.9 J-05 dana masuk PIC dari kantor (diinput PIC sendiri): Uang Muka PIC / Dana Lapangan Belum Ditandai.
  // J-05b saat Finance memilih rekening asal: Dana Lapangan Belum Ditandai / Kas SAR atau Bank USD
  // (kurs = kurs tanggal terima, supaya akun kliring kembali tepat 0).
  // Dana muthowif dari PIC (pic_to_muthowif) TIDAK berjurnal — biayanya dari pengeluaran PIC "Dana ke Muthowif".
  for (const f of db.fundIntakes ?? []) {
    if (f.kind !== "office_to_pic") continue
    const rt = rate("SAR", f.receivedDate)
    const party = { partyType: "person" as const, partyId: f.personId }
    push({
      id: `jv-dms-${f.id}`,
      entryDate: f.receivedDate,
      sourceType: "fund_intake",
      sourceId: f.id,
      sourceDocNo: f.docNo,
      ruleCode: "J-05",
      memo: `Dana masuk ${displayName(db, f.personId)} dari kantor ${f.docNo}`,
      lines: [line("1-1400", "SAR", f.amountSar, rt, party), line("1-1390", "SAR", D(f.amountSar).negated(), rt, party)],
      createdBy: f.createdBy,
    })
    if (f.sourceAccount && f.sourceSetAt) {
      const sar = D(f.amountSar)
      const cash =
        f.sourceAccount === "CASH_SAR"
          ? line("1-1300", "SAR", sar.negated(), rt)
          : line("1-1100", "USD", D(m2(sar.times(D(rt)))).negated(), "1")
      push({
        id: `jv-dms-src-${f.id}`,
        entryDate: f.sourceSetAt.slice(0, 10) < f.receivedDate ? f.receivedDate : f.sourceSetAt.slice(0, 10),
        sourceType: "fund_intake",
        sourceId: f.id,
        sourceDocNo: f.docNo,
        ruleCode: "J-05",
        memo: `Rekening asal dana ${f.docNo} – ${displayName(db, f.personId)}`,
        lines: [line("1-1390", "SAR", sar, rt, party), cash],
        createdBy: f.sourceSetBy ?? "",
      })
    }
  }

  // J-10 / J-11 pengeluaran disetujui (tanggal jurnal = tanggal pengeluaran, BR-51)
  for (const e of db.expenses.filter((x) => x.status === "approved")) {
    const rt = rate("SAR", e.expenseDate)
    const decided = (e.decidedAt ?? e.expenseDate).slice(0, 10)
    const debit = costAccount(db, e.kloterId, e.categoryId, decided)
    const cat = db.categories.find((c) => c.id === e.categoryId)
    const dims = { kloterId: e.kloterId, cityId: e.cityId, categoryId: e.categoryId }
    const muthowif = isMuthowifPerson(db, e.personId)
    // muthowif (v1.5): dana operasional sudah jadi biaya kloter → persetujuan hanya reklas ke kategori sebenarnya
    const opsCat = opsMuthowifCategoryId(db)
    const creditLine = muthowif
      ? line(costAccount(db, e.kloterId, opsCat, decided), "SAR", D(e.amountSar).negated(), rt, { kloterId: e.kloterId, cityId: e.cityId, categoryId: opsCat, partyType: "person", partyId: e.personId, description: "Reklas dari dana operasional muthowif" })
      : line(personAdvanceAccount(db, e.personId), "SAR", D(e.amountSar).negated(), rt, { ...dims, partyType: "person", partyId: e.personId })
    push({
      id: `jv-exp-${e.id}`,
      entryDate: e.expenseDate,
      sourceType: "expense",
      sourceId: e.id,
      sourceDocNo: e.docNo,
      ruleCode: muthowif ? "J-11" : "J-10",
      memo: `Pengeluaran ${e.docNo} – ${cat?.name} – ${kName(e.kloterId)}`,
      lines: [line(debit, "SAR", e.amountSar, rt, dims), creditLine],
      createdBy: e.decidedBy ?? "",
    })
  }

  // J-30 tutup operasional muthowif: sisa dana operasional → honor muthowif (reklas biaya kloter)
  for (const sw of db.muthowifSweeps ?? []) {
    const rt = rate("SAR", sw.sweepDate)
    const opsCat = opsMuthowifCategoryId(db)
    const honCat = honorMuthowifCategoryId(db)
    const amt = D(sw.amountSar)
    push({
      id: `jv-swp-${sw.id}`,
      entryDate: sw.sweepDate,
      sourceType: "muthowif_sweep",
      sourceId: sw.id,
      sourceDocNo: sw.docNo,
      ruleCode: "J-30",
      memo: `Sisa operasional → honor ${displayName(db, sw.personId)} – ${kName(sw.kloterId)}`,
      lines: [
        line(costAccount(db, sw.kloterId, honCat, sw.sweepDate), "SAR", amt, rt, { kloterId: sw.kloterId, categoryId: honCat, partyType: "person", partyId: sw.personId }),
        line(costAccount(db, sw.kloterId, opsCat, sw.sweepDate), "SAR", amt.negated(), rt, { kloterId: sw.kloterId, categoryId: opsCat, partyType: "person", partyId: sw.personId }),
      ],
      createdBy: "Sistem",
    })
  }

  // J-31 koreksi dompet honor muthowif oleh Finance (+ hutang ke muthowif / − tagihan ke muthowif)
  for (const a of db.muthowifHonorAdjustments ?? []) {
    const rt = rate("SAR", a.adjDate)
    const honCat = honorMuthowifCategoryId(db)
    const amt = D(a.amountSar)
    push({
      id: `jv-hadj-${a.id}`,
      entryDate: a.adjDate,
      sourceType: "muthowif_honor_adjustment",
      sourceId: a.id,
      sourceDocNo: a.docNo,
      ruleCode: "J-31",
      memo: `Koreksi honor ${displayName(db, a.personId)} – ${kName(a.kloterId)}: ${a.reason}`,
      lines: [
        line(costAccount(db, a.kloterId, honCat, a.adjDate), "SAR", amt, rt, { kloterId: a.kloterId, categoryId: honCat }),
        line("1-1410", "SAR", amt.negated(), rt, { partyType: "person", partyId: a.personId, kloterId: a.kloterId }),
      ],
      createdBy: a.createdBy,
    })
  }

  // J-13 / J-14 / J-24 / J-25 honor
  for (const h of db.honorPayments.filter((x) => x.status === "approved" && x.method !== "migration")) {
    const rt = rate("SAR", h.paymentDate)
    const catId = h.assignmentType === "pic" ? "c-hon-p" : "c-hon-m"
    const debit = costAccount(db, h.kloterId, catId, (h.decidedAt ?? h.paymentDate).slice(0, 10))
    let credit = "1-1400"
    let partyId = walletPerson(db, h.payerWalletId) ?? h.payeePersonId
    let rule = h.assignmentType === "pic" ? "J-13" : "J-14"
    if (h.method === "deduction") {
      credit = personAdvanceAccount(db, h.payeePersonId)
      partyId = h.payeePersonId
      rule = h.assignmentType === "pic" ? "J-13" : "J-24"
    } else if (h.method === "offset") {
      credit = "1-1420"
      partyId = h.payeePersonId
      rule = "J-25"
    }
    const dims = { kloterId: h.kloterId, categoryId: catId }
    push({
      id: `jv-hnr-${h.id}`,
      entryDate: h.paymentDate,
      sourceType: "honor_payment",
      sourceId: h.id,
      sourceDocNo: h.docNo,
      ruleCode: rule,
      memo: `Honor ${h.docNo} – ${displayName(db, h.payeePersonId)} – ${kName(h.kloterId)}`,
      lines: [line(debit, "SAR", h.amountSar, rt, dims), line(credit, "SAR", D(h.amountSar).negated(), rt, { ...dims, partyType: "person", partyId })],
      createdBy: h.decidedBy ?? "",
    })
  }

  // J-12 / J-12a bayar vendor
  for (const v of db.vendorPayments) {
    const rt = rate(v.currency, v.paymentDate)
    const cash = CASH_ACCOUNT[v.paidFrom]
    const vendorDims = { partyType: "vendor" as const, partyId: v.vendorId }
    const debit =
      v.paymentKind === "vendor_advance"
        ? line("1-1600", v.currency, v.amountOrig, rt, vendorDims)
        : line(costAccount(db, v.kloterId!, v.categoryId!, v.paymentDate), v.currency, v.amountOrig, rt, { kloterId: v.kloterId, cityId: v.cityId, categoryId: v.categoryId })
    push({
      id: `jv-vpy-${v.id}`,
      entryDate: v.paymentDate,
      sourceType: "vendor_payment",
      sourceId: v.id,
      sourceDocNo: v.docNo,
      ruleCode: v.paymentKind === "vendor_advance" ? "J-12a" : "J-12",
      memo: `Bayar vendor ${v.docNo} – ${db.vendors.find((x) => x.id === v.vendorId)?.name}`,
      lines: [debit, line(cash, v.currency, D(v.amountOrig).negated(), rt)],
      createdBy: v.createdBy,
    })
  }

  // J-29 alokasi uang muka vendor
  for (const a of db.vendorAllocations) {
    const rt = rate(a.currency, a.allocationDate)
    push({
      id: `jv-vaa-${a.id}`,
      entryDate: a.allocationDate,
      sourceType: "vendor_advance_allocation",
      sourceId: a.id,
      sourceDocNo: a.docNo,
      ruleCode: "J-29",
      memo: `Alokasi uang muka vendor ${a.docNo} – ${kName(a.kloterId)}`,
      lines: [
        line(costAccount(db, a.kloterId, a.categoryId, a.allocationDate), a.currency, a.amountOrig, rt, { kloterId: a.kloterId, cityId: a.cityId, categoryId: a.categoryId }),
        line("1-1600", a.currency, D(a.amountOrig).negated(), rt, { partyType: "vendor", partyId: a.vendorId }),
      ],
      createdBy: a.createdBy,
    })
  }

  // J-19 biaya kantor
  for (const o of db.officeExpenses) {
    const rt = rate(o.currency, o.expenseDate)
    push({
      id: `jv-opx-${o.id}`,
      entryDate: o.expenseDate,
      sourceType: "office_expense",
      sourceId: o.id,
      sourceDocNo: o.docNo,
      ruleCode: "J-19",
      memo: `Biaya kantor ${o.docNo} – ${o.description}`,
      lines: [line(o.accountCode, o.currency, o.amountOrig, rt), line(CASH_ACCOUNT[o.paidFrom], o.currency, D(o.amountOrig).negated(), rt)],
      createdBy: o.createdBy,
    })
  }

  // J-28 refund
  for (const r of db.refunds) {
    push({
      id: `jv-rfd-${r.id}`,
      entryDate: r.refundDate,
      sourceType: "refund",
      sourceId: r.id,
      sourceDocNo: r.docNo,
      ruleCode: "J-28",
      memo: `Refund ${r.docNo} – ${db.travels.find((t) => t.id === r.travelId)?.code}`,
      lines: [line("2-1200", "USD", r.amountUsd, "1", { partyType: "travel", partyId: r.travelId }), line("1-1100", "USD", D(r.amountUsd).negated(), "1")],
      createdBy: r.createdBy,
    })
  }

  // Jurnal manual & reversal (tersimpan)
  for (const j of db.manualJournals) drafts.push({ ...j, order: 6 })

  // ---- Event yang membaca saldo: kloter returned/cancelled & revaluasi, diproses berurutan ----
  type Ev = { date: string; order: number; run: () => void }
  const events: Ev[] = []
  const bal = (date: string, pred: (l: JournalLine) => boolean) => {
    let usd = new Decimal(0)
    let orig = new Decimal(0)
    for (const d of drafts) {
      if (d.entryDate > date) continue
      for (const l of d.lines) if (pred(l)) {
        usd = usd.plus(lineNet(l))
        orig = orig.plus(D(l.amountOrig))
      }
    }
    return { usd, orig }
  }

  for (const k of db.kloters) {
    const ret = returnedOn(k)
    const items = db.kloterItems.filter((i) => i.kloterId === k.id)
    if (ret) {
      events.push({
        date: ret,
        order: 7,
        run: () => {
          const revenue = items.reduce((a, i) => a.plus(itemLineUsd(i)), new Decimal(0))
          const party = { partyType: "travel" as const, partyId: k.travelId }
          const prepaid = bal(ret, (l) => l.accountCode === "2-1300" && l.kloterId === k.id).usd.negated()
          const deposit = bal(ret, (l) => l.accountCode === "2-1200" && l.partyId === k.travelId).usd.negated()
          const lines: JournalLine[] = []
          let remaining = revenue
          const usePre = Decimal.min(prepaid, remaining)
          if (usePre.greaterThan(0)) {
            lines.push(usdLine("2-1300", "USD", usePre, { ...party, kloterId: k.id }, usePre))
            remaining = remaining.minus(usePre)
          }
          const useDep = Decimal.min(Decimal.max(deposit, 0), remaining)
          if (useDep.greaterThan(0)) {
            lines.push(usdLine("2-1200", "USD", useDep, { ...party, kloterId: k.id, description: "Potong deposit (Fase 1)" }, useDep))
            remaining = remaining.minus(useDep)
          }
          if (remaining.greaterThan(0)) lines.push(usdLine("1-1500", "USD", remaining, { ...party, kloterId: k.id }, remaining))
          for (const i of items) {
            const amt = itemLineUsd(i)
            lines.push(usdLine(i.revenueAccountCode, "USD", amt.negated(), { kloterId: k.id, ...party, description: i.description }, amt.negated()))
          }
          push({ id: `jv-rev-${k.id}`, entryDate: ret, sourceType: "kloter_revenue", sourceId: k.id, sourceDocNo: k.code, ruleCode: "J-15", memo: `Pengakuan pendapatan ${k.code} (${k.pax} pax)`, lines, createdBy: "Sistem", order: 7 })
          if (prepaid.greaterThan(revenue)) {
            const ex = prepaid.minus(revenue)
            push({ id: `jv-ovp-${k.id}`, entryDate: ret, sourceType: "kloter_revenue", sourceId: k.id, sourceDocNo: k.code, ruleCode: "J-17", memo: `Kelebihan bayar ${k.code} ke deposit`, lines: [usdLine("2-1300", "USD", ex, { ...party, kloterId: k.id }, ex), usdLine("2-1200", "USD", ex.negated(), party, ex.negated())], createdBy: "Sistem", order: 7 })
          }
          // J-16 pemindahan biaya per kategori
          const byCat = new Map<string, Decimal>()
          for (const d of drafts) for (const l of d.lines) if (l.accountCode === "1-1700" && l.kloterId === k.id) byCat.set(l.categoryId ?? "", (byCat.get(l.categoryId ?? "") ?? new Decimal(0)).plus(lineNet(l)))
          const cogs: JournalLine[] = []
          for (const [catId, usd] of byCat) {
            if (usd.isZero()) continue
            const acc = db.categories.find((c) => c.id === catId)?.accountCode ?? "5-9000"
            cogs.push(usdLine(acc, "USD", usd, { kloterId: k.id, categoryId: catId }, usd))
            cogs.push(usdLine("1-1700", "USD", usd.negated(), { kloterId: k.id, categoryId: catId }, usd.negated()))
          }
          if (cogs.length) push({ id: `jv-cogs-${k.id}`, entryDate: ret, sourceType: "kloter_cogs", sourceId: k.id, sourceDocNo: k.code, ruleCode: "J-16", memo: `Pemindahan biaya ${k.code} ke HPP`, lines: cogs, createdBy: "Sistem", order: 8 })
        },
      })
    }
    const can = cancelledOn(k)
    if (can) {
      events.push({
        date: can,
        order: 7,
        run: () => {
          const party = { partyType: "travel" as const, partyId: k.travelId }
          const byCat = new Map<string, Decimal>()
          for (const d of drafts) for (const l of d.lines) if (l.accountCode === "1-1700" && l.kloterId === k.id) byCat.set(l.categoryId ?? "", (byCat.get(l.categoryId ?? "") ?? new Decimal(0)).plus(lineNet(l)))
          const lines: JournalLine[] = []
          for (const [catId, usd] of byCat) {
            if (usd.isZero()) continue
            const acc = db.categories.find((c) => c.id === catId)?.accountCode ?? "5-9000"
            lines.push(usdLine(acc, "USD", usd, { kloterId: k.id, categoryId: catId }, usd), usdLine("1-1700", "USD", usd.negated(), { kloterId: k.id, categoryId: catId }, usd.negated()))
          }
          if (lines.length) push({ id: `jv-cnl-${k.id}`, entryDate: can, sourceType: "kloter_cancel", sourceId: k.id, sourceDocNo: k.code, ruleCode: "J-26", memo: `Kloter batal ${k.code} – biaya menjadi rugi`, lines, createdBy: "Sistem", order: 7 })
          const prepaid = bal(can, (l) => l.accountCode === "2-1300" && l.kloterId === k.id).usd.negated()
          if (prepaid.greaterThan(0))
            push({ id: `jv-cdp-${k.id}`, entryDate: can, sourceType: "kloter_cancel", sourceId: k.id, sourceDocNo: k.code, ruleCode: "J-27", memo: `Kloter batal ${k.code} – pembayaran menjadi deposit`, lines: [usdLine("2-1300", "USD", prepaid, { ...party, kloterId: k.id }, prepaid), usdLine("2-1200", "USD", prepaid.negated(), party, prepaid.negated())], createdBy: "Sistem", order: 7 })
        },
      })
    }
  }

  for (const rv of db.revaluations.filter((r) => !r.isReversed)) {
    events.push({ date: rv.revaluationDate, order: 9, run: () => {
      const res = computeRevaluation(db, drafts, rv.revaluationDate)
      revalDetails.set(rv.id, res.details)
      if (res.lines.length) push({ id: rv.journalId, entryDate: rv.revaluationDate, sourceType: "fx_revaluation", sourceId: rv.id, sourceDocNo: rv.period, ruleCode: "J-20", memo: `Revaluasi kurs akhir bulan ${rv.period}`, lines: res.lines, createdBy: "Siti Rahmawati", order: 9 })
    } })
  }

  events.sort((a, b) => (a.date === b.date ? a.order - b.order : a.date < b.date ? -1 : 1))
  for (const ev of events) ev.run()

  // urutkan & nomori JV per bulan entry_date (BR-07)
  drafts.sort((a, b) => (a.entryDate === b.entryDate ? a.order - b.order || a.id.localeCompare(b.id) : a.entryDate < b.entryDate ? -1 : 1))
  const counters: Record<string, number> = {}
  const reversedIds = new Set(drafts.filter((d) => d.reversalOfId).map((d) => d.reversalOfId!))
  const result: JournalEntry[] = drafts.map((dr) => {
    const d: Omit<Draft, "order"> & { order?: number } = { ...dr }
    delete d.order
    const p = periodOf(d.entryDate)
    counters[p] = (counters[p] ?? 0) + 1
    return {
      ...d,
      entryNo: `JV/${p.replace("-", "/")}/${String(counters[p]).padStart(4, "0")}`,
      status: reversedIds.has(d.id) ? "reversed" : "posted",
      reversedById: drafts.find((x) => x.reversalOfId === d.id)?.id,
    }
  })
  cache = { db, result }
  return result
}

/** Revaluasi per akun + party + mata uang (PRD 10.3). */
export function computeRevaluation(db: DB, entries: Pick<JournalEntry, "entryDate" | "lines">[], date: string) {
  const fxAccounts = new Set(db.accounts.filter((a) => a.isMonetaryFx).map((a) => a.code))
  const groups = new Map<string, { accountCode: string; partyType?: JournalLine["partyType"]; partyId?: string; currency: Currency; orig: Decimal; usd: Decimal }>()
  for (const e of entries) {
    if (e.entryDate > date) continue
    for (const l of e.lines) {
      if (!fxAccounts.has(l.accountCode) || l.currency === "USD") continue
      const key = `${l.accountCode}|${l.partyId ?? ""}|${l.currency}`
      const g = groups.get(key) ?? { accountCode: l.accountCode, partyType: l.partyType, partyId: l.partyId, currency: l.currency, orig: new Decimal(0), usd: new Decimal(0) }
      g.orig = g.orig.plus(D(l.amountOrig))
      g.usd = g.usd.plus(lineNet(l))
      groups.set(key, g)
    }
  }
  const lines: JournalLine[] = []
  const details: NonNullable<DB["revaluations"][0]["details"]> = []
  for (const g of groups.values()) {
    const rt = getRateToUsd(db, g.currency, date)
    const target = D(m2(g.orig.times(D(rt))))
    const diff = target.minus(g.usd)
    if (diff.isZero()) continue
    const partyLabel = g.partyType === "person" ? displayName(db, g.partyId) : g.partyType === "vendor" ? db.vendors.find((v) => v.id === g.partyId)?.name ?? "" : g.partyType === "travel" ? db.travels.find((t) => t.id === g.partyId)?.code ?? "" : "—"
    details.push({ accountCode: g.accountCode, partyLabel, currency: g.currency, balanceOrig: m2(g.orig), bookedUsd: m2(g.usd), rate: rt, targetUsd: m2(target), diffUsd: m2(diff) })
    lines.push(usdLine(g.accountCode, g.currency, diff, { partyType: g.partyType, partyId: g.partyId, description: "Revaluasi" }, new Decimal(0), rt))
    lines.push(usdLine("7-2000", "USD", diff.negated(), { description: `Revaluasi ${g.accountCode} ${partyLabel}` }))
  }
  return { lines, details }
}

// ---------------- Pembacaan saldo ----------------
export interface BalanceFilter {
  from?: string
  to?: string
  partyId?: string
  kloterId?: string
}

export function accountBalance(entries: JournalEntry[], code: string | ((code: string) => boolean), f: BalanceFilter = {}) {
  const match = typeof code === "string" ? (c: string) => c === code : code
  let usd = new Decimal(0)
  const orig: Partial<Record<Currency, Decimal>> = {}
  for (const e of entries) {
    if (f.from && e.entryDate < f.from) continue
    if (f.to && e.entryDate > f.to) continue
    for (const l of e.lines) {
      if (!match(l.accountCode)) continue
      if (f.partyId && l.partyId !== f.partyId) continue
      if (f.kloterId && l.kloterId !== f.kloterId) continue
      usd = usd.plus(lineNet(l))
      orig[l.currency] = (orig[l.currency] ?? new Decimal(0)).plus(D(l.amountOrig))
    }
  }
  return { usd, orig }
}

/** Ringkasan Laba Rugi (R-01) untuk rentang tanggal. Nilai positif = laba. */
export function profitAndLoss(db: DB, entries: JournalEntry[], from: string, to: string) {
  const rows = db.accounts
    .filter((a) => !a.isHeader && ["revenue", "cogs", "expense", "other"].includes(a.accountClass))
    .map((a) => ({ account: a, amount: accountBalance(entries, a.code, { from, to }).usd.negated() }))
  const total = (cls: string) => rows.filter((r) => r.account.accountClass === cls).reduce((s, r) => s.plus(r.amount), new Decimal(0))
  const revenue = total("revenue")
  const cogs = total("cogs").negated()
  const opex = total("expense").negated()
  const other = total("other")
  const gross = revenue.minus(cogs)
  const operating = gross.minus(opex)
  const net = operating.plus(other)
  return { rows, revenue, cogs, opex, other, gross, operating, net }
}

export function currentYearProfit(db: DB, entries: JournalEntry[], asOf: string) {
  return profitAndLoss(db, entries, asOf.slice(0, 4) + "-01-01", asOf).net
}

export { monthEnd }
