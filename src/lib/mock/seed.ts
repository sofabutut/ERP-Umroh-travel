// Data demo untuk frontend (stub sebelum backend). Struktur mengikuti PRD Bab 11.
// Hari ini (demo) = 2026-11-13.
import Decimal from "decimal.js"
import type {
  Account,
  DB,
  Expense,
  ExpenseCategory,
  ExpenseStatus,
  ExchangeRate,
  FiscalPeriod,
  HonorPayment,
  Kloter,
  KloterItem,
  MuthowifAssignment,
  Person,
  PicAssignment,
  PicGroup,
  PicPosition,
  TransferType,
  User,
  WalletTransfer,
} from "../types"
import { addDays, toISO } from "../dates"
import { defaultPositionForCity, picAccountName } from "../positions"

export const TODAY = "2026-11-13"
export const DB_VERSION = 10

// "empty" = mulai bersih: semua transaksi kosong sehingga saldo setiap akun = 0,
//           data master (COA, user, travel, vendor, PIC/muthowif, kategori, paket, kurs) tetap ada
//           supaya bisa input transaksi manual.
// "demo"  = data contoh lengkap (kloter, transfer, pengeluaran, honor, dll).
// Ganti nilai ini lalu klik "Reset data demo" (atau naikkan DB_VERSION) untuk berpindah mode.
export const SEED_MODE: "empty" | "demo" = "empty"

/** Tanggal "hari ini" aplikasi. Mode empty = tanggal komputer (lokal); mode demo = tetap 13 Nov 2026 agar data contoh konsisten.
 *  PENTING: panggil hanya di useEffect / event handler, jangan saat render (Next.js menolak `new Date()` saat prerender). */
export function currentToday(): string {
  return SEED_MODE === "empty" ? toISO(new Date()) : TODAY
}

// ---------- Chart of Accounts (PRD 9.2) ----------
type A = [string, string, Account["accountClass"], Account["normalBalance"], string, Account["partyType"]?, boolean?]
const coa: A[] = [
  ["1-0000", "ASET", "asset", null, ""],
  ["1-1100", "Bank USD", "asset", "debit", "USD"],
  ["1-1200", "Kas IDR (Kas Kecil Kantor)", "asset", "debit", "IDR", undefined, true],
  ["1-1300", "Kas SAR Kantor", "asset", "debit", "SAR", undefined, true],
  ["1-1390", "Dana Lapangan Belum Ditandai Rekening", "asset", "debit", "SAR"],
  ["1-1400", "Uang Muka PIC", "asset", "debit", "SAR", "person", true],
  ["1-1410", "Uang Muka Muthowif", "asset", "debit", "SAR", "person", true],
  ["1-1420", "Kelebihan Bayar Honor", "asset", "debit", "SAR", "person", true],
  ["1-1500", "Piutang Travel", "asset", "debit", "USD", "travel"],
  ["1-1600", "Uang Muka Vendor", "asset", "debit", "SAR,USD", "vendor", true],
  ["1-1700", "Biaya Kloter Dalam Proses", "asset", "debit", "USD,SAR"],
  ["1-2100", "Peralatan Kantor", "asset", "debit", "IDR"],
  ["1-2900", "Akumulasi Penyusutan", "asset", "credit", "IDR"],
  ["2-0000", "KEWAJIBAN", "liability", null, ""],
  ["2-1100", "Hutang Vendor", "liability", "credit", "SAR,USD", "vendor", true],
  ["2-1200", "Deposit Travel", "liability", "credit", "USD", "travel"],
  ["2-1300", "Pendapatan Diterima di Muka", "liability", "credit", "USD", "travel"],
  ["2-1400", "Hutang Reimburse PIC/Muthowif", "liability", "credit", "SAR", "person", true],
  ["2-1500", "Hutang Gaji", "liability", "credit", "IDR,SAR", "person", true],
  ["3-0000", "EKUITAS", "equity", null, ""],
  ["3-1000", "Modal Disetor", "equity", "credit", "USD"],
  ["3-2000", "Laba Ditahan", "equity", "credit", "USD"],
  ["3-3000", "Laba Tahun Berjalan", "equity", "credit", "USD"],
  ["3-9000", "Saldo Awal (Opening Balance)", "equity", "credit", "USD"],
  ["4-0000", "PENDAPATAN", "revenue", null, ""],
  ["4-1000", "Pendapatan Paket Full Handling", "revenue", "credit", "USD"],
  ["4-2000", "Pendapatan Hotel", "revenue", "credit", "USD"],
  ["4-3000", "Pendapatan Visa", "revenue", "credit", "USD"],
  ["4-4000", "Pendapatan Kereta Haramain", "revenue", "credit", "USD"],
  ["4-5000", "Pendapatan Transportasi", "revenue", "credit", "USD"],
  ["4-6000", "Pendapatan Handling Bandara", "revenue", "credit", "USD"],
  ["4-7000", "Pendapatan Catering (Nasi Box & Al-Baik)", "revenue", "credit", "USD"],
  ["4-9000", "Pendapatan Layanan Lain", "revenue", "credit", "USD"],
  ["4-9900", "Potongan / Credit Note", "revenue", "debit", "USD"],
  ["5-0000", "HPP KLOTER", "cogs", null, ""],
  ["5-1000", "HPP Hotel", "cogs", "debit", "SAR,USD"],
  ["5-2000", "HPP Bus & Transportasi", "cogs", "debit", "SAR,USD"],
  ["5-3000", "HPP Makan & Catering", "cogs", "debit", "SAR"],
  ["5-3100", "HPP Snack & Air", "cogs", "debit", "SAR"],
  ["5-4000", "HPP Visa", "cogs", "debit", "USD,SAR"],
  ["5-5000", "HPP Kereta Haramain", "cogs", "debit", "SAR"],
  ["5-6000", "HPP Ziarah & Tiket Masuk", "cogs", "debit", "SAR"],
  ["5-7000", "HPP Honor Muthowif", "cogs", "debit", "SAR"],
  ["5-7100", "HPP Honor PIC", "cogs", "debit", "SAR"],
  ["5-7200", "HPP Dana Operasional Muthowif (belum dilaporkan)", "cogs", "debit", "SAR"],
  ["5-8000", "HPP Handling Bandara & Bagasi", "cogs", "debit", "SAR"],
  ["5-8100", "HPP Tips & Uang Lapangan", "cogs", "debit", "SAR"],
  ["5-9000", "HPP Lain-lain Lapangan", "cogs", "debit", "SAR"],
  ["6-0000", "BEBAN OPERASIONAL", "expense", null, ""],
  ["6-1000", "Beban Gaji Karyawan Indonesia", "expense", "debit", "IDR"],
  ["6-1100", "Beban Gaji Staf Saudi (non-PIC)", "expense", "debit", "SAR"],
  ["6-2000", "Beban Sewa Kantor", "expense", "debit", "IDR"],
  ["6-2100", "Beban Listrik, Air & Internet", "expense", "debit", "IDR"],
  ["6-3000", "Beban Marketing & Entertain", "expense", "debit", "IDR"],
  ["6-4000", "Beban Perjalanan Dinas", "expense", "debit", "IDR"],
  ["6-5000", "Beban ATK & Perlengkapan", "expense", "debit", "IDR"],
  ["6-6000", "Beban Penyusutan", "expense", "debit", "IDR"],
  ["6-9000", "Beban Operasional Lain", "expense", "debit", "IDR"],
  ["7-0000", "PENDAPATAN / BEBAN LAIN", "other", null, ""],
  ["7-1000", "Laba/Rugi Selisih Kurs Terealisasi", "other", null, "USD"],
  ["7-2000", "Laba/Rugi Selisih Kurs Revaluasi", "other", null, "USD"],
  ["7-3000", "Beban Administrasi Bank", "other", "debit", "USD"],
  ["7-3100", "Selisih Pembulatan", "other", null, "USD"],
  ["7-4000", "Pendapatan Lain-lain", "other", "credit", "USD"],
]

const accounts: Account[] = coa.map(([code, name, cls, normal, cur, party, fx]) => ({
  code,
  name,
  accountClass: cls,
  normalBalance: normal,
  isHeader: code.endsWith("-0000"),
  parentCode: code.endsWith("-0000") ? undefined : code[0] + "-0000",
  partyType: party,
  allowedCurrencies: (cur ? cur.split(",") : []) as Account["allowedCurrencies"],
  isMonetaryFx: Boolean(fx),
  isActive: true,
  isVirtual: code === "3-3000",
}))

// ---------- Kategori (PRD 9.3) ----------
const cat = (
  id: string,
  code: string,
  name: string,
  accountCode: string,
  allowedFor: ExpenseCategory["allowedFor"],
  sortOrder: number,
  systemKey?: ExpenseCategory["systemKey"],
): ExpenseCategory => ({ id, code, name, accountCode, allowedFor, sortOrder, isSystem: Boolean(systemKey), systemKey, isActive: true })

/** v1.8: kategori pengeluaran PIC per kelompok posisi. Satu akun HPP per kelompok (keputusan 5e-B):
 *  Airport → 5-8000, Hotel → 5-1000, Snack → 5-3100, Catering → 5-3000. "Lain-lain" wajib keterangan ≥ 10 karakter. */
