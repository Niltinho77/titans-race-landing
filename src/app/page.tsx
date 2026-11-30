// src/app/page.tsx
import Hero from "@/components/Hero";
import { NavBar } from "@/components/NavBar";
import { ExperienceGridSection } from "@/components/ExperienceGridSection";
import { LocationSection } from "@/components/LocationSection";
import { RegistrationSection } from "@/components/RegistrationSection";
import { ContactSection } from "@/components/ContactSection";
import { Footer } from "@/components/Footer";
import { RegistrationPopup } from "@/components/RegistrationPopup";
import { GallerySection } from "@/components/GallerySection";
import { MobileCtaBar } from "@/components/MobileCtaBar";
import { KitSection } from "@/components/KitSection";
import { FaqSection } from "@/components/FaqSection";
import Marquee from "@/components/Marquee";
import { RankingStrip } from "@/components/ranking/RankingStrip";

// Regenera a página a cada minuto para acompanhar a virada dos lotes.
export const revalidate = 60;

export default function HomePage() {
  return (
    <main className="min-h-screen bg-[#050505] pb-[calc(5rem+env(safe-area-inset-bottom))] md:pb-0">
      <NavBar />
      <Hero />
      <Marquee words={["CORRA", "SUPERE", "VENÇA"]} />
      <ExperienceGridSection />
      <GallerySection />
      <RankingStrip />
      <RegistrationSection />
      <KitSection />
      <LocationSection />
      <FaqSection />
      <ContactSection />
      <Footer />
      <RegistrationPopup />
      <MobileCtaBar />
    </main>
  );
}
