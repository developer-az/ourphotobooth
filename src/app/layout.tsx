import type { Metadata, Viewport } from "next";
import { Gaegu, Gothic_A1, Sacramento } from "next/font/google";
import BackGate from "@/components/BackGate";
import "./globals.css";

// Preloading these Korean families queues hundreds of unicode ranges ahead of hydration.
const sans = Gothic_A1({ variable: "--font-sans", weight: ["200", "400", "600"], preload: false });
const hand = Gaegu({ variable: "--font-hand", weight: ["400", "700"], preload: false });
const script = Sacramento({ variable: "--font-script", weight: "400", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "OurPhotobooth",
  description: "A Korean-style self photo studio in your browser. Pick a booth, shoot, choose your cuts, decorate and print.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#f1eee7" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${sans.variable} ${hand.variable} ${script.variable}`}>
      <body>
        <BackGate />
        {children}
      </body>
    </html>
  );
}
