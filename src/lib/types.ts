// Tipe domain — mengikuti PRD Bab 11 (nama kolom camelCase di frontend).
// Semua nilai uang disimpan sebagai string desimal (BR-03), tidak pernah number.

export type Money = string
export type Currency = "USD" | "IDR" | "SAR"
export type Role = "owner" | "director" | "finance" | "pic" | "muthowif" | "hr"
export type ISODate = string // yyyy-mm-dd
export type ISODateTime = string

export interface User {
  id: string
  name: string
  email?: string
  loginPhone?: string
  roles: Role[]
  personId?: string
  isActive: boolean
  mustChangePassword: boolean
  lastLoginAt?: ISODateTime
}

export interface City {
  id: string
  code: string
  name: string
  sortOrder: number
  isActive: boolean
}

export interface Travel {
  id: string
  code: string
  name: string
  contactName?: string
  phone?: string
  email?: string
  address?: string
  creditLimitUsd: Money
  hasSpecialContract: boolean
  isActive: boolean
}

export type PersonType = "staff_id" | "pic" | "muthowif" | "other"
export interface Person {
  id: string
  fullName: string
  personType: PersonType
  whatsapp?: string
  defaultCityId?: string
  /** v1.7: akun PIC terikat ke satu posisi tetap, mis. "Rijal Hotel Makkah" */
  picPosition?: PicPosition
  employmentStatus: "employee" | "freelance"
  isActive: boolean
}

export type VendorType = "hotel" | "bus" | "catering" | "visa" | "train" | "other"
export interface Vendor {
  id: string
  name: string
  vendorType: VendorType
  cityId?: string
  contactName?: string
  phone?: string
  defaultCurrency: Currency
  isActive: boolean
}

export type UsedBy = "pic" | "muthowif" | "office"
export interface ExpenseCategory {
  id: string
  code: string
  name: string
  accountCode: string
  allowedFor: UsedBy[]
  isSystem: boolean
  systemKey?: "HONOR_MUTHOWIF" | "HONOR_PIC" | "OPS_MUTHOWIF"
  /** v1.8: kelompok posisi PIC yang boleh memakai kategori ini (airport/snack/catering/hotel) */
  picGroup?: PicGroup
  /** v1.8: keterangan wajib minimal 10 karakter (kategori "Lain-lain") */
  requiresNote?: boolean
  sortOrder: number
  isActive: boolean
}

/** Mata uang item penjualan (v1.8): USD atau SAR; SAR dikonversi ke USD dengan kurs tetap kloter. */
export type SalesCurrency = "USD" | "SAR"

export interface Package {
  id: string
  code: string
  name: string
  packageType: "full" | "item"
  /** v1.8: mata uang default item ini */
  defaultCurrency?: SalesCurrency
  /** v1.8: qty mengikuti pax ("pax") atau diisi manual per box/unit ("manual") */
  qtyBasis?: "pax" | "manual"
  revenueAccountCode: string
  description?: string
  isActive: boolean
}

export interface PackagePrice {
  id: string
  packageId: string
  travelId: string | null
  /** harga per unit dalam `currency` (nama field lama dipertahankan agar data tersimpan tetap terbaca) */
  pricePerPaxUsd: Money
  /** v1.8: mata uang harga; kosong = USD */
  currency?: SalesCurrency
  validFrom: ISODate
  validTo: ISODate | null
}

export interface HonorRate {
  id: string
  rateType: "muthowif_daily" | "pic_assignment"
  amountSar: Money
  validFrom: ISODate
  validTo: ISODate | null
}

export interface ExchangeRate {
  rateDate: ISODate
  usdIdr: Money
  sarIdr: Money
  source: "BI" | "manual"
}

export type KloterStatus =
  | "draft"
  | "confirmed"
  | "departed"
  | "returned"
  | "settled"
  | "closed"
  | "cancelled"

