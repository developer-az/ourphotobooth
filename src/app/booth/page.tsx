import type { Metadata } from "next";
import Visit from "@/components/booth/Visit";

export const metadata: Metadata = { title: "In the booth | OurPhotobooth" };

export default function BoothPage() {
  return <Visit />;
}
