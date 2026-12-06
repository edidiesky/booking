import { useState } from "react";
import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import AnimateTextWord from "@/components/common/AnimateTextWord";

type Area = { name: string; image: string };
type City = { name: string; areas: Area[] };

const CITIES: City[] = [
  {
    name: "Lagos",
    areas: [
      { name: "Lekki", image: "/images/lekki.jpg" },
      { name: "Ikoyi", image: "/images/ikoyi.jpg" },
      { name: "Yaba", image: "/images/yaba.jpg" },
      { name: "Ikeja", image: "/images/ikeja.jpg" },
      { name: "Epe", image: "/images/Epe.jpg" },
      { name: "Oshodi", image: "/images/Oshodi.jpg" },
    ],
  },
  { name: "Abuja", areas: [] },
  { name: "Akwa Ibom", areas: [] },
  { name: "Rivers", areas: [] },
  { name: "Kano", areas: [] },
  { name: "Oyo", areas: [] },
];

const AVAILABLE = CITIES.filter((c) => c.areas.length > 0);

const PopularCities = () => {
  const reduced = useReducedMotion();
  const [activeName, setActiveName] = useState(AVAILABLE[0]?.name);
  const active = AVAILABLE.find((c) => c.name === activeName) ?? AVAILABLE[0];

  if (!active) return null;

  return (
    <section data-scroll-section className="w-full py-20 lg:py-24">
      <div className="mx-auto w-full px-4 lg:px-0" style={{ maxWidth: "1280px" }}>
        <div className="mb-10 flex flex-col gap-6 lg:mb-14 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex flex-col gap-6">
            <h2 className="family2 text-4xl capitalize text-[var(--dark-1)] lg:text-7xl">
              <AnimateTextWord type="bigtext">Popular Cities</AnimateTextWord>
              <AnimateTextWord type="bigtext" startIndex={2}>
                Across Nigeria
              </AnimateTextWord>
            </h2>
            <p className="max-w-[48ch] text-sm text-[var(--primary)] md:text-base">
              Discover some of the most sought-after communities where location,
              design, and long-term investment potential come together.
            </p>
          </div>
          <Link
            to="/search"
            className="btn family1 w-fit rounded-full px-6 py-3.5 text-xs font-normal text-white md:px-8 md:text-base"
          >
            Browse all Homes
          </Link>
        </div>

        {/* City pills */}
        <div className="mb-8 flex gap-3 overflow-x-auto pb-2">
          {AVAILABLE.map((city) => {
            const isActive = city.name === active.name;
            return (
              <button
                key={city.name}
                type="button"
                onClick={() => setActiveName(city.name)}
                aria-pressed={isActive}
                className={`shrink-0 rounded-full border px-6 py-3 text-base font-medium transition-colors duration-200 ${
                  isActive
                    ? "border-[var(--primary)] bg-white text-[var(--primary)]"
                    : "border-transparent bg-white text-[var(--dark-1)] hover:border-black/10"
                }`}
              >
                {city.name}
              </button>
            );
          })}
        </div>

        {/* Area cards: scroll sideways on mobile, one row on desktop */}
        <motion.div
          key={active.name}
          initial={reduced ? false : "hidden"}
          animate="show"
          variants={{ show: { transition: { staggerChildren: 0.06 } } }}
          className="-mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-2 lg:mx-0 lg:grid lg:grid-cols-6 lg:overflow-visible lg:px-0"
        >
          {active.areas.map((area) => (
            <motion.div
              key={area.name}
              variants={{
                hidden: { opacity: 0, y: 24 },
                show: {
                  opacity: 1,
                  y: 0,
                  transition: { duration: 0.45, ease: "easeOut" },
                },
              }}
              className="w-44 shrink-0 snap-start lg:w-auto"
            >
              <Link
                to={`/search?location=${encodeURIComponent(
                  `${area.name}, ${active.name}`,
                )}`}
                className="group relative block aspect-square overflow-hidden rounded-2xl"
              >
                <img
                  src={area.image}
                  alt=""
                  loading="lazy"
                  className="size-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
                <div
                  aria-hidden
                  className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/10 to-transparent"
                />
                <span className="absolute inset-x-0 bottom-4 text-center text-lg font-semibold text-white">
                  {area.name}
                </span>
              </Link>
            </motion.div>
          ))}
        </motion.div>
      </div>
    </section>
  );
};

export default PopularCities;