export interface Kloter {
  id: string
  code: string
  label?: string
  travelId: string
  arrivalDate: ISODate
  /** v1.8: jam landing di Saudi (HH:mm, waktu Saudi). Boleh kosong dulu, wajib dilengkapi. */
  arrivalTime?: string
  returnDate: ISODate
  /** v1.8: jam takeoff pulang dari Saudi (HH:mm, waktu Saudi). Boleh kosong dulu, wajib dilengkapi. */
  returnTime?: string
  /** v1.9: bandara landing (label dari daftar AIRPORTS atau teks bebas "Lainnya") */
  arrivalAirport?: string
  arrivalFlightNo?: string
  arrivalAirline?: string
  /** v1.9: bandara takeoff pulang */
  returnAirport?: string
  returnFlightNo?: string
  returnAirline?: string
  /** v1.8: kurs tetap item SAR → USD (1 USD = x SAR), default 3,75 */
  sarPerUsd?: Money
  pax: number
  status: KloterStatus
  statusChangedAt: ISODateTime
  settlementDueDate?: ISODate
  cancelReason?: string
  notes?: string
}

export interface KloterItem {
  id: string
  kloterId: string
  lineNo: number
  packageId: string | null
  description: string
  qty: Money
  /** harga per unit dalam USD (untuk item SAR = unitPrice ÷ fxRate, 6 desimal) */
  unitPriceUsd: Money
  /** v1.8: mata uang baris; kosong = USD */
  currency?: SalesCurrency
  /** v1.8: harga per unit dalam mata uang baris */
  unitPrice?: Money
  /** v1.8: 1 USD = fxRate mata uang baris (USD = 1, SAR = kurs tetap kloter) */
  fxRate?: Money
  revenueAccountCode: string
}

export interface KloterStatusHistory {
  id: string
  kloterId: string
  from: KloterStatus | null
  to: KloterStatus
  at: ISODateTime
  by: string // nama user atau "Sistem"
  reason?: string
}

/** 9 posisi PIC per kloter (revisi v1.5): Jeddah 3, Makkah 2, Madinah 4. */
export type PicPosition =
  | "jed_airport_hajj"
  | "jed_airport_t1"
  | "jed_catering"
  | "mak_hotel"
  | "mak_snack"
  | "med_hotel"
  | "med_airport"
  | "med_snack"
  | "med_catering"

/** v1.8: kelompok posisi PIC untuk kategori pengeluaran. */
export type PicGroup = "airport" | "snack" | "catering" | "hotel"

/** Kelompok pelaporan: kedatangan / kepulangan (revisi v1.5). */
export type ReportPhase = "arrival" | "return"

export interface PicAssignment {
  id: string
  kloterId: string
  /** posisi tanggung jawab; kota diturunkan dari posisi */
  position: PicPosition
  cityId: string
  personId: string
  startDate: ISODate
  endDate: ISODate
  /** @deprecated v1.8 — honor PIC dihapus; fee PIC dilaporkan sebagai pengeluaran kategori "Fee PIC" */
  honorRateSar?: Money
  honorOverrideSar?: Money
  honorOverrideReason?: string
}

export interface FlightInfo {
  time: string // HH:mm waktu Saudi
  flightNo: string
  airline: string
}

export interface MuthowifAssignment {
  id: string
  kloterId: string
  personId: string
  /** tanggal mulai = tanggal landing */
  startDate: ISODate
  arrival: FlightInfo
  /** tanggal selesai = tanggal terbang pulang */
  endDate: ISODate
  departure: FlightInfo
  /** @deprecated v1.5 — honor muthowif = sisa dana operasional, bukan hari × tarif */
  dailyRateSar?: Money
}

/** Penutupan dompet operasional muthowif per kloter: sisa → dompet honor (revisi v1.5). */
export interface MuthowifSweep {
  id: string
  docNo: string
  kloterId: string
  personId: string
  walletId: string
  /** sisa operasional; negatif = muthowif menalangi */
  amountSar: Money
  sweepDate: ISODate
  sweptAt: ISODateTime
}

/** Koreksi saldo dompet honor muthowif oleh Finance (+ tambah / − kurangi). */
export interface MuthowifHonorAdjustment {
  id: string
  docNo: string
  kloterId: string
  personId: string
  amountSar: Money
  reason: string
  adjDate: ISODate
  createdBy: string
  createdAt: ISODateTime
}

/** Hak honor manual (kloter batal, BR-60). Hak normal dihitung dari penugasan. */
export interface HonorManualEntitlement {
  assignmentId: string
  amountSar: Money
  reason: string
}

export interface Wallet {
  id: string
  personId: string
  isActive: boolean
}

export type TransferType =
  | "office_to_pic"
  | "office_to_muthowif"
  | "pic_to_pic"
  | "pic_to_muthowif"
  | "muthowif_to_pic"
  | "pic_to_office"