const PIC_CATEGORY_DEFS: [PicGroup, string, string, [string, string, boolean?][]][] = [
  ["airport", "APT", "5-8000", [
    ["fee", "Fee PIC"], ["porter", "Porter"], ["zamzam", "Zam-zam"], ["mandub", "Mandub"], ["security", "Security"], ["nimbang", "Nimbang"], ["welcome", "Welcome Package"], ["other", "Lain-lain", true],
  ]],
  ["hotel", "HTP", "5-1000", [
    ["fee", "Fee PIC"], ["welcome", "Welcome Package Kamar Hotel"], ["other", "Lain-lain", true],
  ]],
  ["snack", "SNP", "5-3100", [
    ["ziarah", "Snack Ziarah"], ["taif", "Snack Ziarah Taif"], ["antarkota", "Snack Perjalanan Antar Kota"], ["pulang", "Snack Kepulangan"], ["other", "Lain-lain", true],
  ]],
  ["catering", "CTP", "5-3000", [
    ["reg", "Nasi Box Regular"], ["prem", "Nasi Box Premium"], ["albaik", "Al-Baik"], ["other", "Lain-lain", true],
  ]],
]
export function picCategories(): ExpenseCategory[] {
  const out: ExpenseCategory[] = []
  PIC_CATEGORY_DEFS.forEach(([group, prefix, account, items], gi) =>
    items.forEach(([key, name, note], i) =>
      out.push({ ...cat(`c-${group}-${key}`, `${prefix}-${String(i + 1).padStart(2, "0")}`, name, account, ["pic"], 20 + gi * 20 + i), picGroup: group, requiresNote: note || undefined }),
    ),
  )
  return out
}

const categories: ExpenseCategory[] = [
  // Kategori umum (muthowif & kantor). v1.8: PIC tidak lagi memakai kategori ini — lihat picCategories().
  cat("c-hotel", "HTL", "Hotel", "5-1000", ["office"], 1),
  cat("c-bus", "BUS", "Bus / Transportasi", "5-2000", ["office"], 2),
  cat("c-meal", "MKN", "Makan / Catering", "5-3000", ["muthowif", "office"], 3),
  cat("c-snack", "SNK", "Snack & Air", "5-3100", ["muthowif"], 4),
  cat("c-visa", "VSA", "Visa", "5-4000", ["office"], 5),
  cat("c-train", "KRT", "Tiket Kereta Haramain", "5-5000", ["office"], 6),
  cat("c-ziarah", "ZRH", "Ziarah & Tiket Masuk", "5-6000", ["muthowif"], 7),
  cat("c-airport", "BDR", "Handling Bandara & Bagasi", "5-8000", [], 8),
  cat("c-tips", "TIP", "Tips & Uang Lapangan", "5-8100", ["muthowif"], 9),
  cat("c-other", "LAP", "Lain-lain Lapangan", "5-9000", ["muthowif", "office"], 10),
  ...picCategories(),
  cat("c-hon-m", "HNM", "Honor Muthowif", "5-7000", [], 90, "HONOR_MUTHOWIF"),
  cat("c-hon-p", "HNP", "Honor PIC", "5-7100", [], 91, "HONOR_PIC"),
  cat("c-ops-m", "OPM", "Dana ke Muthowif", "5-7200", [], 92, "OPS_MUTHOWIF"),
]

// ---------- Kurs BI (PRD 10.1) ----------
function buildRates(): ExchangeRate[] {
  const out: ExchangeRate[] = []
  let d = "2026-08-20"
  let i = 0
  while (d <= "2026-11-12") {
    const day = new Date(d + "T00:00:00Z").getUTCDay()
    if (day !== 0 && day !== 6) {
      const usd = new Decimal(16220).plus(new Decimal(Math.round(Math.sin(i / 5) * 6500)).div(100))
      const sar = usd.div(3.75).times(new Decimal(1).plus(new Decimal(Math.round(Math.sin(i / 7) * 4)).div(10000)))
      out.push({ rateDate: d, usdIdr: usd.toFixed(2), sarIdr: sar.toDecimalPlaces(2).toFixed(2), source: "BI" })
      i++
    }
    d = addDays(d, 1)
  }
  return out
}

// ---------- Penomoran ----------
const seq: Record<string, number> = {}
function doc(type: string, date: string) {
  const period = type === "KLT" ? date.slice(0, 4) : date.slice(0, 7)
  const key = `${type}:${period}`
  seq[key] = (seq[key] ?? 0) + 1
  const n = String(seq[key]).padStart(4, "0")
  if (type === "KLT") return `KLT-${period}-${n}`
  return `${type}/${period.replace("-", "/")}/${n}`
}

// ---------- Master ----------
const cities = [
  { id: "city-med", code: "MED", name: "Madinah", sortOrder: 1, isActive: true },
  { id: "city-mak", code: "MAK", name: "Makkah", sortOrder: 2, isActive: true },
  { id: "city-jed", code: "JED", name: "Jeddah", sortOrder: 3, isActive: true },
]

const travels = [
  { id: "t-alh", code: "ALH", name: "Al-Hijrah Tour & Travel", contactName: "H. Mahmud", phone: "6281234500011", email: "ops@alhijrah.co.id", address: "Jakarta Timur", creditLimitUsd: "0.00", hasSpecialContract: true, isActive: true },
  { id: "t-bar", code: "BRK", name: "Barokah Wisata Utama", contactName: "Ibu Nur", phone: "6281234500022", email: "admin@barokahwisata.id", address: "Bekasi", creditLimitUsd: "0.00", hasSpecialContract: false, isActive: true },
  { id: "t-safa", code: "SFA", name: "Safa Marwa Travel", contactName: "Pak Arif", phone: "6281234500033", email: "safamarwa@gmail.com", address: "Bandung", creditLimitUsd: "0.00", hasSpecialContract: false, isActive: true },
  { id: "t-nur", code: "NRT", name: "Nur Ramadhan Tour", contactName: "Pak Hilman", phone: "6281234500044", email: "nurramadhan@tour.id", address: "Surabaya", creditLimitUsd: "0.00", hasSpecialContract: false, isActive: true },
  { id: "t-amn", code: "AMN", name: "Amanah Haramain", contactName: "Bu Laila", phone: "6281234500055", address: "Depok", creditLimitUsd: "0.00", hasSpecialContract: false, isActive: true },
  { id: "t-mdn", code: "MDN", name: "Madani Umrah", contactName: "Pak Fikri", phone: "6281234500066", address: "Bogor", creditLimitUsd: "0.00", hasSpecialContract: false, isActive: true },
]

/** v1.7: 9 akun PIC demo — satu akun = satu posisi tetap (nama akun = nama depan + posisi, mis. "Rijal Snack Makkah"). */
export const PIC_ACCOUNTS: { id: string; userId: string; fullName: string; position: PicPosition; cityId: string; whatsapp: string }[] = [
  { id: "p-ridwan", userId: "u-ridwan", fullName: "Ridwan Kamil Hasan", position: "jed_airport_hajj", cityId: "city-jed", whatsapp: "966503334455" },
  { id: "p-fikri", userId: "u-fikri", fullName: "Fikri Ramadhan", position: "jed_airport_t1", cityId: "city-jed", whatsapp: "966503334466" },
  { id: "p-hamzah", userId: "u-hamzah", fullName: "Hamzah Nurdin", position: "jed_catering", cityId: "city-jed", whatsapp: "966503334477" },
  { id: "p-yusuf", userId: "u-yusuf", fullName: "Yusuf Hidayat", position: "mak_hotel", cityId: "city-mak", whatsapp: "966502223344" },
  { id: "p-rijal", userId: "u-rijal", fullName: "Rijal Firmansyah", position: "mak_snack", cityId: "city-mak", whatsapp: "966502223355" },
  { id: "p-ahmad", userId: "u-ahmad", fullName: "Ahmad Fauzi", position: "med_hotel", cityId: "city-med", whatsapp: "966501112233" },
  { id: "p-salman", userId: "u-salman", fullName: "Salman Alfarisi", position: "med_airport", cityId: "city-med", whatsapp: "966501112244" },
  { id: "p-umar", userId: "u-umar", fullName: "Umar Faruq", position: "med_snack", cityId: "city-med", whatsapp: "966501112255" },
  { id: "p-bilal", userId: "u-bilal", fullName: "Bilal Ramdani", position: "med_catering", cityId: "city-med", whatsapp: "966501112266" },
]
const picPersons = (): Person[] => PIC_ACCOUNTS.map((a) => ({ id: a.id, fullName: a.fullName, personType: "pic", whatsapp: a.whatsapp, defaultCityId: a.cityId, picPosition: a.position, employmentStatus: "employee", isActive: true }))
const picUsers = (): User[] => PIC_ACCOUNTS.map((a) => ({ id: a.userId, name: picAccountName(a.fullName, a.position), loginPhone: a.whatsapp, roles: ["pic"], personId: a.id, isActive: true, mustChangePassword: false }))

const persons: Person[] = [
  ...picPersons(),
  { id: "p-hasan", fullName: "Ust. Hasan Basri", personType: "muthowif" as const, whatsapp: "966504445566", employmentStatus: "freelance" as const, isActive: true },
  { id: "p-fauzan", fullName: "Ust. Fauzan Akbar", personType: "muthowif" as const, whatsapp: "966505556677", employmentStatus: "freelance" as const, isActive: true },
  { id: "p-ilham", fullName: "Ust. Ilham Maulana", personType: "muthowif" as const, whatsapp: "6281298765432", employmentStatus: "freelance" as const, isActive: true },
  { id: "p-siti", fullName: "Siti Rahmawati", personType: "staff_id" as const, whatsapp: "6281311110001", employmentStatus: "employee" as const, isActive: true },
  { id: "p-rina", fullName: "Rina Oktaviani", personType: "staff_id" as const, whatsapp: "6281311110002", employmentStatus: "employee" as const, isActive: true },
]

