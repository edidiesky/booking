import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronLeft, ChevronRight } from "lucide-react";

const QUOTES = [
  {
    quote:
      "Booking felt safe from the first search. I paid into escrow, checked in, and the host was paid only after I left.",
    name: "Amaka Obi",
    role: "Guest, Lagos",
    photo: "/user_3.jpg",
  },
  {
    quote:
      "Payouts used to be a chase. Now they release on their own when the stay completes, and my calendar never double books.",
    name: "Tunde Bello",
    role: "Host, Abuja",
    photo: "/user_5.jpg",
  },
  {
    quote:
      "Roles let my team handle front desk and finance without sharing one login. That alone paid for the switch.",
    name: "Ifeoma Nwosu",
    role: "Property manager, Port Harcourt",
    photo: "/user_1.jpg",
  },
];

export default function Testimonials() {
  const [i, setI] = useState(0);
  const q = QUOTES[i];
  const go = (d: number) => setI((n) => (n + d + QUOTES.length) % QUOTES.length);

  return (
    <section className="bg-white py-24 lg:py-32">
      <div className="mx-auto grid max-w-[1280px] gap-10 px-4 lg:grid-cols-[1fr_2fr] lg:px-0">
        <div className="flex flex-col justify-between gap-10">
          <div>
            <h2 className="text-4xl lg:text-5xl">What guests and hosts say</h2>
            <p className="mt-3 max-w-[34ch] text-sm text-brand-slate">
              Real stays, real payouts, from people on both sides of the booking.
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => go(-1)}
              aria-label="Previous testimonial"
              className="flex size-10 items-center justify-center bg-brand-ink text-white transition-opacity duration-200 hover:opacity-85"
            >
              <ChevronLeft className="size-5" strokeWidth={1.5} aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => go(1)}
              aria-label="Next testimonial"
              className="flex size-10 items-center justify-center bg-brand-ink text-white transition-opacity duration-200 hover:opacity-85"
            >
              <ChevronRight className="size-5" strokeWidth={1.5} aria-hidden />
            </button>
          </div>
        </div>

        <AnimatePresence mode="wait">
          <motion.figure
            key={i}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="grid gap-8 sm:grid-cols-[160px_1fr]"
          >
            <div>
              <img
                src={q.photo}
                alt=""
                loading="lazy"
                className="aspect-square w-40 object-cover outline outline-1 -outline-offset-1 outline-black/10"
              />
              <figcaption className="mt-4">
                <div className="text-sm">{q.name}</div>
                <div className="text-sm text-brand-slate">{q.role}</div>
              </figcaption>
            </div>
            <blockquote className="text-2xl leading-snug text-brand-navy lg:text-3xl">
              {`\u201C${q.quote}\u201D`}
            </blockquote>
          </motion.figure>
        </AnimatePresence>
      </div>
    </section>
  );
}
