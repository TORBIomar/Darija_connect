import type { Metadata, Viewport } from "next";
import { Readex_Pro } from "next/font/google";
import { SiteHeader, SiteNavMobile } from "../components/SiteNav";
import "./globals.css";

const readex = Readex_Pro({
  variable: "--font-readex",
  subsets: ["latin", "arabic"],
  axes: ["HEXP"],
});

export const metadata: Metadata = {
  title: { default: "DarijaConnect", template: "%s | DarijaConnect" },
  description:
    "Vos démarches administratives au Maroc, expliquées en darija, en arabe ou en français à partir de sources officielles.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#1c2540" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" className={`${readex.variable} antialiased`}>
      <body className="flex h-dvh flex-col">
        <a
          href="#contenu"
          className="bouton sr-only focus:not-sr-only focus:absolute focus:z-10 focus:m-2 focus:px-4"
        >
          Aller au contenu
        </a>
        <SiteHeader />
        <main id="contenu" tabIndex={-1} className="min-h-0 flex-1 overflow-y-auto outline-none">
          {children}
        </main>
        <SiteNavMobile />
      </body>
    </html>
  );
}
