"use client"

import { ThemeProvider } from "next-themes"
import { Toaster } from "@/components/ui/sonner"
import { TooltipProvider } from "@/components/ui/tooltip"
import { StoreProvider } from "@/lib/store"

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false} disableTransitionOnChange>
      <StoreProvider>
        <TooltipProvider delayDuration={300}>
          {children}
          <Toaster richColors position="top-center" closeButton />
        </TooltipProvider>
      </StoreProvider>
    </ThemeProvider>
  )
}
