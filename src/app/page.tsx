"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Loader2 } from "lucide-react"
import { useStore } from "@/lib/store"
import { homeOf } from "@/lib/permissions"

export default function Home() {
  const { user, ready } = useStore()
  const router = useRouter()
  React.useEffect(() => {
    if (ready) router.replace(homeOf(user))
  }, [ready, user, router])
  return (
    <div className="grid min-h-dvh place-items-center text-muted-foreground" role="status">
      <Loader2 className="size-6 animate-spin" aria-label="Memuat" />
    </div>
  )
}
