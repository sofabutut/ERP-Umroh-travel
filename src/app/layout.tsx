import type { Metadata, Viewport } from "next"
import { Fira_Code, Fira_Sans } from "next/font/google"
import { Providers } from "@/components/providers"
import "./globals.css"

const firaSans = Fira_Sans({
  variable: "--font-fira-sans",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
})

const firaCode = Fira_Code({
  variable: "--font-fira-code",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
})

export const metadata: Metadata = {
  title: { default: "ERP 4 Brothers", template: "%s · ERP 4 Brothers" },
  description: "ERP keuangan PT Empat Putra Bersaudara — Land Arrangement umrah",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "4B Lapangan", statusBarStyle: "default" },
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f8fafc" },
    { media: "(prefers-color-scheme: dark)", color: "#020617" },
  ],
  width: "device-width",
  initialScale: 1,
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" suppressHydrationWarning className={`${firaSans.variable} ${firaCode.variable} h-full antialiased`}>
      <body className="min-h-full">
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}