export type TransferStatus = "pending" | "confirmed" | "rejected" | "cancelled"
export interface WalletTransfer {
  id: string
  docNo: string
  transferType: TransferType
  fromWalletId: string | null
  toWalletId: string | null
  amountSar: Money
  kloterId?: string
  note?: string
  status: TransferStatus
  requestedAt: ISODateTime
  requestedBy: string
  respondedAt?: ISODateTime
  respondedBy?: string
  rejectReason?: string
}

/** v1.9: dana masuk yang DIINPUT SENDIRI oleh penerima (menggantikan fitur kirim dana + konfirmasi).
 *  - office_to_pic      : PIC terima dana dari kantor → saldo PIC langsung bertambah (J-05, rekening kantor
 *                          dipilih Finance; sebelum dipilih tercatat di 1-1390 Dana Lapangan Belum Ditandai).
 *  - pic_to_muthowif    : muthowif terima cash dari PIC untuk satu kloter → saldo operasional kloter bertambah.
 *                          TANPA jurnal: biayanya sudah dicatat dari pengeluaran PIC kategori "Dana ke Muthowif". */
export type FundIntakeKind = "office_to_pic" | "pic_to_muthowif"
export interface FundIntake {
  id: string
  docNo: string
  kind: FundIntakeKind
  personId: string
  walletId: string
  amountSar: Money
  receivedDate: ISODate
  note: string
  /** muthowif: wajib */
  kloterId?: string
  /** muthowif: PIC pemberi (opsional) */
  fromPersonId?: string
  /** office_to_pic: rekening kantor asal dana, dipilih Finance */
  sourceAccount?: "CASH_SAR" | "BANK_USD"
  sourceSetBy?: string
  sourceSetAt?: ISODateTime
  createdBy: string
  createdAt: ISODateTime
}

export type ExpenseStatus =
  | "draft"
  | "submitted"
  | "reviewed"
  | "revision"
  | "approved"
  | "disallowed"
  | "cancelled"

export interface ExpenseReport {
  id: string
  docNo: string
  kloterId: string
  personId: string
  /** PIC: kedatangan / kepulangan. Muthowif: tidak ada (satu laporan per kloter). */
  phase?: ReportPhase
  submittedAt: ISODateTime
}

export interface Expense {
  id: string
  docNo: string
  source: "app" | "whatsapp_draft"
  walletId: string
  personId: string
  createdByUserId: string
  reportId?: string
  kloterId: string
  cityId: string
  /** kelompok pelaporan PIC (kedatangan / kepulangan). Muthowif: kosong (revisi v1.6). */
  reportPhase?: ReportPhase
  /** posisi PIC saat mengeluarkan biaya (jika PIC memegang beberapa posisi) */
  picPosition?: PicPosition
  categoryId: string
  /** v1.9: kategori "Dana ke Muthowif" (OPS_MUTHOWIF) — muthowif penerima uang cash dari PIC */
  muthowifPersonId?: string
  expenseDate: ISODate
  amountSar: Money
  description: string
  hasReceipt: boolean
  noReceiptReason?: string
  photoCount: number
  vendorId?: string
  status: ExpenseStatus
  reviewedBy?: string
  reviewedAt?: ISODateTime
  decidedBy?: string
  decidedAt?: ISODateTime
  decisionNote?: string
  /** siapa yang mengembalikan terakhir: pic / finance */
  returnedBy?: "pic" | "finance"
  /** koreksi setelah diajukan/disetujui (revisi v1.6, terkunci H+3 setelah kepulangan) */
  editCount?: number
  lastEditedBy?: string
  lastEditedAt?: ISODateTime
  lastEditReason?: string
  createdAt: ISODateTime
}

export interface ExpenseEvent {
  id: string
  expenseId: string
  action: "create" | "submit" | "review" | "approve" | "revision" | "disallow" | "resubmit" | "cancel" | "update" | "edit"
  actor: string
  note?: string
  at: ISODateTime
}

export type HonorMethod = "cash" | "deduction" | "offset" | "migration"
export interface HonorPayment {
  id: string
  docNo: string
  assignmentId: string
  assignmentType: "pic" | "muthowif"
  kloterId: string
  method: HonorMethod
  payerWalletId: string | null
  payeePersonId: string
  amountSar: Money
  paymentDate: ISODate
  status: "requested" | "approved" | "rejected"
  payeeAckStatus?: "pending" | "received" | "not_received"
  payeeAckNote?: string
  payeeAckAt?: ISODateTime
  decidedBy?: string
  decidedAt?: ISODateTime
  decisionNote?: string
  createdBy: string
}