const users = [
  { id: "u-owner", name: "H. Abdullah Syukri", email: "owner@4brothers.id", roles: ["owner", "director"] as DB["users"][0]["roles"], isActive: true, mustChangePassword: false },
  { id: "u-dirut", name: "Bambang Sutrisno", email: "dirut@4brothers.id", roles: ["director"] as DB["users"][0]["roles"], isActive: true, mustChangePassword: false },
  { id: "u-siti", name: "Siti Rahmawati", email: "siti@4brothers.id", roles: ["finance"] as DB["users"][0]["roles"], personId: "p-siti", isActive: true, mustChangePassword: false },
  { id: "u-rina", name: "Rina Oktaviani", email: "rina@4brothers.id", roles: ["finance"] as DB["users"][0]["roles"], personId: "p-rina", isActive: true, mustChangePassword: false },
  ...picUsers(),
  { id: "u-hasan", name: "Ust. Hasan Basri", loginPhone: "966504445566", roles: ["muthowif"] as DB["users"][0]["roles"], personId: "p-hasan", isActive: true, mustChangePassword: false },
  { id: "u-fauzan", name: "Ust. Fauzan Akbar", loginPhone: "966505556677", roles: ["muthowif"] as DB["users"][0]["roles"], personId: "p-fauzan", isActive: true, mustChangePassword: false },
  { id: "u-ilham", name: "Ust. Ilham Maulana", loginPhone: "6281298765432", roles: ["muthowif"] as DB["users"][0]["roles"], personId: "p-ilham", isActive: true, mustChangePassword: true },
]

const vendors = [
  { id: "v-eiman", name: "Hotel Dar Al Eiman", vendorType: "hotel" as const, cityId: "city-mak", contactName: "Mr. Faisal", phone: "966125550101", defaultCurrency: "SAR" as const, isActive: true },
  { id: "v-taiba", name: "Taiba Front Hotel", vendorType: "hotel" as const, cityId: "city-med", contactName: "Mr. Saleh", phone: "966148880202", defaultCurrency: "SAR" as const, isActive: true },
  { id: "v-saptco", name: "Rawahel Transport", vendorType: "bus" as const, contactName: "Mr. Omar", phone: "966126660303", defaultCurrency: "SAR" as const, isActive: true },
  { id: "v-visa", name: "Muassasah Visa Services", vendorType: "visa" as const, contactName: "Mr. Khalid", defaultCurrency: "USD" as const, isActive: true },
  { id: "v-catering", name: "Al Baik Catering", vendorType: "catering" as const, cityId: "city-mak", defaultCurrency: "SAR" as const, isActive: true },
  { id: "v-haramain", name: "Haramain High Speed Rail", vendorType: "train" as const, defaultCurrency: "SAR" as const, isActive: true },
]

// v1.8: item penjualan baru (menggantikan paket lama). Mata uang & dasar qty bisa diubah di master.
export const SALES_ITEMS = [
  { id: "pk-fh-reg", code: "FHR", name: "Full Handling Regular", packageType: "full" as const, defaultCurrency: "USD" as const, qtyBasis: "pax" as const, revenueAccountCode: "4-1000", isActive: true },
  { id: "pk-fh-prem", code: "FHP", name: "Full Handling Premium", packageType: "full" as const, defaultCurrency: "USD" as const, qtyBasis: "pax" as const, revenueAccountCode: "4-1000", isActive: true },
  { id: "pk-hb-arr", code: "HBK", name: "Handling Bandara Kedatangan", packageType: "item" as const, defaultCurrency: "USD" as const, qtyBasis: "pax" as const, revenueAccountCode: "4-6000", isActive: true },
  { id: "pk-hb-ret", code: "HBP", name: "Handling Bandara Kepulangan", packageType: "item" as const, defaultCurrency: "USD" as const, qtyBasis: "pax" as const, revenueAccountCode: "4-6000", isActive: true },
  { id: "pk-nasibox", code: "NBX", name: "Nasi Box", packageType: "item" as const, defaultCurrency: "SAR" as const, qtyBasis: "manual" as const, revenueAccountCode: "4-7000", isActive: true },
  { id: "pk-albaik", code: "ABK", name: "Al-Baik", packageType: "item" as const, defaultCurrency: "SAR" as const, qtyBasis: "manual" as const, revenueAccountCode: "4-7000", isActive: true },
]
const packages = SALES_ITEMS

/** Harga default diisi Finance di Master › Paket & harga (belum ada angka resmi). */
const packagePrices: DB["packagePrices"] = []

/** v1.8: honor PIC dihapus; honor muthowif = sisa dana operasional (tarif harian tidak dipakai sejak v1.5). */
const honorRates: DB["honorRates"] = []

// ---------- Kloter ----------
const kloters: Kloter[] = []
const kloterItems: KloterItem[] = []
const picAssignments: PicAssignment[] = []
const muthowifAssignments: MuthowifAssignment[] = []
const kloterHistory: DB["kloterHistory"] = []

function kloter(
  key: string,
  travelId: string,
  label: string,
  arrival: string,
  ret: string,
  pax: number,
  status: Kloter["status"],
  items: [string, string][],
  createdOn: string,
  extra: Partial<Kloter> = {},
) {
  const id = `k-${key}`
  const code = doc("KLT", createdOn)
  kloters.push({ id, code, label, travelId, arrivalDate: arrival, arrivalTime: "14:30", returnDate: ret, returnTime: "22:15", sarPerUsd: "3.75", pax, status, statusChangedAt: createdOn + "T09:00:00Z", ...extra })
  items.forEach(([pkg, price], i) => {
    const p = packages.find((x) => x.id === pkg)!
    const cur = p.defaultCurrency
    const qty = p.qtyBasis === "pax" ? String(pax) + ".00" : String(pax * 2) + ".00"
    const fx = cur === "SAR" ? "3.75" : "1.00"
    kloterItems.push({ id: `${id}-i${i + 1}`, kloterId: id, lineNo: i + 1, packageId: pkg, description: p.name, qty, currency: cur, unitPrice: price, fxRate: fx, unitPriceUsd: new Decimal(price).div(fx).toDecimalPlaces(6).toFixed(6), revenueAccountCode: p.revenueAccountCode })
  })
  const chain: Kloter["status"][] = ["draft", "confirmed", "departed", "returned", "settled", "closed"]
  const dates: Record<string, string> = { draft: createdOn, confirmed: addDays(createdOn, 3), departed: arrival, returned: ret, settled: addDays(ret, 5), closed: addDays(ret, 7) }
  if (status === "cancelled") {
    kloterHistory.push({ id: `${id}-h0`, kloterId: id, from: null, to: "draft", at: createdOn + "T09:00:00Z", by: "Siti Rahmawati" })
    kloterHistory.push({ id: `${id}-h1`, kloterId: id, from: "draft", to: "confirmed", at: addDays(createdOn, 3) + "T09:00:00Z", by: "Siti Rahmawati" })
    kloterHistory.push({ id: `${id}-h2`, kloterId: id, from: "confirmed", to: "cancelled", at: (extra.statusChangedAt ?? addDays(createdOn, 10) + "T09:00:00Z"), by: "Siti Rahmawati", reason: extra.cancelReason })
    return id
  }
  const upto = chain.indexOf(status)
  for (let i = 0; i <= upto; i++) {
    const auto = chain[i] === "departed" || chain[i] === "returned" || chain[i] === "settled"
    kloterHistory.push({ id: `${id}-h${i}`, kloterId: id, from: i === 0 ? null : chain[i - 1], to: chain[i], at: dates[chain[i]] + (auto ? "T21:30:00Z" : "T09:00:00Z"), by: auto ? "Sistem" : "Siti Rahmawati" })
  }
  kloters[kloters.length - 1].statusChangedAt = dates[status] + "T09:00:00Z"
  return id
}

function pic(kloterId: string, cityId: string, personId: string, start: string, end: string) {
  const position = persons.find((p) => p.id === personId)?.picPosition ?? defaultPositionForCity(cities.find((c) => c.id === cityId)?.code)
  const a: PicAssignment = { id: `pa-${kloterId}-${cityId}`, kloterId, position, cityId, personId, startDate: start, endDate: end }
  picAssignments.push(a)
  return a.id
}
function mth(kloterId: string, personId: string, start: string, end: string) {
  const a: MuthowifAssignment = {
    id: `ma-${kloterId}-${personId}`,
    kloterId,
    personId,
    startDate: start,
    arrival: { time: "08:40", flightNo: "SV 817", airline: "Saudia" },
    endDate: end,
    departure: { time: "22:15", flightNo: "SV 818", airline: "Saudia" },
  }
  muthowifAssignments.push(a)
  return a.id
}

const K38 = kloter("38", "t-alh", "Al-Hijrah 5 Okt", "2026-10-05", "2026-10-14", 40, "closed", [["pk-fh-reg", "1100.00"]], "2026-09-02")
const K39 = kloter("39", "t-nur", "Nur Ramadhan 12 Okt", "2026-10-12", "2026-10-21", 30, "cancelled", [["pk-fh-reg", "1150.00"]], "2026-09-08", { cancelReason: "Travel membatalkan karena kuota tiket pesawat tidak tersedia", statusChangedAt: "2026-10-02T09:00:00Z" })
const K40 = kloter("40", "t-bar", "Barokah 20 Okt", "2026-10-20", "2026-10-29", 35, "settled", [["pk-fh-reg", "1150.00"]], "2026-09-15")
const K41 = kloter("41", "t-alh", "Al-Hijrah 1 Nov", "2026-11-01", "2026-11-10", 42, "returned", [["pk-fh-reg", "1100.00"]], "2026-09-28", { settlementDueDate: "2026-11-17" })
const K42 = kloter("42", "t-alh", "Al-Hijrah 8 Nov", "2026-11-08", "2026-11-19", 45, "departed", [["pk-fh-reg", "1100.00"]], "2026-10-06")
const K43 = kloter("43", "t-safa", "Safa Marwa 12 Nov", "2026-11-12", "2026-11-22", 28, "departed", [["pk-hb-arr", "45.00"], ["pk-hb-ret", "45.00"], ["pk-nasibox", "25.00"], ["pk-albaik", "30.00"]], "2026-10-12")
const K44 = kloter("44", "t-alh", "Al-Hijrah 25 Nov", "2026-11-25", "2026-12-06", 50, "confirmed", [["pk-fh-reg", "1100.00"]], "2026-10-20")
const K45 = kloter("45", "t-bar", "Barokah 10 Des", "2026-12-10", "2026-12-20", 38, "draft", [["pk-fh-reg", "1150.00"]], "2026-11-09")

