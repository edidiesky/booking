import { useRef, useState } from "react";
import {
  motion,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
} from "framer-motion";

const STEPS = [
  {
    title: "Search and compare",
    body: "Filter by city, property type and price, then check live availability before you commit.",
  },
  {
    title: "Pay into escrow",
    body: "Pay with Paystack or Flutterwave. Your money is held, not sent straight to the host.",
  },
  {
    title: "Check in",
    body: "Get your confirmation and message the host from your bookings page.",
  },
  {
    title: "Check out and release",
    body: "When the stay completes, the funds release to the host. Raise a dispute first and escrow holds them.",
  },
];

function Heading() {
  return (
    <div>
      <h2 className="text-5xl lg:text-6xl">How it works</h2>
      <p className="mt-4 max-w-[28ch] text-sm text-white/80">
        A structured approach to booking and payment, from search to payout.
      </p>
    </div>
  );
}

export default function HowItWorks() {
  const ref = useRef<HTMLElement>(null);
  const reduced = useReducedMotion();
  const [active, setActive] = useState(0);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start start", "end end"],
  });

  useMotionValueEvent(scrollYProgress, "change", (v) => {
    setActive(Math.min(STEPS.length - 1, Math.floor(v * STEPS.length)));
  });

  if (reduced) {
    return (
      <section id="how-it-works" className="bg-brand-navy py-24 text-white">
        <div className="mx-auto grid max-w-[1280px] gap-10 px-4 lg:grid-cols-2 lg:px-0">
          <Heading />
          <ol className="flex flex-col gap-4">
            {STEPS.map((s) => (
              <li key={s.title} className="bg-white p-8 text-brand-ink">
                <h3 className="text-2xl">{s.title}</h3>
                <p className="mt-3 text-sm text-brand-slate">{s.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>
    );
  }

  return (
    <section
      id="how-it-works"
      ref={ref}
      style={{ height: `${STEPS.length * 70}vh` }}
      className="bg-brand-navy text-white"
    >
      <div className="sticky top-0 flex h-dvh items-center">
        <div className="mx-auto grid w-full max-w-[1280px] gap-10 px-4 lg:grid-cols-2 lg:px-0">
          <Heading />
          <div
            className="relative min-h-[300px] bg-white p-8 text-brand-ink lg:ml-auto lg:w-[440px]"
            aria-live="polite"
          >
            {STEPS.map((s, i) => (
              <motion.div
                key={s.title}
                aria-hidden={i !== active}
                initial={false}
                animate={{
                  opacity: i === active ? 1 : 0,
                  y: i === active ? 0 : i < active ? -16 : 16,
                }}
                transition={{ duration: 0.2, ease: "easeOut" }}
                className="absolute inset-8"
              >
                <h3 className="text-2xl lg:text-3xl">{s.title}</h3>
                <p className="mt-4 max-w-[36ch] text-sm text-brand-slate">
                  {s.body}
                </p>
              </motion.div>
            ))}
            <span className="absolute bottom-8 left-8 text-sm tabular-nums text-brand-slate">
              {active + 1} / {STEPS.length}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
