// Invoice travel otomatis (revisi v1.8) — data dari item kloter, tampilan dari template Word kantor
// `public/invoice/template-invoice.docx` (salinan "CONTOH INVOICE 4BROTHERS.docx").
// Ganti file template itu untuk mengubah desain; struktur tabelnya harus tetap sama (lihat fillInvoiceDocx).
import Decimal from "decimal.js"
import { format, parseISO } from "date-fns"
import { id as localeId } from "date-fns/locale"
import { D, formatNumber, m2 } from "./money"
import { daysBetween } from "./dates"
import { itemCurrency, itemLineOrig, itemLineUsd, itemUnitPrice, sarPerUsdOf } from "./sales"
import { unzip, zip } from "./zip"
import type { DB, Invoice, InvoiceLine, Kloter } from "./types"

export const INVOICE_TEMPLATE_URL = "/invoice/template-invoice.docx"
export const INVOICE_LETTERHEAD_URL = "/invoice/kop-surat.jpg"

/** "13 Juni 2026" */
export const fmtDateLong = (iso?: string) => (iso ? format(parseISO(iso), "d MMMM yyyy", { locale: localeId }) : "—")
/** "13 Juni 2026 - 06:10" (jam kosong → hanya tanggal) */
export const fmtDateTimeLong = (iso: string, time?: string) => `${fmtDateLong(iso)}${time ? ` - ${time}` : ""}`
/** Kurs tampil apa adanya: 3,75 / 3,7512 */
export const fmtRate = (v: string) => formatNumber(v, Math.max(2, (D(v).decimalPlaces())))

/** Nomor kloter ke-n milik travel (urutan pembuatan), mis. "001". */
export function kloterNoForTravel(db: DB, k: Kloter) {
  const same = db.kloters.filter((x) => x.travelId === k.travelId).sort((a, b) => a.code.localeCompare(b.code))
  return String(same.findIndex((x) => x.id === k.id) + 1).padStart(3, "0")
}

/** Nomor invoice: YY-MM/KODETRAVEL/urut (per travel per bulan), mis. 26-06/AIW/001. */
export function invoiceSeqKey(travelCode: string, invoiceDate: string) {
  return `INV:${travelCode}:${invoiceDate.slice(2, 7)}`
}
export function formatInvoiceNo(travelCode: string, invoiceDate: string, seq: number) {
  return `${invoiceDate.slice(2, 4)}-${invoiceDate.slice(5, 7)}/${travelCode}/${String(seq).padStart(3, "0")}`
}

/** Hitung isi invoice dari item kloter saat ini (belum disimpan). */
export function buildInvoiceContent(db: DB, k: Kloter) {
  const items = db.kloterItems.filter((i) => i.kloterId === k.id).sort((a, b) => a.lineNo - b.lineNo)
  const lines: InvoiceLine[] = items.map((i) => ({ description: i.description, currency: itemCurrency(i), qty: m2(i.qty), unitPrice: m2(itemUnitPrice(i)), amount: m2(itemLineOrig(i)) }))
  const usd = items.filter((i) => itemCurrency(i) === "USD")
  const sar = items.filter((i) => itemCurrency(i) === "SAR")
  const totalUsdItems = usd.reduce((a, i) => a.plus(itemLineOrig(i)), new Decimal(0))
  const totalSar = sar.reduce((a, i) => a.plus(itemLineOrig(i)), new Decimal(0))
  const totalSarUsd = sar.reduce((a, i) => a.plus(itemLineUsd(i)), new Decimal(0))
  return {
    lines,
    sarPerUsd: m2(sarPerUsdOf(db, k)),
    totalUsdItems: m2(totalUsdItems),
    totalSar: m2(totalSar),
    totalSarUsd: m2(totalSarUsd),
    totalUsd: m2(totalUsdItems.plus(totalSarUsd)),
  }
}

/** true bila item / kurs kloter sudah berubah sejak invoice dibuat. */
export function invoiceOutdated(db: DB, inv: Invoice) {
  const k = db.kloters.find((x) => x.id === inv.kloterId)
  if (!k) return false
  const now = buildInvoiceContent(db, k)
  return now.totalUsd !== inv.totalUsd || now.lines.length !== inv.lines.length || now.sarPerUsd !== inv.sarPerUsd
}

export const invoiceDuration = (inv: Pick<Invoice, "arrivalDate" | "returnDate">) => daysBetween(inv.arrivalDate, inv.returnDate)

// ---------------- Pengisian template Word ----------------

const xmlEsc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")
const WHITE = '<w:color w:val="FFFFFF" w:themeColor="background1"/>'
const DARK = '<w:color w:val="262626"/>'
const KEEP = "\u0000KEEP_WHITE\u0000"

/** Kecerahan relatif warna hex (0 = hitam, 1 = putih). */
function luminance(hex: string) {
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}