pic(K38, "city-med", "p-ahmad", "2026-10-05", "2026-10-08")
pic(K38, "city-mak", "p-yusuf", "2026-10-08", "2026-10-13")
pic(K38, "city-jed", "p-ridwan", "2026-10-13", "2026-10-14")
mth(K38, "p-hasan", "2026-10-05", "2026-10-14")
pic(K39, "city-med", "p-ahmad", "2026-10-12", "2026-10-15")
pic(K39, "city-mak", "p-yusuf", "2026-10-15", "2026-10-20")
mth(K39, "p-ilham", "2026-10-12", "2026-10-21")
pic(K40, "city-med", "p-ahmad", "2026-10-20", "2026-10-23")
pic(K40, "city-mak", "p-yusuf", "2026-10-23", "2026-10-28")
pic(K40, "city-jed", "p-ridwan", "2026-10-28", "2026-10-29")
mth(K40, "p-fauzan", "2026-10-20", "2026-10-29")
pic(K41, "city-med", "p-ahmad", "2026-11-01", "2026-11-04")
pic(K41, "city-mak", "p-yusuf", "2026-11-04", "2026-11-09")
pic(K41, "city-jed", "p-ridwan", "2026-11-09", "2026-11-10")
mth(K41, "p-hasan", "2026-11-01", "2026-11-10")
mth(K41, "p-ilham", "2026-11-01", "2026-11-10")
pic(K42, "city-med", "p-ahmad", "2026-11-08", "2026-11-11")
pic(K42, "city-mak", "p-yusuf", "2026-11-11", "2026-11-17")
pic(K42, "city-jed", "p-ridwan", "2026-11-17", "2026-11-19")
mth(K42, "p-fauzan", "2026-11-08", "2026-11-19")
pic(K43, "city-med", "p-ahmad", "2026-11-12", "2026-11-15")
pic(K43, "city-mak", "p-yusuf", "2026-11-15", "2026-11-20")
pic(K43, "city-jed", "p-ridwan", "2026-11-20", "2026-11-22")
mth(K43, "p-ilham", "2026-11-12", "2026-11-22")
pic(K44, "city-med", "p-ahmad", "2026-11-25", "2026-11-28")
pic(K44, "city-mak", "p-yusuf", "2026-11-28", "2026-12-04")
pic(K44, "city-jed", "p-ridwan", "2026-12-04", "2026-12-06")
mth(K44, "p-hasan", "2026-11-25", "2026-12-06")
pic(K45, "city-med", "p-ahmad", "2026-12-10", "2026-12-13")

// ---------- Dompet ----------
const wallets = persons.filter((p) => p.personType === "pic" || p.personType === "muthowif").map((p) => ({ id: `w-${p.id.slice(2)}`, personId: p.id, isActive: true }))
const W = (personKey: string) => `w-${personKey}`

// ---------- Transfer ----------
const transfers: WalletTransfer[] = []
function trf(
  type: TransferType,
  from: string | null,
  to: string | null,
  amount: string,
  date: string,
  status: WalletTransfer["status"],
  opts: Partial<WalletTransfer> = {},
) {
  const docNo = doc("TRF", date)
  transfers.push({
    id: `trf-${transfers.length + 1}`,
    docNo,
    transferType: type,
    fromWalletId: from,
    toWalletId: to,
    amountSar: amount,
    status,
    requestedAt: date + "T07:00:00Z",
    requestedBy: from === null ? "Siti Rahmawati" : "",
    respondedAt: status === "pending" ? undefined : addDays(date, status === "confirmed" ? 1 : 0) + "T10:00:00Z",
    ...opts,
  })
}
trf("office_to_pic", null, W("ahmad"), "35000.00", "2026-09-25", "confirmed", { note: "Dana operasional KLT-2026-0001" })
trf("office_to_pic", null, W("yusuf"), "45000.00", "2026-09-25", "confirmed", { note: "Dana operasional Makkah" })
trf("office_to_pic", null, W("ridwan"), "5000.00", "2026-09-25", "confirmed")
trf("pic_to_muthowif", W("ahmad"), W("hasan"), "3000.00", "2026-10-05", "confirmed", { kloterId: K38, note: "Uang lapangan muthowif" })
trf("office_to_pic", null, W("ahmad"), "30000.00", "2026-10-15", "confirmed")
trf("office_to_pic", null, W("yusuf"), "45000.00", "2026-10-15", "confirmed")
trf("office_to_pic", null, W("ridwan"), "4000.00", "2026-10-15", "confirmed")
trf("pic_to_muthowif", W("yusuf"), W("fauzan"), "2500.00", "2026-10-20", "confirmed", { kloterId: K40 })
trf("office_to_pic", null, W("ahmad"), "70000.00", "2026-11-02", "confirmed")
trf("office_to_pic", null, W("yusuf"), "40000.00", "2026-11-02", "confirmed")
trf("office_to_pic", null, W("ridwan"), "3000.00", "2026-11-02", "confirmed")
trf("pic_to_muthowif", W("ahmad"), W("hasan"), "3000.00", "2026-11-01", "confirmed", { kloterId: K41 })
trf("pic_to_muthowif", W("yusuf"), W("ilham"), "2000.00", "2026-11-03", "confirmed", { kloterId: K41 })
trf("pic_to_office", W("ridwan"), null, "1000.00", "2026-11-05", "pending", { note: "Kembalikan sisa ke kantor" })
trf("pic_to_muthowif", W("ahmad"), W("fauzan"), "3000.00", "2026-11-08", "confirmed", { kloterId: K42 })
trf("pic_to_pic", W("yusuf"), W("ridwan"), "2000.00", "2026-11-09", "confirmed", { note: "Talangan Jeddah" })
trf("pic_to_muthowif", W("yusuf"), W("fauzan"), "1500.00", "2026-11-12", "pending", { kloterId: K42, note: "Tambahan uang snack" })
trf("pic_to_muthowif", W("ahmad"), W("ilham"), "2000.00", "2026-11-12", "rejected", { kloterId: K43, rejectReason: "Nominal tidak sesuai, uang yang diterima hanya 1.800" })
trf("pic_to_muthowif", W("ahmad"), W("ilham"), "1800.00", "2026-11-12", "confirmed", { kloterId: K43 })
trf("office_to_pic", null, W("ahmad"), "20000.00", "2026-11-12", "pending", { note: "Dana hotel Madinah KLT-2026-0006" })
for (const t of transfers) {
  // v1.9: tidak ada lagi transfer menunggu konfirmasi
  if (t.status === "pending") t.status = "cancelled"
  if (!t.requestedBy) {
    const w = wallets.find((x) => x.id === t.fromWalletId)
    t.requestedBy = persons.find((p) => p.id === w?.personId)?.fullName ?? ""
  }
  if (t.status === "confirmed" || t.status === "rejected") {
    const w = wallets.find((x) => x.id === t.toWalletId)
    t.respondedBy = w ? persons.find((p) => p.id === w.personId)?.fullName : "Rina Oktaviani"
  }
}

// ---------- Pengeluaran ----------
const expenses: Expense[] = []
const expenseReports: DB["expenseReports"] = []
const expenseEvents: DB["expenseEvents"] = []
const userOf: Record<string, string> = { ...Object.fromEntries(PIC_ACCOUNTS.map((a) => [a.id, a.userId])), "p-hasan": "u-hasan", "p-fauzan": "u-fauzan", "p-ilham": "u-ilham" }

function report(kloterId: string, personId: string, date: string) {
  const id = `rpt-${expenseReports.length + 1}`
  // v1.6: muthowif tidak memakai pembagian kedatangan/kepulangan
  const muth = persons.find((p) => p.id === personId)?.personType === "muthowif"
  expenseReports.push({ id, docNo: doc("RPT", date), kloterId, personId, phase: muth ? undefined : "arrival", submittedAt: date + "T15:00:00Z" })
  return id
}

