import type { Metadata } from "next";
import { Bricolage_Grotesque } from "next/font/google";
import "./globals.css";

const display = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-display", display: "swap" });

export const metadata: Metadata = {
  title: { default: "GitStat: GitHub, clearly", template: "%s | GitStat" },
  description: "A fast, private GitHub statistics dashboard.",
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" className={display.variable} suppressHydrationWarning><body>{children}</body></html>;
}
