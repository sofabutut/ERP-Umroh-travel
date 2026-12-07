// Penulis file Excel (.xlsx) minimal tanpa dependensi: beberapa sheet, header tebal,
// angka uang sebagai angka (format #,##0.00) supaya bisa dijumlah di Excel.

import { zip } from "./zip"

export type XlsxCell = string | number | null | undefined
export interface XlsxSheet {
  name: string
  rows: XlsxCell[][]
  /** indeks baris (0-based) yang ditebalkan, mis. header tabel */
  boldRows?: number[]
  /** bekukan baris di atas indeks ini (mis. 1 = header tetap terlihat) */
  freezeRows?: number
}

const MONEY_RE = /^-?\d+\.\d{2}$/

const esc = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    // karakter kontrol tidak valid di XML
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")

function colName(i: number) {
  let s = ""
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s
  return s
}

function sheetXml(sh: XlsxSheet) {
  const bold = new Set(sh.boldRows ?? [])
  const widths: number[] = []
  const rows = sh.rows
    .map((r, ri) => {
      const cells = r
        .map((v, ci) => {
          if (v === null || v === undefined || v === "") return ""
          const ref = `${colName(ci)}${ri + 1}`
          const isNum = typeof v === "number" || (typeof v === "string" && MONEY_RE.test(v))
          const len = String(v).length + (isNum ? 3 : 0)
          widths[ci] = Math.max(widths[ci] ?? 8, Math.min(60, len + 2))
          const b = bold.has(ri)
          if (isNum) {
            const n = typeof v === "number" ? v : Number(v)
            const money = typeof v === "string" || !Number.isInteger(n)
            const style = money ? (b ? 3 : 2) : b ? 1 : 0
            return `<c r="${ref}"${style ? ` s="${style}"` : ""}><v>${n}</v></c>`
          }
          return `<c r="${ref}" t="inlineStr"${b ? ' s="1"' : ""}><is><t xml:space="preserve">${esc(String(v))}</t></is></c>`
        })
        .join("")
      return `<row r="${ri + 1}">${cells}</row>`
    })
    .join("")
  const cols = widths.length ? `<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w ?? 8}" customWidth="1"/>`).join("")}</cols>` : ""
  const freeze = sh.freezeRows
    ? `<sheetViews><sheetView workbookViewId="0"><pane ySplit="${sh.freezeRows}" topLeftCell="A${sh.freezeRows + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`
    : ""
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${freeze}${cols}<sheetData>${rows}</sheetData></worksheet>`
}

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.00"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="164" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`

function safeSheetName(name: string, used: Set<string>) {
  let n = name.replace(/[[\]:*?/\\]/g, " ").trim().slice(0, 31) || "Sheet"
  let i = 2
  while (used.has(n.toLowerCase())) n = `${n.slice(0, 28)} ${i++}`
  used.add(n.toLowerCase())
  return n
}

/** Susun workbook .xlsx (byte). Dipisah dari unduhan supaya bisa diuji. */
export function buildXlsx(sheets: XlsxSheet[]): Uint8Array {
  const used = new Set<string>()
  const names = sheets.map((s) => safeSheetName(s.name, used))
  const files = [
    {
      name: "[Content_Types].xml",
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${names.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`,
    },
    {
      name: "_rels/.rels",
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    },
    {
      name: "xl/workbook.xml",
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${names.map((n, i) => `<sheet name="${esc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`,
    },
    {
      name: "xl/_rels/workbook.xml.rels",
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${names.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${names.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    },
    { name: "xl/styles.xml", data: STYLES },
    ...sheets.map((s, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, data: sheetXml(s) })),
  ]
  return zip(files)
}

/** Unduh workbook sebagai file .xlsx (hanya di browser). */
export function downloadXlsx(fileName: string, sheets: XlsxSheet[]) {
  const bytes = buildXlsx(sheets)
  const blob = new Blob([bytes as BlobPart], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" })
  const a = document.createElement("a")
  a.href = URL.createObjectURL(blob)
  a.download = `${fileName.replace(/[\\/:*?"<>|]/g, "-")}.xlsx`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
