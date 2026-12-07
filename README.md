# ERP 4 Brothers — Frontend (tahap 1)

Frontend lengkap Fase 1 sesuai `../PRD-ERP-4Brothers.md` (v1.4 FINAL), berjalan dengan **data mock** di browser.
Backend (PostgreSQL + Drizzle + Better Auth + Server Actions) dibangun di tahap berikutnya.

## Menjalankan

```bash
npm install
npm run dev          # http://localhost:3000
npm run build        # cek production build
```

Login: pilih salah satu **akun demo** di halaman `/login` (kantor: Owner, Direktur, 2 Finance; lapangan: 3 PIC, 3 muthowif).
Data demo disimpan di `localStorage` browser; tombol **Reset data demo** (sidebar kantor) mengembalikannya ke awal.
"Hari ini" di data demo = **13 Nov 2026**.

## Struktur

| Folder | Isi |
| --- | --- |
| `src/app/login` | Login (email / nomor WhatsApp), ganti password wajib (F-01, F-05) |
| `src/app/kantor/*` | Aplikasi kantor: dashboard, kloter, approval, dompet, kas & bank, penerimaan travel, akuntansi, laporan R-01..R-15, master, pengaturan, user, audit log |
| `src/app/lapangan/*` | Aplikasi lapangan mobile-first (PWA): beranda, dana masuk, kirim dana, pengeluaran, laporan, review, honor, dompet, profil |
| `src/lib/types.ts` | Tipe domain = tabel PRD Bab 11 |
| `src/lib/mock/seed.ts` | Data demo (8 kloter, transfer, pengeluaran, honor, kurs BI, COA) |
| `src/lib/store.tsx` | **Stub service layer**: semua aksi bisnis + validasi BR-xx. Diganti Server Actions saat backend |
| `src/lib/accounting.ts` | **Stub mesin akuntansi**: jurnal J-01..J-33 diturunkan dari dokumen, revaluasi, saldo |
| `src/lib/selectors.ts` | Padanan view DB: `v_wallet_ledger`, `v_wallet_balance`, `v_kloter_pnl`, checklist periode |
| `src/lib/money.ts` | Aritmetika uang dengan `decimal.js`, format Indonesia `USD 1.100,00` |
| `src/components/shared/*` | DataTable (TanStack), StatusBadge (warna PRD 12.1), ConfirmDialog, Money, form bits |

## Catatan untuk tahap backend

- Guard login saat ini di klien (`RoleGate`). Di backend: sesi dibaca di server, filter `person_id` di setiap query (F-04).
  Next 16 dev menampilkan info "instant navigation" karena guard klien ini — hilang setelah auth pindah ke server.
- Ekspor "Excel" saat ini CSV (UTF-8, pemisah `;`); backend memakai `exceljs` (.xlsx) & `@react-pdf/renderer`.
- Foto nota masih placeholder; backend menyimpan di `/data/uploads` dan menyajikan lewat `/api/files/[id]`.
- Kontrak aksi di `store.tsx` (input/validasi/pesan error) adalah acuan Server Action yang akan dibuat.