const RE_TABLE = /<w:tbl>[\s\S]*?<\/w:tbl>/g
const RE_ROW = /<w:tr[ >][\s\S]*?<\/w:tr>/g
const RE_CELL = /<w:tc>[\s\S]*?<\/w:tc>/g
const RE_RUN = /<w:r(?: [^>]*)?>[\s\S]*?<\/w:r>/g

/** Ganti seluruh isi teks sebuah sel (paragraf pertama), mempertahankan format paragrafnya. */
function setCellText(tc: string, text: string) {
  const pStart = tc.search(/<w:p[ >]/)
  if (pStart < 0) return tc
  const pEnd = tc.indexOf("</w:p>", pStart)
  let p = tc.slice(pStart, pEnd)
  const rPr = p.match(/<w:pPr>[\s\S]*?(<w:rPr>[\s\S]*?<\/w:rPr>)[\s\S]*?<\/w:pPr>/)?.[1] ?? ""
  p = p.replace(RE_RUN, "").replace(/<w:proofErr[^>]*\/>/g, "")
  const run = text ? `<w:r>${rPr}<w:t xml:space="preserve">${xmlEsc(text)}</w:t></w:r>` : ""
  // paragraf lain di sel yang sama dibuang supaya isinya tidak dobel
  const rest = tc.slice(pEnd + "</w:p>".length).replace(/<w:p[ >][\s\S]*?<\/w:p>/g, "")
  return tc.slice(0, pStart) + p + run + "</w:p>" + rest
}

/** Isi sel-sel baris; `undefined` = biarkan. */
function fillRow(tr: string, values: (string | undefined)[]) {
  let i = 0
  return tr.replace(RE_CELL, (tc) => {
    const v = values[i++]
    return v === undefined ? tc : setCellText(tc, v)
  })
}

/** ID paragraf Word harus unik → buang dari baris hasil salinan. */
const stripIds = (xml: string) => xml.replace(/ w14:(paraId|textId)="[^"]*"/g, "")

const rowsOf = (tbl: string) => tbl.match(RE_ROW) ?? []
const cellTexts = (tr: string) => (tr.match(RE_CELL) ?? []).map((c) => [...c.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]).join("").trim())

function replaceRows(tbl: string, rows: string[]) {
  const first = tbl.search(RE_ROW)
  const lastMatch = [...tbl.matchAll(RE_ROW)].at(-1)!
  const end = lastMatch.index! + lastMatch[0].length
  return tbl.slice(0, first) + rows.join("") + tbl.slice(end)
}

/** Kolom harga di template terlalu sempit untuk "1.100,00" (terlipat). Lebar kolom digeser dari deskripsi
 *  ke harga & jumlah: grid 6 kolom [deskripsi, qty, kode, harga, kode, jumlah] dalam twip. */
const ITEM_COL_DELTA = [-400, 0, 0, 300, 0, 100]
function widenPriceColumns(tbl: string) {
  const grid = [...tbl.matchAll(/<w:gridCol w:w="(\d+)"\/>/g)].map((m) => Number(m[1]))
  if (grid.length !== 6 || grid[0]! - 400 < 2000) return tbl
  const next = grid.map((w, i) => w + ITEM_COL_DELTA[i]!)
  const total = next.reduce((a, b) => a + b, 0)
  let gi = 0
  let out = tbl.replace(/<w:gridCol w:w="\d+"\/>/g, () => `<w:gridCol w:w="${next[gi++]}"/>`)
  // lebar sel (persen ×50) dihitung ulang dari kolom grid yang dicakup (gridSpan)
  out = out.replace(RE_ROW, (tr) => {
    let col = 0
    return tr.replace(RE_CELL, (tc) => {
      const span = Number(tc.match(/<w:gridSpan w:val="(\d+)"\/>/)?.[1] ?? 1)
      const w = next.slice(col, col + span).reduce((a, b) => a + b, 0)
      col += span
      return tc.replace(/<w:tcW w:w="\d+" w:type="pct"\/>/, `<w:tcW w:w="${Math.round((w / total) * 5000)}" w:type="pct"/>`)
    })
  })
  return out
}

/** Tabel item (Biaya USD / Biaya SAR): header tetap, baris data dibuat ulang dari baris contoh template. */
function fillItemTable(tbl: string, lines: InvoiceLine[], currency: "USD" | "SAR") {
  const rows = rowsOf(tbl)
  if (rows.length < 2) throw new Error("Tabel item di template harus punya baris header + minimal 1 baris contoh")
  const head = rows[0]!
  const mid = rows[1]!
  const last = rows[rows.length - 1]! // baris terakhir punya garis bawah tabel
  const body = lines.map((l, i) => stripIds(fillRow(i === lines.length - 1 ? last : mid, [l.description, formatNumber(l.qty, D(l.qty).isInteger() ? 0 : 2), currency, formatNumber(l.unitPrice), currency, formatNumber(l.amount)])))
  return widenPriceColumns(replaceRows(tbl, [head, ...body]))
}

