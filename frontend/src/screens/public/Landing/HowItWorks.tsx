import { useRef } from "react";
import {
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
  type MotionValue,
} from "framer-motion";
import { Link } from "react-router-dom";
import ScrollReveal from "@/components/public/ScrollReveal";

const STEPS = [
  {
    title: "Create your account",
    body: "Sign up in a minute, verify your details and set your preferences. Hosts can list a property from the same account.",
    cta: { label: "Get started", to: "/onboarding" },
  },
  {
    title: "Search and compare",
    body: "Filter by city, property type and price, then check live availability before you commit.",
  },
  {
    title: "Book and pay into escrow",
    body: "Pay with Paystack or Flutterwave. Your money is held, not sent straight to the host.",
  },
  {
    title: "Get confirmed",
    body: "Receive your confirmation right away and message the host from your bookings page.",
  },
  {
    title: "Check in and stay",
    body: "Arrive, enjoy the stay, and raise any issue with the host or support while you're still there.",
  },
  {
    title: "Check out and release",
    body: "When the stay completes, the funds release to the host. Raise a dispute first and escrow holds them.",
  },
  {
    title: "Leave a review",
    body: "Rate your stay so the next guest knows what to expect, and hosts keep a record they can trust.",
  },
];

function Heading() {
  return (
    <div>
      {/* <h2 className="text-5xl lg:text-6xl">How it works</h2> */}
      <ScrollReveal text={`How it works.`} className="text-5xl lg:text-6xl" />
      <ScrollReveal text={`A structured approach to booking and payment, from search to payout.`} className="mt-4 max-w-[28ch] text-base text-white/80" />

    </div>
  );
}

function StackCard({
  step,
  index,
  total,
  progress,
}: {
  step: (typeof STEPS)[number];
  index: number;
  total: number;
  progress: MotionValue<number>;
}) {
  // The scroll range is split into (total - 1) transitions.
  const seg = 1 / (total - 1);
  const isFirst = index === 0;
  const isLast = index === total - 1;

  const y = useTransform(
    progress,
    isFirst ? [0, 1] : [(index - 1) * seg, index * seg],
    isFirst ? ["0vh", "0vh"] : ["70vh", "0vh"],
  );

  const nextRange = isLast ? [0, 1] : [index * seg, (index + 1) * seg];
  const scale = useTransform(progress, nextRange, [1, isLast ? 1 : 0.94]);
  const opacity = useTransform(progress, nextRange, [1, isLast ? 1 : 0]);

  return (
    <motion.li
      style={{ y, scale, opacity, zIndex: index }}
      className="absolute inset-x-0 flex flex-col gap-4  items-start justify-between min-h-[350px] top-0 list-none bg-white p-8"
    >
      <h3 className="text-3xl text-[#132530] lg:text-4xl">{step.title}</h3>
      <div className="w-full flex flex-col gap-4 items-start">
        <p className="max-w-[36ch] text-base text-[#4b5b66]">{step.body}</p>
        {step.cta && (
          <Link
            to={step.cta.to}
            className="h-12 min-w-[160px] flex justify-center items-center bg-black px-5 text-base text-white transition-opacity duration-200 hover:opacity-80"
          >
            {step.cta.label}
          </Link>
        )}
      </div>
    </motion.li>
  );
}

export default function HowItWorks() {
  const ref = useRef<HTMLElement>(null);
  const reduced = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start start", "end end"],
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
                <p className="mt-3 text-base text-brand-slate">{s.body}</p>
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
      style={{ height: `${STEPS.length * 80 + 20}vh` }}
      className="bg-[#132530] text-white"
    >
      <div className="sticky top-0 flex h-dvh items-center overflow-hidden">
        <div className="mx-auto grid w-full max-w-[1280px] gap-10 px-4 lg:grid-cols-2 lg:px-0">
          <Heading />
          <ol className="relative min-h-[300px] lg:ml-auto lg:w-[440px]">
            {STEPS.map((s, i) => (
              <StackCard
                key={s.title}
                step={s}
                index={i}
                total={STEPS.length}
                progress={scrollYProgress}
              />
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