export type CashAccountKey = "BANK_USD" | "CASH_SAR" | "CASH_IDR"

export interface CurrencyExchange {
  id: string
  docNo: string
  exchangeDate: ISODate
  fromAmountUsd: Money
  toCurrency: "SAR" | "IDR"
  toAmount: Money
  bankFeeUsd: Money
  note?: string
  createdBy: string
}

export interface VendorPayment {
  id: string
  docNo: string
  paymentDate: ISODate
  vendorId: string
  paymentKind: "kloter_cost" | "vendor_advance"
  kloterId?: string
  cityId?: string
  categoryId?: string
  paidFrom: CashAccountKey
  currency: Currency
  amountOrig: Money
  description: string
  createdBy: string
}

export interface VendorAdvanceAllocation {
  id: string
  docNo: string
  allocationDate: ISODate
  vendorId: string
  kloterId: string
  cityId: string
  categoryId: string
  currency: Currency
  amountOrig: Money
  note?: string
  createdBy: string
}

export interface TravelReceipt {
  id: string
  docNo: string
  receiptDate: ISODate
  travelId: string
  receiptType: "deposit" | "kloter_payment"
  kloterId?: string
  /** nilai yang masuk ke rekening USD (= amountOrig ÷ fxRate) */
  amountUsd: Money
  /** v1.8: mata uang yang dibayarkan travel; kosong = USD */
  currency?: Currency
  /** v1.8: jumlah dalam mata uang bayar */
  amountOrig?: Money
  /** v1.8: kurs yang diisi Finance: 1 USD = fxRate mata uang bayar */
  fxRate?: Money
  bankReference?: string
  note?: string
  createdBy: string
}

/** v1.8: invoice ke travel, dibuat otomatis dari item kloter memakai template Word kantor.
 *  Invoice = dokumen penagihan saja, TIDAK membuat jurnal (PRD 9.6). Isinya snapshot saat dibuat. */
export interface InvoiceLine {
  description: string
  currency: SalesCurrency
  qty: Money
  unitPrice: Money
  /** qty × harga dalam mata uang baris */
  amount: Money
}
export interface Invoice {
  id: string
  /** mis. 26-06/AIW/001 (YY-MM / kode travel / urut per travel per bulan) */
  docNo: string
  kloterId: string
  travelId: string
  invoiceDate: ISODate
  /** nomor kloter ke-n milik travel tsb, mis. "001" */
  kloterNo: string
  arrivalDate: ISODate
  arrivalTime?: string
  returnDate: ISODate
  returnTime?: string
  pax: number
  lines: InvoiceLine[]
  sarPerUsd: Money
  totalUsdItems: Money
  totalSar: Money
  totalSarUsd: Money
  totalUsd: Money
  status: "issued" | "void"
  voidReason?: string
  voidedBy?: string
  voidedAt?: ISODateTime
  createdBy: string
  createdAt: ISODateTime
}

export interface Refund {
  id: string
  docNo: string
  refundDate: ISODate
  travelId: string
  amountUsd: Money
  source: "deposit" | "overpayment" | "kloter_cancel"
  kloterId?: string
  bankReference?: string
  note?: string
  createdBy: string
}

export interface OfficeExpense {
  id: string
  docNo: string
  expenseDate: ISODate
  accountCode: string
  paidFrom: "CASH_IDR" | "BANK_USD"
  currency: Currency
  amountOrig: Money
  description: string
  createdBy: string
}

export type AccountClass = "asset" | "liability" | "equity" | "revenue" | "cogs" | "expense" | "other"
export interface Account {
  code: string
  name: string
  accountClass: AccountClass
  normalBalance: "debit" | "credit" | null
  isHeader: boolean
  parentCode?: string
  partyType?: "travel" | "person" | "vendor" | "kloter"
  allowedCurrencies: Currency[]
  isMonetaryFx: boolean
  isActive: boolean
  isVirtual?: boolean
}

export type JournalSource =
  | "travel_receipt"
  | "currency_exchange"
  | "wallet_transfer"
  | "fund_intake"
  | "expense"
  | "honor_payment"
  | "muthowif_sweep"
  | "muthowif_honor_adjustment"
  | "vendor_payment"
  | "vendor_advance_allocation"
  | "office_expense"
  | "kloter_revenue"
  | "kloter_cogs"
  | "kloter_cancel"
  | "refund"
  | "fx_revaluation"
  | "manual"
  | "reversal"
  | "opening"
  | "year_close"