/** Isi template: tabel 0 = info, 1 = Biaya USD, 2 = Biaya SAR, 3 = total, 4 = tanda tangan. */
export function fillInvoiceDocumentXml(xml: string, inv: Invoice, travelName: string) {
  const tables = xml.match(RE_TABLE) ?? []
  if (tables.length < 4) throw new Error("Struktur template invoice tidak dikenali (butuh tabel info, Biaya USD, Biaya SAR, total)")
  const usdLines = inv.lines.filter((l) => l.currency === "USD")
  const sarLines = inv.lines.filter((l) => l.currency === "SAR")
  const out: string[] = []

  // 0 · info
  const info = rowsOf(tables[0]!)
  const infoRows = info.map((tr) => {
    const t = cellTexts(tr)
    if (t[0] === "Kepada") return fillRow(tr, [undefined, `: ${travelName}`, undefined, `: ${inv.docNo}`])
    if (t[0] === "Kloter") return fillRow(tr, [undefined, `: ${inv.kloterNo}`, undefined, `: ${fmtDateLong(inv.invoiceDate)}`])
    if (t[0] === "Kedatangan") return fillRow(tr, [undefined, `: ${fmtDateTimeLong(inv.arrivalDate, inv.arrivalTime)}`])
    if (t[0] === "Kepulangan") return fillRow(tr, [undefined, `: ${fmtDateTimeLong(inv.returnDate, inv.returnTime)}`])
    if (/hari/.test(t[1] ?? "")) return fillRow(tr, [undefined, `: ${invoiceDuration(inv)} hari`])
    return tr
  })
  const [tInfo, tUsd, tSar, tTotal] = tables as [string, string, string, string]
  out.push(replaceRows(tInfo, infoRows))
  out.push(usdLines.length ? fillItemTable(tUsd, usdLines, "USD") : "")
  out.push(sarLines.length ? fillItemTable(tSar, sarLines, "SAR") : "")

  // 3 · total
  const totRows = rowsOf(tTotal).map((tr) => {
    const t = cellTexts(tr)
    const n = t.length
    const at = (v: string) => Array.from({ length: n }, (_, i) => (i === n - 1 ? v : undefined))
    if (t.includes("Jumlah USD")) return fillRow(tr, at(formatNumber(inv.totalUsdItems)))
    if (t.includes("Jumlah SAR")) return fillRow(tr, at(formatNumber(inv.totalSar)))
    if (t.includes("Kurs")) return fillRow(tr, at(fmtRate(inv.sarPerUsd)))
    if (t.includes("Total")) return fillRow(tr, at(formatNumber(inv.totalUsd)))
    return tr
  })
  out.push(replaceRows(tTotal, totRows))

  let i = 0
  let doc = xml.replace(RE_TABLE, (tbl) => (i < 4 ? out[i++] : tbl))
  // judul "Biaya USD" / "Biaya SAR" ikut dibuang bila tabelnya kosong
  if (!usdLines.length) doc = doc.replace(/<w:p[ >](?:(?!<\/w:p>)[\s\S])*?Biaya USD[\s\S]*?<\/w:p>/, "")
  if (!sarLines.length) doc = doc.replace(/<w:p[ >](?:(?!<\/w:p>)[\s\S])*?Biaya SAR[\s\S]*?<\/w:p>/, "")

  // Template memakai teks putih (tidak terlihat saat dicetak). Teks isian dibuat gelap;
  // hanya sel berlatar gelap (header tabel krem tua) yang tetap putih.
  doc = doc.replace(RE_CELL, (tc) => {
    const fill = tc.match(/<w:shd [^>]*w:fill="([0-9A-Fa-f]{6})"/)?.[1]
    return fill && luminance(fill) < 0.8 ? tc.split(WHITE).join(KEEP) : tc
  })
  doc = doc.split(WHITE).join(DARK).split(KEEP).join(WHITE)
  return doc
}

/** Isi template .docx → byte .docx baru. */
export async function buildInvoiceDocx(template: Uint8Array, inv: Invoice, travelName: string): Promise<Uint8Array> {
  const entries = await unzip(template)
  const docEntry = entries.find((e) => e.name === "word/document.xml")
  if (!docEntry) throw new Error("Template bukan dokumen Word (.docx)")
  const xml = new TextDecoder().decode(docEntry.data)
  const filled = fillInvoiceDocumentXml(xml, inv, travelName)
  return zip(entries.map((e) => (e === docEntry ? { name: e.name, data: filled } : e)))
}

/** Unduh invoice sebagai .docx dari template (browser). */
export async function downloadInvoiceDocx(inv: Invoice, travelName: string) {
  const res = await fetch(INVOICE_TEMPLATE_URL)
  if (!res.ok) throw new Error("Template invoice tidak ditemukan (public/invoice/template-invoice.docx)")
  const bytes = await buildInvoiceDocx(new Uint8Array(await res.arrayBuffer()), inv, travelName)
  const blob = new Blob([bytes as BlobPart], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" })
  const a = document.createElement("a")
  a.href = URL.createObjectURL(blob)
  a.download = `Invoice ${inv.docNo.replace(/[\\/:*?"<>|]/g, "-")} - ${travelName}.docx`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