function exp(
  kloterId: string,
  personKey: string,
  cityId: string,
  categoryId: string,
  date: string,
  amount: string,
  description: string,
  status: ExpenseStatus,
  opts: Partial<Expense> & { reportDate?: string; decidedOn?: string } = {},
) {
  const personId = `p-${personKey}`
  const id = `exp-${expenses.length + 1}`
  const { reportDate, decidedOn, ...rest } = opts
  const e: Expense = {
    id,
    docNo: doc("EXP", date),
    source: "app",
    walletId: W(personKey),
    personId,
    createdByUserId: userOf[personId],
    kloterId,
    cityId,
    reportPhase: persons.find((p) => p.id === personId)?.personType === "muthowif" ? undefined : "arrival",
    categoryId,
    expenseDate: date,
    amountSar: amount,
    description,
    hasReceipt: rest.hasReceipt ?? true,
    photoCount: rest.hasReceipt === false ? 0 : 1 + (expenses.length % 2),
    status,
    createdAt: date + "T12:00:00Z",
    ...rest,
  }
  if (status !== "draft" && status !== "cancelled") {
    e.reportId = expenseReports.find((r) => r.kloterId === kloterId && r.personId === personId && (!reportDate || r.submittedAt.startsWith(reportDate)))?.id
    if (!e.reportId) e.reportId = report(kloterId, personId, reportDate ?? addDays(date, 2))
  }
  if (["approved", "disallowed"].includes(status)) {
    e.decidedBy = "Siti Rahmawati"
    e.decidedAt = (decidedOn ?? addDays(date, 4)) + "T10:00:00Z"
  }
  expenses.push(e)
  expenseEvents.push({ id: `ev-${id}-1`, expenseId: id, action: "create", actor: persons.find((p) => p.id === personId)!.fullName, at: e.createdAt })
  if (e.reportId) expenseEvents.push({ id: `ev-${id}-2`, expenseId: id, action: "submit", actor: persons.find((p) => p.id === personId)!.fullName, at: expenseReports.find((r) => r.id === e.reportId)!.submittedAt })
  if (status === "approved") expenseEvents.push({ id: `ev-${id}-3`, expenseId: id, action: "approve", actor: "Siti Rahmawati", at: e.decidedAt! })
  if (status === "disallowed") expenseEvents.push({ id: `ev-${id}-3`, expenseId: id, action: "disallow", actor: "Siti Rahmawati", note: e.decisionNote, at: e.decidedAt! })
  return id
}

// K38 (closed) — semua disetujui
exp(K38, "ahmad", "city-med", "c-hotel", "2026-10-05", "22000.00", "Hotel Taiba Front 3 malam, 10 kamar", "approved", { vendorId: "v-taiba", reportDate: "2026-10-09" })
exp(K38, "ahmad", "city-med", "c-meal", "2026-10-06", "2500.00", "Makan siang & malam rombongan", "approved", { reportDate: "2026-10-09" })
exp(K38, "ahmad", "city-med", "c-bus", "2026-10-07", "1800.00", "Bus city tour Madinah", "approved", { reportDate: "2026-10-09" })
exp(K38, "yusuf", "city-mak", "c-hotel", "2026-10-08", "30000.00", "Hotel Dar Al Eiman 5 malam", "approved", { vendorId: "v-eiman", reportDate: "2026-10-14" })
exp(K38, "yusuf", "city-mak", "c-meal", "2026-10-09", "3000.00", "Catering Makkah", "approved", { vendorId: "v-catering", reportDate: "2026-10-14" })
exp(K38, "yusuf", "city-mak", "c-ziarah", "2026-10-10", "1200.00", "Tiket masuk museum & ziarah", "approved", { reportDate: "2026-10-14" })
exp(K38, "yusuf", "city-mak", "c-train", "2026-10-08", "2400.00", "Kereta Haramain Madinah-Makkah", "approved", { vendorId: "v-haramain", reportDate: "2026-10-14" })
exp(K38, "ridwan", "city-jed", "c-airport", "2026-10-14", "3500.00", "Handling bandara KAIA & bagasi", "approved", { reportDate: "2026-10-15" })
exp(K38, "hasan", "city-med", "c-snack", "2026-10-06", "900.00", "Air zamzam & snack", "approved", { reportDate: "2026-10-14" })
exp(K38, "hasan", "city-mak", "c-meal", "2026-10-10", "1700.00", "Makan jamaah saat ziarah", "approved", { reportDate: "2026-10-14" })

// K40 (settled)
exp(K40, "ahmad", "city-med", "c-hotel", "2026-10-20", "20000.00", "Hotel Madinah 3 malam", "approved", { vendorId: "v-taiba", reportDate: "2026-10-24" })
exp(K40, "ahmad", "city-med", "c-meal", "2026-10-21", "2000.00", "Makan rombongan", "approved", { reportDate: "2026-10-24" })
exp(K40, "ahmad", "city-med", "c-bus", "2026-10-22", "1500.00", "Bus Madinah", "approved", { reportDate: "2026-10-24" })
exp(K40, "yusuf", "city-mak", "c-hotel", "2026-10-23", "28000.00", "Hotel Makkah 5 malam", "approved", { vendorId: "v-eiman", reportDate: "2026-10-29" })
exp(K40, "yusuf", "city-mak", "c-meal", "2026-10-24", "3000.00", "Catering Makkah", "approved", { reportDate: "2026-10-29" })
exp(K40, "yusuf", "city-mak", "c-train", "2026-10-23", "2000.00", "Kereta Haramain", "approved", { reportDate: "2026-10-29" })
exp(K40, "ridwan", "city-jed", "c-airport", "2026-10-29", "3200.00", "Handling bandara", "approved", { reportDate: "2026-10-30" })
exp(K40, "fauzan", "city-mak", "c-meal", "2026-10-25", "1500.00", "Makan ziarah", "approved", { reportDate: "2026-10-29", reviewedBy: "Yusuf Hidayat" })
exp(K40, "fauzan", "city-mak", "c-tips", "2026-10-26", "800.00", "Tips porter & sopir", "approved", { reportDate: "2026-10-29", reviewedBy: "Yusuf Hidayat", hasReceipt: false, noReceiptReason: "Tips tunai ke porter, tidak ada kuitansi" })

// K41 (returned, menuju settlement)
exp(K41, "ahmad", "city-med", "c-hotel", "2026-11-01", "24000.00", "Hotel Taiba 3 malam", "approved", { vendorId: "v-taiba", reportDate: "2026-11-05", decidedOn: "2026-11-07" })
exp(K41, "ahmad", "city-med", "c-meal", "2026-11-02", "2400.00", "Makan rombongan", "approved", { reportDate: "2026-11-05", decidedOn: "2026-11-07" })
exp(K41, "ahmad", "city-med", "c-bus", "2026-11-03", "1600.00", "Bus city tour", "approved", { reportDate: "2026-11-05", decidedOn: "2026-11-07" })
exp(K41, "yusuf", "city-mak", "c-hotel", "2026-11-04", "31000.00", "Hotel Dar Al Eiman 5 malam", "submitted", { vendorId: "v-eiman", reportDate: "2026-11-11" })
exp(K41, "yusuf", "city-mak", "c-meal", "2026-11-05", "3000.00", "Catering Makkah", "submitted", { reportDate: "2026-11-11" })
exp(K41, "yusuf", "city-mak", "c-ziarah", "2026-11-06", "1200.00", "Ziarah Jabal Rahmah & Jabal Nur", "submitted", { reportDate: "2026-11-11" })
exp(K41, "ridwan", "city-jed", "c-airport", "2026-11-10", "3600.00", "Handling bandara KAIA", "draft")
exp(K41, "hasan", "city-med", "c-snack", "2026-11-02", "1100.00", "Air & snack jamaah", "reviewed", { reportDate: "2026-11-11", reviewedBy: "Ahmad Fauzi", reviewedAt: "2026-11-12T08:00:00Z" })
exp(K41, "hasan", "city-mak", "c-meal", "2026-11-06", "1600.00", "Makan saat ziarah", "reviewed", { reportDate: "2026-11-11", reviewedBy: "Ahmad Fauzi", reviewedAt: "2026-11-12T08:00:00Z" })
exp(K41, "ilham", "city-mak", "c-meal", "2026-11-05", "1750.00", "Makan siang jamaah", "submitted", { reportDate: "2026-11-11" })
exp(K41, "ilham", "city-mak", "c-tips", "2026-11-07", "150.00", "Uang rokok sopir", "disallowed", { reportDate: "2026-11-11", decidedOn: "2026-11-12", hasReceipt: false, noReceiptReason: "Diberikan tunai ke sopir bus", decisionNote: "Bukan biaya perusahaan (BR-50a)" })

// K42 (departed) — contoh PRD 9.5: hotel SAR 30.000 disetujui
exp(K42, "ahmad", "city-med", "c-hotel", "2026-11-08", "30000.00", "Hotel Madinah 3 malam, 12 kamar", "approved", { vendorId: "v-taiba", reportDate: "2026-11-09", decidedOn: "2026-11-10" })
exp(K42, "ahmad", "city-med", "c-meal", "2026-11-09", "2600.00", "Makan rombongan 2 hari", "draft")
exp(K42, "ahmad", "city-med", "c-bus", "2026-11-10", "1700.00", "Bus Madinah - stasiun", "draft")
exp(K42, "yusuf", "city-mak", "c-meal", "2026-11-12", "1300.00", "Catering hari pertama", "draft")
exp(K42, "fauzan", "city-med", "c-snack", "2026-11-09", "600.00", "Air zamzam & kurma", "draft")
exp(K42, "fauzan", "city-med", "c-ziarah", "2026-11-10", "1300.00", "Ziarah Quba & Uhud", "draft")
exp(K42, "fauzan", "city-med", "c-tips", "2026-11-09", "300.00", "Tips", "revision", { reportDate: "2026-11-10", hasReceipt: false, noReceiptReason: "tips", decisionNote: "Mohon jelaskan untuk siapa tips ini dan alasannya (min. 10 karakter)", returnedBy: "pic", reviewedBy: "Ahmad Fauzi" })

// K43 (departed)
exp(K43, "ahmad", "city-med", "c-meal", "2026-11-12", "1500.00", "Makan malam kedatangan", "draft")
exp(K43, "ahmad", "city-med", "c-other", "2026-11-12", "800.00", "Sewa kursi roda 2 unit", "draft", { hasReceipt: false, noReceiptReason: "Sewa dari jamaah lain, tidak ada nota" })
exp(K43, "ilham", "city-med", "c-snack", "2026-11-13", "600.00", "Snack perjalanan", "draft")

