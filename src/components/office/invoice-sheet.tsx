"use client"

/* eslint-disable @next/next/no-img-element */
import { formatNumber, D } from "@/lib/money"
import { fmtDateLong, fmtDateTimeLong, fmtRate, invoiceDuration, INVOICE_LETTERHEAD_URL } from "@/lib/invoice"
import type { Invoice, InvoiceLine } from "@/lib/types"

/** Lembar invoice A4 meniru template Word "CONTOH INVOICE 4BROTHERS" (kop surat = gambar satu halaman penuh).
 *  Dipakai untuk pratinjau & cetak / simpan PDF dari browser. Versi Word diunduh dari template aslinya. */
export function InvoiceSheet({ inv, travelName }: { inv: Invoice; travelName: string }) {
  const usd = inv.lines.filter((l) => l.currency === "USD")
  const sar = inv.lines.filter((l) => l.currency === "SAR")
  return (
    <article className="invoice-sheet @container relative mx-auto aspect-[210/297] w-full max-w-[210mm] overflow-hidden bg-white text-[#262626] shadow-lg print:shadow-none" style={{ fontFamily: "Calibri, Carlito, 'Segoe UI', sans-serif" }} aria-label={`Invoice ${inv.docNo}`}>
      <img src={INVOICE_LETTERHEAD_URL} alt="" className="pointer-events-none absolute inset-0 size-full select-none" aria-hidden />
      {inv.status === "void" && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center" aria-hidden>
          <span className="-rotate-30 rounded-lg border-8 border-red-600/50 px-8 py-2 text-[64px] font-black tracking-widest text-red-600/50">BATAL</span>
        </div>
      )}
      <div className="absolute inset-x-[12%] top-[15.4%] text-[1.512cqw] leading-snug">
        <h1 className="mb-[3%] text-center text-[2.1em] font-bold tracking-wide">INVOICE</h1>
        <div className="mb-[3%] grid grid-cols-[1fr_auto] gap-x-8">
          <dl className="grid grid-cols-[7.5em_1fr] gap-y-[0.15em]">
            <dt>Kepada</dt><dd>: {travelName}</dd>
            <dt>Kloter</dt><dd>: {inv.kloterNo}</dd>
            <dt>Kedatangan</dt><dd>: {fmtDateTimeLong(inv.arrivalDate, inv.arrivalTime)}</dd>
            <dt>Kepulangan</dt><dd>: {fmtDateTimeLong(inv.returnDate, inv.returnTime)}</dd>
            <dt /><dd>: {invoiceDuration(inv)} hari</dd>
          </dl>
          <dl className="grid h-fit grid-cols-[6.5em_auto] gap-y-[0.15em]">
            <dt>No. Invoice</dt><dd>: {inv.docNo}</dd>
            <dt>Tanggal</dt><dd>: {fmtDateLong(inv.invoiceDate)}</dd>
          </dl>
        </div>
        {usd.length > 0 && <ItemTable title="Biaya USD" currency="USD" lines={usd} />}
        {sar.length > 0 && <ItemTable title="Biaya SAR" currency="SAR" lines={sar} />}
        <table className="mb-[3%] ml-auto w-[42%] border-collapse">
          <tbody>
            <TotRow first label="Jumlah USD" code="USD" v={formatNumber(inv.totalUsdItems)} />
            <TotRow label="Jumlah SAR" code="SAR" v={formatNumber(inv.totalSar)} />
            <TotRow label="Kurs" code="" v={fmtRate(inv.sarPerUsd)} />
            <tr className="font-bold">
              <td className="py-[0.25em] pr-[0.6em] text-right">Total</td>
              <td className="border-y border-l border-[#7f7f7f] bg-[#F4F3EC] px-[0.6em] py-[0.25em]">USD</td>
              <td className="border-y border-r border-[#7f7f7f] bg-[#F4F3EC] px-[0.6em] py-[0.25em] text-right">{formatNumber(inv.totalUsd)}</td>
            </tr>
          </tbody>
        </table>
        <p className="mb-[2%]">Demikian informasi biaya ini kami sampaikan. Atas perhatian dan kerjasamanya kami mengucapkan terima kasih.</p>
        <p>Note:</p>
        <ol className="mb-[3%] list-decimal pl-[3.5em]">
          <li>Harga serta fasilitasnya dapat berubah sewaktu-waktu tergantung kondisi dan situasi di Saudi Arabia.</li>
          <li>Harga tiket kereta cepat dapat berubah sewaktu-waktu dikarenakan seat yang terbatas pada waktu pembelian. Berdasarkan pembaruan manifest kereta, dan tambahan jumlah pax.</li>
        </ol>
        <div className="ml-auto w-[36%] text-center">
          <p>4brothers Hajj &amp; Umrah Services</p>
          <div className="h-[9em]" />
          <p className="border-t border-black pt-[0.2em] font-bold italic">Finance</p>
        </div>
      </div>
    </article>
  )
}

function ItemTable({ title, currency, lines }: { title: string; currency: "USD" | "SAR"; lines: InvoiceLine[] }) {
  const head = "bg-[#CAC3A2] px-[0.6em] py-[0.25em] font-bold text-white"
  return (
    <section className="mb-[3%]">
      <p className="mb-[0.3em] font-bold">{title}</p>
      <table className="w-full border-collapse border border-[#7f7f7f]">
        <thead>
          <tr>
            <th className={`${head} w-[51%] text-center`}>Deskripsi</th>
            <th className={`${head} w-[9%] text-center`}>Qty</th>
            <th className={`${head} text-center`} colSpan={2}>Harga</th>
            <th className={`${head} text-center`} colSpan={2}>Jumlah</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l, i) => (
            <tr key={i}>
              <td className="border-r border-[#7f7f7f] px-[0.6em] py-[0.25em]">{l.description}</td>
              <td className="border-r border-[#7f7f7f] px-[0.6em] py-[0.25em] text-center">{formatNumber(l.qty, D(l.qty).isInteger() ? 0 : 2)}</td>
              <td className="pl-[0.6em]">{currency}</td>
              <td className="border-r border-[#7f7f7f] px-[0.6em] text-right">{formatNumber(l.unitPrice)}</td>
              <td className="pl-[0.6em]">{currency}</td>
              <td className="px-[0.6em] text-right">{formatNumber(l.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

function TotRow({ label, code, v, first }: { label: string; code: string; v: string; first?: boolean }) {
  const top = first ? "border-t" : ""
  return (
    <tr>
      <td className="py-[0.25em] pr-[0.6em] text-right">{label}</td>
      <td className={`border-l border-[#7f7f7f] px-[0.6em] py-[0.25em] ${top}`}>{code}</td>
      <td className={`border-r border-[#7f7f7f] px-[0.6em] py-[0.25em] text-right ${top}`}>{v}</td>
    </tr>
  )
}
