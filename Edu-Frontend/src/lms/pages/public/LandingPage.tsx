import { PublicNavbar } from '@/components/public/PublicNavbar';
import { HeroSection } from '@/components/public/HeroSection';
import { AboutSection } from '@/components/public/AboutSection';
import { CoursesSection } from '@/components/public/CoursesSection';
import { AdmissionsSection } from '@/components/public/AdmissionsSection';
import { NoticeBoardSection } from '@/components/public/NoticeBoardSection';
import { ContactSection } from '@/components/public/ContactSection';
import { PublicFooter } from '@/components/public/PublicFooter';

export function LandingPage() {
  return (
    <div className="min-h-screen bg-white">
      <PublicNavbar />
      <main>
        <HeroSection />
        <AboutSection />
        <CoursesSection />
        <AdmissionsSection />
        <NoticeBoardSection />
        <ContactSection />
      </main>
      <PublicFooter />
    </div>
  );
}
