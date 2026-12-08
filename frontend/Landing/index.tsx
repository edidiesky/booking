import PublicShell from "@/components/public/PublicShell";
import Hero from "./Hero";
import About from "./About";
import Expert from "./Expert";
import HowItWorks from "./HowItWorks";
import Listing from "./Listings";
import Testimonials from "./Testimonials";
import FAQ from "./FAQ";
import CtaBand from "./CtaBand";

export default function Landing() {
  return (
    <PublicShell>
      <Hero />
      <About />
      <Expert />
      <HowItWorks />
      <Listing />
      <Testimonials />
      <FAQ />
      <CtaBand />
    </PublicShell>
  );
}