export interface JournalLine {
  accountCode: string
  currency: Currency
  amountOrig: Money // + debit, - kredit
  fxRateToUsd: Money
  debitUsd: Money
  creditUsd: Money
  kloterId?: string
  cityId?: string
  partyType?: "travel" | "person" | "vendor"
  partyId?: string
  categoryId?: string
  description?: string
}

export interface JournalEntry {
  id: string
  entryNo: string
  entryDate: ISODate
  sourceType: JournalSource
  sourceId?: string
  sourceDocNo?: string
  ruleCode?: string // J-01..J-33
  memo: string
  status: "posted" | "reversed"
  reversalOfId?: string
  reversedById?: string
  lines: JournalLine[]
  createdBy: string
}

export interface FiscalPeriod {
  period: string // 2026-11
  startDate: ISODate
  endDate: ISODate
  status: "open" | "closed"
  closedAt?: ISODateTime
  closedBy?: string
  reopenedAt?: ISODateTime
  reopenedBy?: string
  reopenReason?: string
}

export interface FxRevaluation {
  id: string
  period: string
  revaluationDate: ISODate
  journalId: string
  isReversed: boolean
  details: {
    accountCode: string
    partyLabel: string
    currency: Currency
    balanceOrig: Money
    bookedUsd: Money
    rate: Money
    targetUsd: Money
    diffUsd: Money
  }[]
}

export interface AuditLog {
  id: string
  at: ISODateTime
  userName: string
  action: "create" | "update" | "status_change" | "login" | "period_reopen" | "delete_blocked"
  tableName: string
  recordLabel: string
  note?: string
}

export interface AppNotification {
  id: string
  recipientPersonId?: string
  recipientRole?: Role
  template: string
  title: string
  body: string
  href?: string
  read: boolean
  at: ISODateTime
}

export interface Settings {
  companyName: string
  settlementDays: number
  noReceiptLimitSar: Money
  walletAgeWarnDays: number
  walletAgeAlertDays: number
  expenseDateToleranceDays: number
  rateMaxLookbackDays: number
  /** v1.8: kurs tetap SAR per 1 USD untuk item penjualan SAR (default 3,75) */
  sarPerUsd?: Money
}

export interface DB {
  version: number
  today: ISODate
  settings: Settings
  users: User[]
  cities: City[]
  travels: Travel[]
  persons: Person[]
  vendors: Vendor[]
  categories: ExpenseCategory[]
  packages: Package[]
  packagePrices: PackagePrice[]
  honorRates: HonorRate[]
  exchangeRates: ExchangeRate[]
  kloters: Kloter[]
  kloterItems: KloterItem[]
  kloterHistory: KloterStatusHistory[]
  picAssignments: PicAssignment[]
  muthowifAssignments: MuthowifAssignment[]
  muthowifSweeps: MuthowifSweep[]
  muthowifHonorAdjustments: MuthowifHonorAdjustment[]
  honorManual: HonorManualEntitlement[]
  wallets: Wallet[]
  /** legacy (≤ v1.8): fitur kirim dana dihapus di v1.9, data lama tetap dibaca */
  transfers: WalletTransfer[]
  /** v1.9 */
  fundIntakes: FundIntake[]
  expenseReports: ExpenseReport[]
  expenses: Expense[]
  expenseEvents: ExpenseEvent[]
  honorPayments: HonorPayment[]
  currencyExchanges: CurrencyExchange[]
  vendorPayments: VendorPayment[]
  vendorAllocations: VendorAdvanceAllocation[]
  travelReceipts: TravelReceipt[]
  refunds: Refund[]
  /** v1.8 */
  invoices: Invoice[]
  officeExpenses: OfficeExpense[]
  accounts: Account[]
  manualJournals: JournalEntry[]
  /** Saldo awal pembukuan (J-23). Kosong/undefined = tidak ada saldo awal. */
  openingBalance?: { date: ISODate; lines: { accountCode: string; currency: Currency; amountOrig: Money }[] }
  fiscalPeriods: FiscalPeriod[]
  revaluations: FxRevaluation[]
  auditLogs: AuditLog[]
  notifications: AppNotification[]
  sequences: Record<string, number>
}
