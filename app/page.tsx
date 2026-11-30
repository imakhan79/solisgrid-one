import { getUser } from "@/utils/supabase/server";
import { LandingProviders } from "@/components/landing/LandingProviders";
import { TopAnnouncementBar } from "@/components/landing/TopAnnouncementBar";
import { EnterpriseMegaNav } from "@/components/landing/EnterpriseMegaNav";
import { HeroEnergySplit } from "@/components/landing/HeroEnergySplit";
import { UnifiedPlatformMatrix } from "@/components/landing/UnifiedPlatformMatrix";
import { SolarRoiAndTcoCalculator } from "@/components/landing/SolarRoiAndTcoCalculator";
import { IndustryTabs } from "@/components/landing/IndustryTabs";
import { PricingTiers } from "@/components/landing/PricingTiers";
import { CaseStudiesAndBottomCta } from "@/components/landing/CaseStudiesAndBottomCta";
import { EnterpriseFooter } from "@/components/landing/EnterpriseFooter";

export default async function Home() {
  const user = await getUser();
  const signedIn = Boolean(user);
  return (
    <LandingProviders>
      <TopAnnouncementBar />
      <EnterpriseMegaNav signedIn={signedIn} />
      <main>
        <HeroEnergySplit signedIn={signedIn} />
        <UnifiedPlatformMatrix />
        <SolarRoiAndTcoCalculator />
        <IndustryTabs />
        <PricingTiers />
        <CaseStudiesAndBottomCta />
      </main>
      <EnterpriseFooter />
    </LandingProviders>
  );
}
