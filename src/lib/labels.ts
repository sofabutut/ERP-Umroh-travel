import type { JournalSource } from "./types"

export const SOURCE_LABEL: Record<JournalSource, string> = {
  travel_receipt: "Penerimaan travel",
  currency_exchange: "Tukar valuta",
  wallet_transfer: "Transfer dana (lama)",
  fund_intake: "Dana masuk lapangan",
  expense: "Pengeluaran",
  honor_payment: "Honor",
  muthowif_sweep: "Sisa operasional muthowif",
  muthowif_honor_adjustment: "Koreksi honor muthowif",
  vendor_payment: "Bayar vendor",
  vendor_advance_allocation: "Alokasi uang muka",
  office_expense: "Biaya kantor",
  kloter_revenue: "Pendapatan kloter",
  kloter_cogs: "Pemindahan HPP",
  kloter_cancel: "Kloter batal",
  refund: "Refund",
  fx_revaluation: "Revaluasi",
  manual: "Manual",
  reversal: "Reversal",
  opening: "Saldo awal",
  year_close: "Tutup tahun",
}
