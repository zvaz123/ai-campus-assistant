import type { Metadata, Viewport } from "next";
import { Geologica, Golos_Text } from "next/font/google";
import { cookies } from "next/headers";
import "./globals.css";
import { Providers } from "@/components/providers";
import { DEFAULT_LOCALE, isLocale, LOCALE_COOKIE } from "@/lib/i18n/locales";

// cyrillic-ext — казахские буквы ә ғ қ ң ө ұ ү һ
const golos = Golos_Text({ subsets: ["cyrillic", "cyrillic-ext", "latin"], variable: "--font-golos", display: "swap" });
// Заголовки: Geologica с осью SHRP — у букв появляются острые сколы, как у граней кристалла
const geologica = Geologica({ subsets: ["cyrillic", "cyrillic-ext", "latin"], axes: ["SHRP"], variable: "--font-geologica", display: "swap" });

export const metadata: Metadata = {
  title: "AI Campus Assistant — СКУ им. М. Козыбаева",
  description:
    "Персональный цифровой кампус-ассистент Северо-Казахстанского университета имени Манаша Козыбаева: расписание, пропуски, задания LMS и регламенты.",
  applicationName: "AI Campus Assistant",
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: "AI Campus", statusBarStyle: "black-translucent" },
  formatDetection: { telephone: false },
  // автоперевод браузера подменяет текстовые узлы, и React падает при обновлении страницы; языки есть свои: ҚАЗ/РУС/ENG
  other: { google: "notranslate" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#020617" },
  ],
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const store = await cookies();
  const cookieLocale = store.get(LOCALE_COOKIE)?.value;
  const locale = isLocale(cookieLocale) ? cookieLocale : DEFAULT_LOCALE;
  return (
    <html lang={locale} translate="no" className={`${golos.variable} ${geologica.variable}`} suppressHydrationWarning>
      <body>
        <Providers initialLocale={locale}>{children}</Providers>
      </body>
    </html>
  );
}
