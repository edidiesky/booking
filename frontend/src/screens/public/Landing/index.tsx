import Footer from "@/components/common/Footer";
import Hero from "./Hero";
import Listing from "./Listings";
import About from "./About";
import Expert from "./Expert";
import FAQ from "./FAQ";
import SmoothScroll from "@/constants/SmoothScroll";
import Testimonials from "./Testimonials";
import HowItWorks from "./HowItWorks";
import PopularCities from "./PopularCities";
// import PopularAndNewSections from "./PopularAndNewSections";

export default function Landing() {
  return (
    <SmoothScroll>
      {/* <Header /> */}
      <main className="flex-1 w-full flex-col gap-14">
        <Hero />
         <About />
        <Listing />
        <Expert />
        <HowItWorks/>
        <PopularCities/>
        {/* <PopularAndNewSections/> */}
        <Testimonials/>
        <FAQ />
      </main>

      <Footer />
    </SmoothScroll>
  );
}

