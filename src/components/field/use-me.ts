"use client"

import { useStore } from "@/lib/store"
import { kloterIdsOfPerson, walletBalance, walletOfPerson } from "@/lib/selectors"

/** Data milik user lapangan yang sedang login (F-04: semua data difilter person_id). */
export function useMe() {
  const { db, user } = useStore()
  const person = db.persons.find((p) => p.id === user?.personId)
  const wallet = walletOfPerson(db, person?.id)
  const isPic = person?.personType === "pic"
  const kloterIds = person ? kloterIdsOfPerson(db, person.id) : []
  const kloters = kloterIds.map((id) => db.kloters.find((k) => k.id === id)!).filter(Boolean).sort((a, b) => b.arrivalDate.localeCompare(a.arrivalDate))
  const active = kloters.filter((k) => ["confirmed", "departed", "returned", "settled"].includes(k.status))
  const bal = wallet ? walletBalance(db, wallet.id) : null
  return { person, wallet, isPic, kloters, active, bal }
}
