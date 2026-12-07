"use client"

import { FieldTitle } from "@/components/field/field-bits"
import { ExpenseForm } from "@/components/field/expense-form"

export default function TambahPengeluaranPage() {
  return (
    <>
      <FieldTitle title="Tambah pengeluaran" back="/lapangan/pengeluaran" code="P-04" />
      <ExpenseForm />
    </>
  )
}
