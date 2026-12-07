"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Loader2 } from "lucide-react"
import { useStore } from "@/lib/store"
import { homeOf, isFieldUser, isOfficeUser } from "@/lib/permissions"

/** Guard sisi klien untuk demo. Penegakan sesungguhnya nanti di server (PRD 4: "wajib dicek di server"). */
export function RoleGate({ area, children }: { area: "office" | "field"; children: React.ReactNode }) {
  const { user, ready } = useStore()
  const router = useRouter()
  const allowed = area === "office" ? isOfficeUser(user) : isFieldUser(user)
  React.useEffect(() => {
    if (!ready) return
    if (!user) router.replace("/login")
    else if (!allowed) router.replace(homeOf(user))
  }, [ready, user, allowed, router])
  if (!ready || !user || !allowed)
    return (
      <div className="grid min-h-dvh place-items-center text-muted-foreground" role="status">
        <Loader2 className="size-6 animate-spin" aria-label="Memuat" />
      </div>
    )
  return <>{children}</>
}
