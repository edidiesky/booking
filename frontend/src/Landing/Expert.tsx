import { CalendarCheck, ShieldCheck, Bell, Wallet } from "lucide-react";

const FEATURES = [
  {
    icon: ShieldCheck,
    title: "Escrow protection",
    body: "Guest payments are held until checkout, so hosts and guests are both covered.",
  },
  {
    icon: CalendarCheck,
    title: "Live availability",
    body: "Calendars update the moment a booking lands, so nobody double books.",
  },
  {
    icon: Bell,
    title: "Instant alerts",
    body: "Hear about bookings, check-ins and check-outs in the app, by email or by SMS.",
  },
  {
    icon: Wallet,
    title: "Automatic payouts",
    body: "Funds release to the host when the stay completes. No manual reconciliation.",
  },
];

export default function Expert() {
  return (
    <section className="bg-white pb-24 lg:pb-32">
      <div className="mx-auto grid max-w-[1280px] gap-12 px-4 sm:grid-cols-2 lg:grid-cols-4 lg:gap-8 lg:px-0">
        {FEATURES.map(({ icon: Icon, title, body }) => (
          <div key={title}>
            <Icon className="size-9 text-brand-ink" strokeWidth={1.5} aria-hidden />
            <h3 className="mt-6 text-lg">{title}</h3>
            <p className="mt-2 max-w-[34ch] text-sm text-brand-slate">{body}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
