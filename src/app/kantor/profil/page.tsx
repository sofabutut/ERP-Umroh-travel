"use client"

import { PageHeader } from "@/components/shared/page-header"
import { ProfileForm } from "@/components/shared/profile-form"

export default function ProfilKantorPage() {
  return (
    <div className="max-w-2xl">
      <PageHeader title="Profil" />
      <ProfileForm />
    </div>
  )
}
