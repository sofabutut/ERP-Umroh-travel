// v1.7: ekspor pengeluaran satu kloter ke Excel (.xlsx) — ringkasan + rincian per sheet.
import Decimal from "decimal.js"
import { statusLabel } from "@/components/shared/status-badge"
import { categoryName, cityName, isMuthowif, kloterOf, muthowifFundings, personName, travelOf, walletLabel } from "@/lib/selectors"
import { PHASE_LABEL, positionFullLabel } from "@/lib/positions"
import { D, m2 } from "@/lib/money"
import { downloadXlsx, type XlsxCell, type XlsxSheet } from "@/lib/xlsx"
import type { DB } from "@/lib/types"

const COUNTED = (s: string) => !["cancelled", "disallowed", "draft"].includes(s)

export function exportKloterExpenses(db: DB, kloterId: string, printedBy?: string) {
  const k = kloterOf(db, kloterId)
  if (!k) return
  const exps = db.expenses.filter((e) => e.kloterId === kloterId).sort((a, b) => a.expenseDate.localeCompare(b.expenseDate) || a.docNo.localeCompare(b.docNo))
  const fund = muthowifFundings(db, { kloterId })
  const vps = db.vendorPayments.filter((v) => v.kloterId === kloterId)
  const vaa = db.vendorAllocations.filter((v) => v.kloterId === kloterId)
  // posisi: dari baris pengeluaran, atau posisi tetap akun PIC (v1.7)
  const posOf = (e: (typeof exps)[0]) => e.picPosition ?? (isMuthowif(db, e.personId) ? undefined : db.persons.find((p) => p.id === e.personId)?.picPosition)
  const kop: XlsxCell[][] = [
    [db.settings.companyName],
    [`Pengeluaran kloter ${k.code}`],
    [`${travelOf(db, k.travelId)?.name ?? ""} · ${k.label ?? ""} · ${k.arrivalDate} s.d. ${k.returnDate} · ${k.pax} pax · status ${statusLabel(k.status)}`],
    [`Diunduh ${db.today}${printedBy ? ` oleh ${printedBy}` : ""}`],
    [],
  ]

  // ---- ringkasan per kategori × kelompok pelaporan ----
  const groups = ["arrival", "return", "muthowif"] as const
  const byCat = new Map<string, Record<(typeof groups)[number], Decimal>>()
  for (const e of exps.filter((x) => COUNTED(x.status))) {
    const g = isMuthowif(db, e.personId) ? "muthowif" : (e.reportPhase ?? "arrival")
    const row = byCat.get(e.categoryId) ?? { arrival: new Decimal(0), return: new Decimal(0), muthowif: new Decimal(0) }
    row[g] = row[g].plus(D(e.amountSar))
    byCat.set(e.categoryId, row)
  }
  const tot = { arrival: new Decimal(0), return: new Decimal(0), muthowif: new Decimal(0) }
  const catRows: XlsxCell[][] = [...byCat.entries()].map(([c, r]) => {
    groups.forEach((g) => (tot[g] = tot[g].plus(r[g])))
    return [categoryName(db, c), m2(r.arrival), m2(r.return), m2(r.muthowif), m2(r.arrival.plus(r.return).plus(r.muthowif))]
  })
  const fundTotal = fund.filter((t) => t.status === "confirmed").reduce((a, t) => a.plus(D(t.amountSar)), new Decimal(0))
  const statusTotals = new Map<string, Decimal>()
  for (const e of exps) statusTotals.set(e.status, (statusTotals.get(e.status) ?? new Decimal(0)).plus(D(e.amountSar)))
  const header = 5
  const catHeader = header + 1
  const catEnd = catHeader + 1 + catRows.length
  const summary: XlsxCell[][] = [
    ...kop,
    ["Ringkasan pengeluaran lapangan (diajukan, direview & disetujui; tanpa draft/batal/ditolak) — SAR"],
    ["Kategori", "Pelaporan kedatangan (PIC)", "Pelaporan kepulangan (PIC)", "Muthowif", "Total"],
    ...catRows,
    ["Total", m2(tot.arrival), m2(tot.return), m2(tot.muthowif), m2(tot.arrival.plus(tot.return).plus(tot.muthowif))],
    [],
    ["Dana operasional ke muthowif (otomatis jadi biaya kloter)", m2(fundTotal)],
    [],
    ["Per status (semua baris)", "Jumlah SAR", "Baris"],
    ...[...statusTotals.entries()].map(([s, v]) => [statusLabel(s), m2(v), exps.filter((e) => e.status === s).length]),
  ]
  const statusHeader = catEnd + 4

  const sheets: XlsxSheet[] = [
    { name: "Ringkasan", rows: summary, boldRows: [0, 1, header, catHeader, catEnd, statusHeader] },
    {
      name: "Pengeluaran lapangan",
      freezeRows: 1,
      boldRows: [0],
      rows: [
        ["No. dokumen", "Tanggal", "Pelaporan", "Oleh (akun)", "Peran", "Posisi", "Kota", "Kategori", "Keterangan", "Vendor", "Nota", "Alasan tanpa nota", "Jumlah (SAR)", "Status", "Review PIC", "Diputuskan oleh", "Catatan keputusan", "Dikoreksi (×)", "Koreksi terakhir"],
        ...exps.map((e) => [
          e.docNo,
          e.expenseDate,
          e.reportPhase ? PHASE_LABEL[e.reportPhase] : "— (muthowif)",
          personName(db, e.personId),
          isMuthowif(db, e.personId) ? "Muthowif" : "PIC",
          posOf(e) ? positionFullLabel(db, posOf(e)) : "",
          cityName(db, e.cityId),
          categoryName(db, e.categoryId),
          e.description,
          db.vendors.find((v) => v.id === e.vendorId)?.name ?? "",
          e.hasReceipt ? `Ada (${e.photoCount} foto)` : "Tanpa nota",
          e.noReceiptReason ?? "",
          e.amountSar,
          statusLabel(e.status),
          e.reviewedBy ?? "",
          e.decidedBy ?? "",
          e.decisionNote ?? "",
          e.editCount ?? 0,
          e.editCount ? `${e.lastEditedBy}: ${e.lastEditReason}` : "",
        ]),
      ],
    },
    {
      name: "Dana ke muthowif",
      freezeRows: 1,
      boldRows: [0],
      rows: [
        ["No. dokumen", "Tanggal", "Dari", "Ke", "Catatan", "Status", "Jumlah (SAR)"],
        ...fund.map((t) => [t.docNo, (t.respondedAt ?? t.requestedAt).slice(0, 10), walletLabel(db, t.fromWalletId), walletLabel(db, t.toWalletId), t.note ?? "", t.status === "confirmed" ? "Tercatat otomatis" : statusLabel(t.status), t.amountSar]),
      ],
    },
    {
      name: "Dibayar dari kantor",
      freezeRows: 1,
      boldRows: [0],
      rows: [
        ["No. dokumen", "Tanggal", "Vendor", "Jenis", "Kategori", "Keterangan", "Mata uang", "Jumlah"],
        ...vps.map((v) => [v.docNo, v.paymentDate, db.vendors.find((x) => x.id === v.vendorId)?.name ?? "", "Bayar vendor", categoryName(db, v.categoryId), v.description, v.currency, v.amountOrig]),
        ...vaa.map((v) => [v.docNo, v.allocationDate, db.vendors.find((x) => x.id === v.vendorId)?.name ?? "", "Alokasi uang muka vendor", categoryName(db, v.categoryId), v.note ?? "", v.currency, v.amountOrig]),
      ],
    },
  ]
  downloadXlsx(`Pengeluaran ${k.code}`, sheets)
}
