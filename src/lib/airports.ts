// v1.9: bandara landing / takeoff kloter (dropdown + "Lainnya" diketik manual).
export const AIRPORTS = [
  "Jeddah – Terminal Hajj",
  "Jeddah – Terminal 1",
  "Jeddah – North Terminal",
  "Madinah – Prince Mohammad",
] as const

export const OTHER_AIRPORT = "__other__"

/** Ringkasan penerbangan, mis. "Jeddah – Terminal Hajj · 14:30 · SV 817 (Saudia)". */
export function flightSummary(f: { airport?: string; time?: string; flightNo?: string; airline?: string }) {
  const flight = [f.flightNo, f.airline ? `(${f.airline})` : ""].filter(Boolean).join(" ")
  return [f.airport, f.time, flight].filter(Boolean).join(" · ")
}

export function kloterArrival(k: { arrivalAirport?: string; arrivalTime?: string; arrivalFlightNo?: string; arrivalAirline?: string }) {
  return { airport: k.arrivalAirport, time: k.arrivalTime, flightNo: k.arrivalFlightNo, airline: k.arrivalAirline }
}
export function kloterReturn(k: { returnAirport?: string; returnTime?: string; returnFlightNo?: string; returnAirline?: string }) {
  return { airport: k.returnAirport, time: k.returnTime, flightNo: k.returnFlightNo, airline: k.returnAirline }
}
