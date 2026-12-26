import CountUp from "@/components/public/CountUp";
import ScrollReveal from "@/components/public/ScrollReveal";
import { BRAND } from "@/constants/brand";

const STATS = [
  { value: "5K+", label: "Guests booked" },
  { value: "1.2K", label: "Verified properties" },
  { value: "3B+", label: "NGN held in escrow" },
  { value: "98%", label: "Stays released without dispute" },
];

export default function About() {
  return (
    <section id="about" className="bg-white py-24 lg:py-32">
      <div className="mx-auto max-w-custom flex flex-col gap-14 px-4 lg:px-0">
        <div className="grid gap-8 lg:grid-cols-[1fr_3fr]">
          <p className="text-base lg:text-base">About {BRAND.name}</p>
          <div className="flex flex-col w-full gap-4 lg:gap-8">
            <ScrollReveal
              text={`${BRAND.name} is a booking platform built to connect guests, hosts and property managers with stays they can trust, from first search to final payout.`}
              className="max-w-[26ch] text-3xl leading-[1.08] text-brand-navy lg:max-w-none lg:text-5xl"
            />
            <p className="mt-8 max-w-[52ch] text-base text-[var(--color-light-steel)] lg:text-base">
              Money moves through escrow, availability updates live, and every
              host gets a storefront and dashboard of their own. We focus on
              clear terms and fewer surprises for everyone in the booking.
            </p>
            <div className="flex">
              <a
                href={`mailto:${BRAND.email}`}
                className="mt-4 flex justify-center w-40 h-14 text-white items-center px-8 text-base lg:text-lg font-medium bg-[var(--color-primary)] transition-opacity duration-200 hover:opacity-90"
              >
                Contact us
              </a>
            </div>
          </div>
        </div>

        <dl className="mt-20 grid grid-cols-1 gap-y-10 lg:grid-cols-4 lg:divide-x-2 lg:divide-brand-ink/15">
          {STATS.map((s, i) => (
            <div key={s.label} className="lg:px-8 lg:first:pl-0">
              <dd className="order-1 text-5xl tabular-nums text-brand-ink lg:text-8xl">
                <CountUp value={s.value} delay={i * 120} />
              </dd>
              <dt className="mt-2 text-base">{s.label}</dt>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
