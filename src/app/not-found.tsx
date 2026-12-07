import Link from "next/link"

export default function NotFound() {
  return (
    <div className="grid min-h-dvh place-items-center px-4 text-center">
      <div>
        <p className="font-mono text-sm text-muted-foreground">404</p>
        <h1 className="mt-1 text-2xl font-semibold">Halaman tidak ditemukan</h1>
        <p className="mt-1 text-sm text-muted-foreground">Data mungkin bukan milik Anda atau sudah tidak ada.</p>
        <Link href="/" className="mt-4 inline-flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground">Ke beranda</Link>
      </div>
    </div>
  )
}