// ---------- Honor ----------
const honorPayments: HonorPayment[] = []
function honor(
  assignmentId: string,
  type: "pic" | "muthowif",
  kloterId: string,
  payerKey: string,
  payeeKey: string,
  amount: string,
  date: string,
  status: HonorPayment["status"],
  ack?: HonorPayment["payeeAckStatus"],
) {
  honorPayments.push({
    id: `hnr-${honorPayments.length + 1}`,
    docNo: doc("HNR", date),
    assignmentId,
    assignmentType: type,
    kloterId,
    method: "cash",
    payerWalletId: W(payerKey),
    payeePersonId: `p-${payeeKey}`,
    amountSar: amount,
    paymentDate: date,
    status,
    payeeAckStatus: ack,
    payeeAckAt: ack && ack !== "pending" ? date + "T18:00:00Z" : undefined,
    decidedBy: status === "requested" ? undefined : "Rina Oktaviani",
    decidedAt: status === "requested" ? undefined : addDays(date, 1) + "T10:00:00Z",
    createdBy: persons.find((p) => p.id === `p-${payerKey}`)!.fullName,
  })
}
honor(`pa-${K38}-city-med`, "pic", K38, "ahmad", "ahmad", "1500.00", "2026-10-15", "approved")
honor(`pa-${K38}-city-mak`, "pic", K38, "yusuf", "yusuf", "1500.00", "2026-10-15", "approved")
honor(`pa-${K38}-city-jed`, "pic", K38, "ridwan", "ridwan", "1500.00", "2026-10-15", "approved")
honor(`pa-${K40}-city-med`, "pic", K40, "ahmad", "ahmad", "1500.00", "2026-10-30", "approved")
honor(`pa-${K40}-city-mak`, "pic", K40, "yusuf", "yusuf", "1500.00", "2026-10-30", "approved")
honor(`pa-${K40}-city-jed`, "pic", K40, "ridwan", "ridwan", "1500.00", "2026-10-30", "approved")
honor(`pa-${K41}-city-med`, "pic", K41, "ahmad", "ahmad", "1500.00", "2026-11-11", "requested")

// hak honor manual kloter batal (BR-60)
const honorManual = [
  { assignmentId: `pa-${K39}-city-med`, amountSar: "0.00", reason: "Kloter batal sebelum berangkat, PIC belum bertugas" },
  { assignmentId: `pa-${K39}-city-mak`, amountSar: "0.00", reason: "Kloter batal sebelum berangkat" },
]

// ---------- Tutup operasional muthowif (v1.5): sisa → dompet honor, untuk kloter yang sudah selesai ----------
const muthowifSweeps: DB["muthowifSweeps"] = muthowifAssignments
  .filter((a) => a.kloterId === K38 || a.kloterId === K40)
  .map((a, i) => {
    const w = W(a.personId.slice(2))
    const tIn = transfers.filter((t) => t.status === "confirmed" && t.kloterId === a.kloterId && t.toWalletId === w).reduce((x, t) => x.plus(t.amountSar), new Decimal(0))
    const tOut = transfers.filter((t) => t.status === "confirmed" && t.kloterId === a.kloterId && t.fromWalletId === w).reduce((x, t) => x.plus(t.amountSar), new Decimal(0))
    const spent = expenses.filter((e) => e.personId === a.personId && e.kloterId === a.kloterId && e.status !== "cancelled" && e.status !== "disallowed").reduce((x, e) => x.plus(e.amountSar), new Decimal(0))
    const date = kloters.find((k) => k.id === a.kloterId)!.returnDate
    const sweepDate = addDays(date, 4)
    return { id: `swp-${i + 1}`, docNo: doc("SWP", sweepDate), kloterId: a.kloterId, personId: a.personId, walletId: w, amountSar: tIn.minus(tOut).minus(spent).toFixed(2), sweepDate, sweptAt: sweepDate + "T10:00:00Z" }
  })

// ---------- Dokumen kantor ----------
const currencyExchanges = [
  { id: "fx-1", docNo: doc("FX", "2026-09-03"), exchangeDate: "2026-09-03", fromAmountUsd: "20000.00", toCurrency: "SAR" as const, toAmount: "74800.00", bankFeeUsd: "15.00", note: "Money changer Al Rajhi", createdBy: "Siti Rahmawati" },
  { id: "fx-2", docNo: doc("FX", "2026-09-10"), exchangeDate: "2026-09-10", fromAmountUsd: "3000.00", toCurrency: "IDR" as const, toAmount: "48600000.00", bankFeeUsd: "5.00", note: "Kebutuhan kas kantor", createdBy: "Siti Rahmawati" },
  { id: "fx-3", docNo: doc("FX", "2026-10-02"), exchangeDate: "2026-10-02", fromAmountUsd: "25000.00", toCurrency: "SAR" as const, toAmount: "93500.00", bankFeeUsd: "15.00", createdBy: "Rina Oktaviani" },
  { id: "fx-4", docNo: doc("FX", "2026-10-30"), exchangeDate: "2026-10-30", fromAmountUsd: "25000.00", toCurrency: "SAR" as const, toAmount: "93750.00", bankFeeUsd: "15.00", createdBy: "Siti Rahmawati" },
  { id: "fx-5", docNo: doc("FX", "2026-11-01"), exchangeDate: "2026-11-01", fromAmountUsd: "30000.00", toCurrency: "SAR" as const, toAmount: "112200.00", bankFeeUsd: "15.00", createdBy: "Siti Rahmawati" },
]

const vendorPayments = [
  { id: "vp-1", docNo: doc("VPY", "2026-10-01"), paymentDate: "2026-10-01", vendorId: "v-visa", paymentKind: "kloter_cost" as const, kloterId: K38, cityId: "city-med", categoryId: "c-visa", paidFrom: "BANK_USD" as const, currency: "USD" as const, amountOrig: "1800.00", description: "Visa umrah 40 pax", createdBy: "Siti Rahmawati" },
  { id: "vp-2", docNo: doc("VPY", "2026-10-16"), paymentDate: "2026-10-16", vendorId: "v-visa", paymentKind: "kloter_cost" as const, kloterId: K40, cityId: "city-med", categoryId: "c-visa", paidFrom: "BANK_USD" as const, currency: "USD" as const, amountOrig: "1575.00", description: "Visa umrah 35 pax", createdBy: "Siti Rahmawati" },
  { id: "vp-3", docNo: doc("VPY", "2026-10-25"), paymentDate: "2026-10-25", vendorId: "v-eiman", paymentKind: "vendor_advance" as const, paidFrom: "CASH_SAR" as const, currency: "SAR" as const, amountOrig: "20000.00", description: "Deposit blok kamar musim Desember", createdBy: "Rina Oktaviani" },
  { id: "vp-4", docNo: doc("VPY", "2026-10-28"), paymentDate: "2026-10-28", vendorId: "v-visa", paymentKind: "kloter_cost" as const, kloterId: K41, cityId: "city-med", categoryId: "c-visa", paidFrom: "BANK_USD" as const, currency: "USD" as const, amountOrig: "1890.00", description: "Visa umrah 42 pax", createdBy: "Siti Rahmawati" },
  { id: "vp-5", docNo: doc("VPY", "2026-11-03"), paymentDate: "2026-11-03", vendorId: "v-visa", paymentKind: "kloter_cost" as const, kloterId: K42, cityId: "city-med", categoryId: "c-visa", paidFrom: "BANK_USD" as const, currency: "USD" as const, amountOrig: "2025.00", description: "Visa umrah 45 pax", createdBy: "Siti Rahmawati" },
  { id: "vp-6", docNo: doc("VPY", "2026-11-08"), paymentDate: "2026-11-08", vendorId: "v-visa", paymentKind: "kloter_cost" as const, kloterId: K43, cityId: "city-med", categoryId: "c-visa", paidFrom: "BANK_USD" as const, currency: "USD" as const, amountOrig: "1260.00", description: "Visa umrah 28 pax", createdBy: "Rina Oktaviani" },
]

const vendorAllocations = [
  { id: "vaa-1", docNo: doc("VAA", "2026-11-11"), allocationDate: "2026-11-11", vendorId: "v-eiman", kloterId: K42, cityId: "city-mak", categoryId: "c-hotel", currency: "SAR" as const, amountOrig: "12000.00", note: "Pemakaian deposit kamar Makkah", createdBy: "Siti Rahmawati" },
]

