import { Gothic_A1, Gowun_Batang, IBM_Plex_Mono } from "next/font/google";

// The type on the prints. Only the booth needs it, so the entrance never waits for it.
const serif = Gowun_Batang({ variable: "--font-serif", weight: "400", preload: false });
const print = Gothic_A1({ variable: "--font-print", weight: ["400", "500", "700"], preload: false });
const mono = IBM_Plex_Mono({ variable: "--font-mono", weight: "500", preload: false });

export default function BoothLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <div className={`${serif.variable} ${print.variable} ${mono.variable}`}>{children}</div>;
}
