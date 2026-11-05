"use client";

import { ThemeProvider } from "next-themes";
import { MotionConfig } from "framer-motion";
import { I18nProvider } from "@/lib/i18n/provider";
import type { Locale } from "@/lib/i18n/locales";

export function Providers({ initialLocale, children }: { initialLocale: Locale; children: React.ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="dark" enableSystem disableTransitionOnChange>
      <I18nProvider initialLocale={initialLocale}>
        <MotionConfig reducedMotion="user">{children}</MotionConfig>
      </I18nProvider>
    </ThemeProvider>
  );
}
