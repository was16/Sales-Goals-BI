import type { Metadata } from "next";
import { Geist_Mono, Inter, Outfit } from "next/font/google";
import { LanguageProvider } from "@/components/language";
import { ThemeSync } from "@/components/theme";
import { THEME_SCRIPT } from "@/lib/theme";
import { getPageLanguage } from "@/server/language";
import { commonTexts } from "@/texts/common";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const outfit = Outfit({
  variable: "--font-outfit",
  subsets: ["latin"],
  weight: "500",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: { default: "Sales Goals BI", template: "%s · Sales Goals BI" },
    description: commonTexts[await getPageLanguage()].appDescription,
  };
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const language = await getPageLanguage();
  return (
    <html
      lang={language}
      className={`${inter.variable} ${outfit.variable} ${geistMono.variable} h-full antialiased`}
      // The script adds data-theme before React starts.
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col">
        <ThemeSync />
        {/* For the error page and the 404 page. Each part of the app has its own. */}
        <LanguageProvider language={language}>{children}</LanguageProvider>
      </body>
    </html>
  );
}
