import { OfficeShell } from "@/components/office/office-shell"
import { RoleGate } from "@/components/shared/role-gate"

export default function OfficeLayout({ children }: { children: React.ReactNode }) {
  return (
    <RoleGate area="office">
      <OfficeShell>{children}</OfficeShell>
    </RoleGate>
  )
}
