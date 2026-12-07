// 9 posisi PIC per kloter (revisi v1.5) dan kelompok pelaporan.
import type { DB, PicGroup, PicPosition, ReportPhase } from "./types"

export interface PositionDef {
  key: PicPosition
  /** kode kota di master (cities.code) */
  cityCode: "JED" | "MAK" | "MED"
  label: string
  /** label akun tanpa ambigu, dipakai di nama akun PIC: "Rijal Hotel Makkah" */
  short: string
  /** v1.8: kelompok kategori pengeluaran */
  group: PicGroup
}

/** Urutan tampilan mengikuti alur jamaah: Jeddah → Makkah → Madinah. */
export const PIC_POSITIONS: PositionDef[] = [
  { key: "jed_airport_hajj", cityCode: "JED", label: "Airport Hajj", short: "Airport Hajj", group: "airport" },
  { key: "jed_airport_t1", cityCode: "JED", label: "Airport Terminal 1", short: "Airport T1", group: "airport" },
  { key: "jed_catering", cityCode: "JED", label: "Catering", short: "Catering Jeddah", group: "catering" },
  { key: "mak_hotel", cityCode: "MAK", label: "Hotel", short: "Hotel Makkah", group: "hotel" },
  { key: "mak_snack", cityCode: "MAK", label: "Snack", short: "Snack Makkah", group: "snack" },
  { key: "med_hotel", cityCode: "MED", label: "Hotel", short: "Hotel Madinah", group: "hotel" },
  { key: "med_airport", cityCode: "MED", label: "Airport", short: "Airport Madinah", group: "airport" },
  { key: "med_snack", cityCode: "MED", label: "Snack", short: "Snack Madinah", group: "snack" },
  { key: "med_catering", cityCode: "MED", label: "Catering", short: "Catering Madinah", group: "catering" },
]

/** v1.8: kategori pengeluaran PIC dikelompokkan per posisi (airport / snack / catering / hotel). */
export const PIC_GROUP_LABEL: Record<PicGroup, string> = {
  airport: "Airport",
  snack: "Snack",
  catering: "Catering",
  hotel: "Hotel",
}
export const PIC_GROUPS: PicGroup[] = ["airport", "hotel", "snack", "catering"]
export const positionGroup = (key?: PicPosition): PicGroup | undefined => positionDef(key)?.group

export const CITY_ORDER: PositionDef["cityCode"][] = ["JED", "MAK", "MED"]

export const positionDef = (key?: PicPosition) => PIC_POSITIONS.find((p) => p.key === key)
export const positionLabel = (key?: PicPosition) => positionDef(key)?.label ?? "—"

export function cityOfPosition(db: DB, key: PicPosition) {
  const def = positionDef(key)
  return db.cities.find((c) => c.code === def?.cityCode)
}

/** "Jeddah · Airport Hajj" */
export function positionFullLabel(db: DB, key?: PicPosition) {
  if (!key) return "—"
  const city = cityOfPosition(db, key)
  return `${city?.name ?? positionDef(key)?.cityCode ?? ""} · ${positionLabel(key)}`
}

/** Nama akun per tanggung jawab, mis. "Rijal Snack Makkah" (nama depan + posisi).
 *  v1.7: satu akun PIC = satu posisi tetap (Person.picPosition), tidak dipilih lagi saat penugasan. */
export function picAccountName(fullName: string, key?: PicPosition) {
  const first = fullName.replace(/^(Ust\.|H\.|Hj\.)\s*/i, "").split(/\s+/)[0] ?? fullName
  return key ? `${first} ${positionDef(key)?.short ?? positionLabel(key)}` : first
}

/** Posisi tetap akun PIC (Person.picPosition). */
export function accountPosition(db: DB, personId?: string): PicPosition | undefined {
  return db.persons.find((p) => p.id === personId)?.picPosition
}

/** Posisi default saat migrasi data lama (sebelum v1.5) berdasarkan kode kota. */
export function defaultPositionForCity(cityCode?: string): PicPosition {
  if (cityCode === "JED") return "jed_airport_hajj"
  if (cityCode === "MAK") return "mak_hotel"
  return "med_hotel"
}

export const PHASE_LABEL: Record<ReportPhase, string> = {
  arrival: "Kedatangan",
  return: "Kepulangan",
}
export const PHASES: ReportPhase[] = ["arrival", "return"]

/** "Kedatangan" / "Kepulangan" / null (muthowif tidak memakai pembagian ini). */
export const phaseLabel = (phase?: ReportPhase | null) => (phase ? PHASE_LABEL[phase] : null)
