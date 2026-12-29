import type { Metadata, Viewport } from "next";
import { Familjen_Grotesk, Newsreader } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

const familjen = Familjen_Grotesk({ subsets: ["latin"], variable: "--font-familjen" });
const newsreader = Newsreader({ subsets: ["latin"], style: "italic", variable: "--font-newsreader" });

export const metadata: Metadata = {
  title: "Add a recipe",
  description: "Paste a messy recipe and get it back clean, with anything doubtful pointed out.",
};
export const viewport: Viewport = {
  themeColor: "#f3f6fb",
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${familjen.variable} ${newsreader.variable}`}>
      <body>{children}</body>
    </html>
  );
}
