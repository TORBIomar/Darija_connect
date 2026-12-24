import type { Metadata } from "next";
import { Figtree, Noto_Sans_Arabic } from "next/font/google";
import "./globals.css";

const figtree = Figtree({
  variable: "--font-figtree",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const notoArabic = Noto_Sans_Arabic({
  variable: "--font-arabic",
  subsets: ["arabic"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "DarijaConnect - Assistant IA",
  description:
    "Orientation citoyenne multilingue (Darija, Arabizi, Arabe, Francais) fondee sur des sources officielles verifiees.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="fr"
      className={`${figtree.variable} ${notoArabic.variable} h-full antialiased`}
    >
      <body className="h-screen overflow-hidden">{children}</body>
    </html>
  );
}
