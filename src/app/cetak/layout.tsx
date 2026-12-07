import { RoleGate } from "@/components/shared/role-gate"

/** Halaman cetak (tanpa sidebar) — hanya untuk pengguna kantor. */
export default function PrintLayout({ children }: { children: React.ReactNode }) {
  return <RoleGate area="office">{children}</RoleGate>
}