const travelReceipts = [
  { id: "rcv-1", docNo: doc("RCV", "2026-09-05"), receiptDate: "2026-09-05", travelId: "t-alh", receiptType: "deposit" as const, amountUsd: "30000.00", bankReference: "BCA-0905-7781", createdBy: "Siti Rahmawati" },
  { id: "rcv-2", docNo: doc("RCV", "2026-09-20"), receiptDate: "2026-09-20", travelId: "t-alh", receiptType: "kloter_payment" as const, kloterId: K38, amountUsd: "20000.00", bankReference: "BCA-0920-1123", note: "DP", createdBy: "Siti Rahmawati" },
  { id: "rcv-3", docNo: doc("RCV", "2026-09-25"), receiptDate: "2026-09-25", travelId: "t-nur", receiptType: "kloter_payment" as const, kloterId: K39, amountUsd: "5000.00", bankReference: "MDR-0925-0042", note: "DP", createdBy: "Rina Oktaviani" },
  { id: "rcv-4", docNo: doc("RCV", "2026-10-05"), receiptDate: "2026-10-05", travelId: "t-bar", receiptType: "kloter_payment" as const, kloterId: K40, amountUsd: "15000.00", bankReference: "BNI-1005-3310", note: "DP", createdBy: "Siti Rahmawati" },
  { id: "rcv-5", docNo: doc("RCV", "2026-10-15"), receiptDate: "2026-10-15", travelId: "t-alh", receiptType: "kloter_payment" as const, kloterId: K41, amountUsd: "25000.00", bankReference: "BCA-1015-8812", note: "DP", createdBy: "Siti Rahmawati" },
  { id: "rcv-6", docNo: doc("RCV", "2026-11-01"), receiptDate: "2026-11-01", travelId: "t-alh", receiptType: "kloter_payment" as const, kloterId: K42, amountUsd: "20000.00", bankReference: "BCA-1101-0021", note: "DP", createdBy: "Siti Rahmawati" },
  { id: "rcv-7", docNo: doc("RCV", "2026-11-03"), receiptDate: "2026-11-03", travelId: "t-bar", receiptType: "kloter_payment" as const, kloterId: K40, amountUsd: "25250.00", bankReference: "BNI-1103-4471", note: "Pelunasan", createdBy: "Rina Oktaviani" },
  { id: "rcv-8", docNo: doc("RCV", "2026-11-05"), receiptDate: "2026-11-05", travelId: "t-safa", receiptType: "kloter_payment" as const, kloterId: K43, amountUsd: "10000.00", bankReference: "BSI-1105-9001", note: "DP", createdBy: "Siti Rahmawati" },
  { id: "rcv-9", docNo: doc("RCV", "2026-11-10"), receiptDate: "2026-11-10", travelId: "t-alh", receiptType: "kloter_payment" as const, kloterId: K44, amountUsd: "15000.00", bankReference: "BCA-1110-5532", note: "DP", createdBy: "Siti Rahmawati" },
  { id: "rcv-10", docNo: doc("RCV", "2026-11-11"), receiptDate: "2026-11-11", travelId: "t-amn", receiptType: "deposit" as const, amountUsd: "8000.00", bankReference: "MDR-1111-2210", createdBy: "Rina Oktaviani" },
  { id: "rcv-11", docNo: doc("RCV", "2026-11-12"), receiptDate: "2026-11-12", travelId: "t-alh", receiptType: "kloter_payment" as const, kloterId: K41, amountUsd: "10000.00", bankReference: "BCA-1112-6610", note: "Cicilan pelunasan", createdBy: "Siti Rahmawati" },
]

const officeExpenses = [
  { id: "opx-1", docNo: doc("OPX", "2026-09-30"), expenseDate: "2026-09-30", accountCode: "6-1000", paidFrom: "CASH_IDR" as const, currency: "IDR" as const, amountOrig: "35000000.00", description: "Gaji karyawan Indonesia September", createdBy: "Siti Rahmawati" },
  { id: "opx-2", docNo: doc("OPX", "2026-10-01"), expenseDate: "2026-10-01", accountCode: "6-2000", paidFrom: "CASH_IDR" as const, currency: "IDR" as const, amountOrig: "8000000.00", description: "Sewa kantor Oktober", createdBy: "Siti Rahmawati" },
  { id: "opx-3", docNo: doc("OPX", "2026-10-10"), expenseDate: "2026-10-10", accountCode: "6-2100", paidFrom: "CASH_IDR" as const, currency: "IDR" as const, amountOrig: "1250000.00", description: "Listrik & internet Oktober", createdBy: "Rina Oktaviani" },
  { id: "opx-4", docNo: doc("OPX", "2026-10-12"), expenseDate: "2026-10-12", accountCode: "6-5000", paidFrom: "CASH_IDR" as const, currency: "IDR" as const, amountOrig: "450000.00", description: "ATK & tinta printer", createdBy: "Rina Oktaviani" },
  { id: "opx-5", docNo: doc("OPX", "2026-10-31"), expenseDate: "2026-10-31", accountCode: "6-1000", paidFrom: "BANK_USD" as const, currency: "USD" as const, amountOrig: "2150.00", description: "Gaji karyawan Indonesia Oktober (transfer bank)", createdBy: "Siti Rahmawati" },
  { id: "opx-6", docNo: doc("OPX", "2026-11-01"), expenseDate: "2026-11-01", accountCode: "6-2000", paidFrom: "CASH_IDR" as const, currency: "IDR" as const, amountOrig: "8000000.00", description: "Sewa kantor November", createdBy: "Siti Rahmawati" },
  { id: "opx-7", docNo: doc("OPX", "2026-11-05"), expenseDate: "2026-11-05", accountCode: "6-3000", paidFrom: "CASH_IDR" as const, currency: "IDR" as const, amountOrig: "1750000.00", description: "Jamuan travel mitra", createdBy: "Rina Oktaviani" },
]

// ---------- Periode ----------
const fiscalPeriods: FiscalPeriod[] = Array.from({ length: 12 }, (_, i) => {
  const m = String(i + 1).padStart(2, "0")
  const period = `2026-${m}`
  const end = new Date(2026, i + 1, 0).getDate()
  const closed = i + 1 === 9 || i + 1 === 10
  return {
    period,
    startDate: `${period}-01`,
    endDate: `${period}-${String(end).padStart(2, "0")}`,
    status: closed ? "closed" : "open",
    closedAt: closed ? `2026-${String(i + 2).padStart(2, "0")}-${i + 1 === 9 ? "08" : "09"}T10:00:00Z` : undefined,
    closedBy: closed ? "Siti Rahmawati" : undefined,
  }
})

function emptySeed(base: DB): DB {
  return {
    ...base,
    // semua transaksi dikosongkan → jurnal kosong → saldo semua akun 0
    kloters: [],
    kloterItems: [],
    kloterHistory: [],
    picAssignments: [],
    muthowifAssignments: [],
    muthowifSweeps: [],
    muthowifHonorAdjustments: [],
    honorManual: [],
    transfers: [],
    fundIntakes: [],
    expenseReports: [],
    expenses: [],
    expenseEvents: [],
    honorPayments: [],
    currencyExchanges: [],
    vendorPayments: [],
    vendorAllocations: [],
    travelReceipts: [],
    refunds: [],
    invoices: [],
    officeExpenses: [],
    manualJournals: [],
    openingBalance: undefined,
    revaluations: [],
    auditLogs: [],
    notifications: [],
    sequences: {},
    // semua periode dibuka agar bisa input di bulan mana pun
    fiscalPeriods: base.fiscalPeriods.map((p) => ({ ...p, status: "open", closedAt: undefined, closedBy: undefined })),
  }
}

export function buildSeed(): DB {
  const base = buildDemoSeed()
  // `today` di sini nilai awal tetap (aman untuk prerender); StoreProvider menggantinya dengan currentToday() setelah mount.
  return SEED_MODE === "empty" ? emptySeed(base) : base
}

function buildDemoSeed(): DB {
  // reset penomoran agar deterministik setiap kali dipanggil ulang tidak perlu — seed dibangun sekali saat modul dimuat.
  return structuredClone({
    version: DB_VERSION,
    today: TODAY,
    settings: {
      companyName: "PT Empat Putra Bersaudara (4 Brothers Internasional)",
      settlementDays: 7,
      noReceiptLimitSar: "0.00",
      walletAgeWarnDays: 30,
      walletAgeAlertDays: 60,
      expenseDateToleranceDays: 7,
      rateMaxLookbackDays: 14,
      sarPerUsd: "3.75",
    },
    users,
    cities,
    travels,
    persons,
    vendors,
    categories,
    packages,
    packagePrices,
    honorRates,
    exchangeRates: buildRates(),
    kloters,
    kloterItems,
    kloterHistory,
    picAssignments,
    muthowifAssignments,
    muthowifSweeps,
    muthowifHonorAdjustments: [],
    honorManual,
    wallets,
    transfers,
    fundIntakes: [],
    expenseReports,
    expenses,
    expenseEvents,
    honorPayments,
    currencyExchanges,
    vendorPayments,
    vendorAllocations,
    travelReceipts,
    refunds: [],
    invoices: [],
    officeExpenses,
    accounts,
    manualJournals: [],
    openingBalance: {
      date: "2026-09-01",
      lines: [
        { accountCode: "1-1100", currency: "USD" as const, amountOrig: "180000.00" },
        { accountCode: "1-1300", currency: "SAR" as const, amountOrig: "15000.00" },
        { accountCode: "1-1200", currency: "IDR" as const, amountOrig: "40000000.00" },
      ],
    },
    fiscalPeriods,
    revaluations: [
      { id: "rev-2026-09", period: "2026-09", revaluationDate: "2026-09-30", journalId: "jv-rev-rev-2026-09", isReversed: false, details: [] },
      { id: "rev-2026-10", period: "2026-10", revaluationDate: "2026-10-31", journalId: "jv-rev-rev-2026-10", isReversed: false, details: [] },
    ],
    auditLogs: [
      { id: "al-1", at: "2026-11-12T10:00:00Z", userName: "Siti Rahmawati", action: "status_change", tableName: "expenses", recordLabel: "EXP/2026/11/0011", note: "disallowed — Bukan biaya perusahaan" },
      { id: "al-2", at: "2026-11-12T08:00:00Z", userName: "Ahmad Fauzi", action: "status_change", tableName: "expenses", recordLabel: "Laporan muthowif Hasan KLT-2026-0004", note: "submitted → reviewed" },
      { id: "al-3", at: "2026-11-11T02:10:00Z", userName: "Sistem", action: "status_change", tableName: "kloters", recordLabel: "KLT-2026-0004", note: "departed → returned (J-15, J-16)" },
      { id: "al-4", at: "2026-11-09T10:00:00Z", userName: "Siti Rahmawati", action: "update", tableName: "fiscal_periods", recordLabel: "2026-10", note: "Periode ditutup" },
      { id: "al-5", at: "2026-11-13T01:12:00Z", userName: "H. Abdullah Syukri", action: "login", tableName: "users", recordLabel: "owner@4brothers.id" },
    ],
    notifications: [
      { id: "n-1", recipientPersonId: "p-ahmad", template: "transfer_incoming", title: "Dana masuk", body: "Ada dana masuk SAR 20.000,00 dari Kantor. Buka aplikasi untuk konfirmasi.", href: "/lapangan/dana-masuk", read: false, at: "2026-11-12T07:00:00Z" },
      { id: "n-2", recipientPersonId: "p-fauzan", template: "expense_revision", title: "Pengeluaran perlu diperbaiki", body: "1 pengeluaran di KLT-2026-0005 perlu diperbaiki.", href: "/lapangan/pengeluaran", read: false, at: "2026-11-10T09:00:00Z" },
      { id: "n-3", recipientPersonId: "p-ilham", template: "honor_ack_request", title: "Konfirmasi honor", body: "PIC Yusuf mencatat bayar honor SAR 2.500,00 untuk KLT-2026-0004. Mohon konfirmasi.", href: "/lapangan/beranda", read: false, at: "2026-11-12T12:00:00Z" },
      { id: "n-4", recipientRole: "finance", template: "settlement_reminder", title: "Batas settlement mendekat", body: "KLT-2026-0004 batas settlement 17 Nov 2026.", href: "/kantor/kloter/k-41", read: false, at: "2026-11-13T01:00:00Z" },
      { id: "n-5", recipientRole: "finance", template: "rate_missing", title: "Kurs BI hari ini belum diinput", body: "Kurs BI 13 Nov 2026 belum diinput.", href: "/kantor/master/kurs", read: false, at: "2026-11-13T03:00:00Z" },
      { id: "n-6", recipientPersonId: "p-yusuf", template: "report_submitted", title: "Laporan muthowif menunggu review", body: "Laporan muthowif Ilham untuk KLT-2026-0004 menunggu review.", href: "/lapangan/review", read: false, at: "2026-11-11T15:00:00Z" },
    ],
    sequences: { ...seq },
  })
}

