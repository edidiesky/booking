import AnimateTextWord from "@/components/common/AnimateTextWord";

const FEATURES = [
  {
    icon: "/icons/premium.svg",
    title: "Verified Listings",
    body: "We ensures that photos, pricing, and specifications are accurate, giving buyers confidence.",
  },
  {
    icon: "/icons/advisors.svg",
    title: "Expert Advisors",
    body: "Calendars update the moment a booking lands, so nobody double books.",
  },
  {
    icon: "/icons/insights.svg",
    title: "Market Insights",
    body: "We provide comprehensive market analysis including pricing trends, neighborhood growth.",
  },
  {
    icon: "/icons/start.svg",
    title: "Premium Properties",
    body: "Funds release to the host when the stay completes. No manual reconciliation.",
  },
  {
    icon: "/icons/search.svg",
    title: "Easy Property Search",
    body: "Our advanced search functionality allows to filter by location, property type, price range.",
  },
  {
    icon: "/icons/investment.svg",
    title: "Investment Guidance",
    body: "We help investors maximize their real estate returns through detailed property analysis.",
  },
];

export default function Expert() {
  return (
    <section className="bg-white pb-24 lg:pb-32">
      <div
        className="mx-auto w-full px-4 flex flex-col gap-20 lg:px-0"
        style={{ maxWidth: "1280px" }}
      >
        <div className="flex flex-col gap-8 pb-4">
          <h2 className="family2 text-4xl capitalize text-[var(--dark-1)] lg:text-7xl">
            <AnimateTextWord type="bigtext">
              Our Expert Services
            </AnimateTextWord>
          </h2>
          <p className="text-base md:text-base max-w-80 text-[var(--primary)]">
            Bukkings offers a complete range of services designed to simplify
            property buying, selling, and investing.
          </p>
        </div>
        <div className="mx-auto grid max-w-[1280px] gap-12 sm:grid-cols-2 lg:grid-cols-3 lg:gap-24">
          {FEATURES.map(({ icon, title, body }) => (
            <div key={title} className="flex flex-col gap-8">
              <div className="w-full">
                <img src={icon} alt={title} className="w-12 lg:w-18" />
              </div>
              <div className="flex w-full flex-col gap-4">
                <h3 className="text-xl lg:text-2xl">{title}</h3>
                <p className="text-base lg:text-base">{body}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}