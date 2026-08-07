import type { Metadata } from "next";
import { Manrope, Cormorant_Garamond } from "next/font/google";
import "./globals.css";

const manrope = Manrope({ variable: "--font-manrope", subsets: ["cyrillic", "latin"] });
const cormorant = Cormorant_Garamond({ variable: "--font-cormorant", subsets: ["cyrillic", "latin"], weight: ["500", "600"] });

export const metadata: Metadata = {
  title: "Forma — путь к здоровой форме",
  description: "Персональный маршрут снижения веса: питание, движение, привычки и бережная еженедельная корректировка.",
  manifest: "/manifest.webmanifest",
  themeColor: "#22342e",
  icons: { icon: "/favicon.svg", apple: "/app-icon.svg" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="ru"><body className={`${manrope.variable} ${cormorant.variable}`}>{children}</body></html>;
}
