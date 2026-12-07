import { FieldShell } from "@/components/field/field-shell"
import { RoleGate } from "@/components/shared/role-gate"

export default function FieldLayout({ children }: { children: React.ReactNode }) {
  return (
    <RoleGate area="field">
      <FieldShell>{children}</FieldShell>
    </RoleGate>
  )
}