export const SEED_IDS = { K38, K39, K40, K41, K42, K43, K44, K45 }

/** Migrasi data tersimpan versi 4/5 → 6. Data uji manual tetap dipertahankan; field baru diisi nilai default.
 *  v5: PIC 9 posisi, pelaporan kedatangan/kepulangan, dompet muthowif.
 *  v6: pengeluaran muthowif tanpa kedatangan/kepulangan, koreksi laporan (edit) H+3. */
export function migrateDB(raw: DB): DB | null {
  if (raw.version === DB_VERSION) return raw
  if (raw.version < 4 || raw.version > DB_VERSION) return null
  const d = structuredClone(raw)
  if (raw.version === 4) migrateV4toV5(d)
  if (raw.version <= 5) {
    const isMuth = (pid: string) => d.persons.find((p) => p.id === pid)?.personType === "muthowif"
    for (const e of d.expenses) if (isMuth(e.personId)) delete e.reportPhase
    for (const r of d.expenseReports) if (isMuth(r.personId)) delete r.phase
  }
  if (raw.version <= 6) migrateV6toV7(d)
  if (raw.version <= 7) migrateV7toV8(d)
  // v9: invoice travel otomatis dari template Word
  if (raw.version <= 8) d.invoices ??= []
  if (raw.version <= 9) migrateV9toV10(d)
  d.version = DB_VERSION
  return d
}

/** v10 (revisi v1.9): fitur kirim dana dihapus — dana masuk diinput sendiri oleh penerima (fundIntakes).
 *  Transfer lama yang sudah dikonfirmasi tetap dibaca; yang masih menunggu dibatalkan. */
function migrateV9toV10(d: DB) {
  d.fundIntakes ??= []
  for (const c of d.categories) if (c.systemKey === "OPS_MUTHOWIF") c.name = "Dana ke Muthowif"
  for (const t of d.transfers) {
    if (t.status !== "pending") continue
    t.status = "cancelled"
    t.rejectReason = "Dibatalkan otomatis: fitur kirim dana dihapus (v1.9), dana masuk kini diinput penerima"
  }
  if (!d.accounts.some((a) => a.code === "1-1390")) d.accounts.push(structuredClone(accounts.find((a) => a.code === "1-1390")!))
  d.accounts.sort((a, b) => a.code.localeCompare(b.code))
}

/** v8 (revisi v1.8): honor PIC dihapus, kategori PIC per kelompok posisi, item penjualan baru (USD/SAR),
 *  jam landing/takeoff kloter, penerimaan travel multi-mata uang. Data uji manual tetap dipertahankan. */
function migrateV7toV8(d: DB) {
  d.settings.sarPerUsd ??= "3.75"
  // akun pendapatan baru
  for (const code of ["4-6000", "4-7000"]) {
    if (!d.accounts.some((a) => a.code === code)) d.accounts.push(structuredClone(accounts.find((a) => a.code === code)!))
  }
  d.accounts.sort((a, b) => a.code.localeCompare(b.code))
  // kategori: kategori lama tidak lagi untuk PIC; tambah kategori per kelompok posisi PIC
  for (const c of d.categories) if (!c.picGroup) c.allowedFor = c.allowedFor.filter((u) => u !== "pic")
  for (const c of picCategories()) if (!d.categories.some((x) => x.id === c.id)) d.categories.push(c)
  // item penjualan: ganti semua paket lama (dinonaktifkan agar item kloter lama tetap terbaca)
  for (const p of d.packages) if (!SALES_ITEMS.some((x) => x.id === p.id)) p.isActive = false
  for (const p of SALES_ITEMS) if (!d.packages.some((x) => x.id === p.id)) d.packages.push(structuredClone(p))
  const oldIds = new Set(d.packages.filter((p) => !SALES_ITEMS.some((x) => x.id === p.id)).map((p) => p.id))
  d.packagePrices = d.packagePrices.filter((p) => !oldIds.has(p.packageId))
  for (const i of d.kloterItems) {
    i.currency ??= "USD"
    i.unitPrice ??= i.unitPriceUsd
    i.fxRate ??= "1.00"
  }
  for (const k of d.kloters) k.sarPerUsd ??= d.settings.sarPerUsd
  // honor PIC dihapus: tarif PIC tidak dipakai lagi
  d.honorRates = d.honorRates.filter((r) => r.rateType !== "pic_assignment")
  // penerimaan travel lama = USD
  for (const r of d.travelReceipts) {
    r.currency ??= "USD"
    r.amountOrig ??= r.amountUsd
    r.fxRate ??= "1"
  }
}

/** v7: tiap akun PIC punya posisi tetap; 9 akun PIC demo ditambahkan bila posisinya belum punya akun.
 *  Data uji manual (kloter, transaksi) tetap dipertahankan. */
function migrateV6toV7(d: DB) {
  for (const p of d.persons.filter((x) => x.personType === "pic" && !x.picPosition)) {
    const seeded = PIC_ACCOUNTS.find((a) => a.id === p.id)
    // posisi yang paling sering dipegang di penugasan lama; kalau belum ada → posisi akun demo / kota default
    const freq = new Map<PicPosition, number>()
    for (const a of d.picAssignments.filter((x) => x.personId === p.id)) freq.set(a.position, (freq.get(a.position) ?? 0) + 1)
    const top = [...freq.entries()].sort((a, b) => b[1] - a[1])[0]?.[0]
    p.picPosition = top ?? seeded?.position ?? defaultPositionForCity(d.cities.find((c) => c.id === p.defaultCityId)?.code)
    p.defaultCityId = PIC_ACCOUNTS.find((a) => a.position === p.picPosition)?.cityId ?? p.defaultCityId
  }
  const persons = picPersons()
  const users = picUsers()
  for (const acc of PIC_ACCOUNTS) {
    if (d.persons.some((p) => p.id === acc.id)) continue
    if (d.persons.some((p) => p.personType === "pic" && p.isActive && p.picPosition === acc.position)) continue
    d.persons.push(persons.find((p) => p.id === acc.id)!)
    if (!d.wallets.some((w) => w.personId === acc.id)) d.wallets.push({ id: `w-${acc.id.slice(2)}`, personId: acc.id, isActive: true })
    if (!d.users.some((u) => u.id === acc.userId || u.loginPhone === acc.whatsapp)) d.users.push(users.find((u) => u.id === acc.userId)!)
  }
  // nama user lapangan PIC mengikuti nama akun
  for (const u of d.users) {
    const p = d.persons.find((x) => x.id === u.personId)
    if (p?.personType === "pic" && p.picPosition && u.roles.includes("pic")) u.name = picAccountName(p.fullName, p.picPosition)
  }
}

function migrateV4toV5(d: DB) {
  if (!d.accounts.some((a) => a.code === "5-7200")) {
    const acc = accounts.find((a) => a.code === "5-7200")!
    d.accounts.push(structuredClone(acc))
    d.accounts.sort((a, b) => a.code.localeCompare(b.code))
  }
  if (!d.categories.some((c) => c.systemKey === "OPS_MUTHOWIF")) d.categories.push(structuredClone(categories.find((c) => c.systemKey === "OPS_MUTHOWIF")!))
  for (const a of d.picAssignments) if (!a.position) a.position = defaultPositionForCity(d.cities.find((c) => c.id === a.cityId)?.code)
  for (const a of d.muthowifAssignments) {
    a.arrival ??= { time: "", flightNo: "", airline: "" }
    a.departure ??= { time: "", flightNo: "", airline: "" }
  }
  for (const e of d.expenses) e.reportPhase ??= "arrival"
  for (const r of d.expenseReports) r.phase ??= "arrival"
  d.muthowifSweeps ??= []
  d.muthowifHonorAdjustments ??= []
}
