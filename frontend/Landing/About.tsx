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
      <div className="mx-auto max-w-[1280px] px-4 lg:px-0">
        <div className="grid gap-8 lg:grid-cols-[1fr_3fr]">
          <p className="text-sm">About {BRAND.name}</p>
          <div>
            <ScrollReveal
              text={`${BRAND.name} is a booking platform built to connect guests, hosts and property managers with stays they can trust, from first search to final payout.`}
              className="max-w-[26ch] text-4xl leading-[1.08] text-brand-navy lg:max-w-none lg:text-6xl"
            />
            <p className="mt-8 max-w-[52ch] text-sm text-brand-slate lg:text-base">
              Money moves through escrow, availability updates live, and every
              host gets a storefront and dashboard of their own. We focus on
              clear terms and fewer surprises for everyone in the booking.
            </p>
            <a
              href={`mailto:${BRAND.email}`}
              className="mt-8 inline-flex h-11 items-center bg-brand-lime px-6 text-sm font-medium text-brand-ink transition-opacity duration-200 hover:opacity-90"
            >
              Contact us
            </a>
          </div>
        </div>

        <dl className="mt-20 grid grid-cols-2 gap-y-10 lg:grid-cols-4 lg:divide-x lg:divide-brand-ink/15">
          {STATS.map((s) => (
            <div key={s.label} className="lg:px-8 lg:first:pl-0">
              <dd className="order-1 text-5xl tabular-nums text-brand-ink lg:text-7xl">
                {s.value}
              </dd>
              <dt className="mt-2 text-sm text-brand-slate">{s.label}</dt>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
