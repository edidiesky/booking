import { Link } from "react-router-dom";

export default function CtaBand() {
  return (
    <section className="bg-brand-lime py-24 text-center text-brand-ink lg:py-32">
      <div className="mx-auto max-w-[1280px] px-4">
        <h2 className="mx-auto max-w-[18ch] text-4xl lg:text-6xl">
          Book with confidence. List with confidence.
        </h2>
        <p className="mx-auto mt-4 max-w-[44ch] text-sm lg:text-base">
          Escrow protects every booking from payment to checkout.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link
            to="/search"
            className="flex h-12 items-center bg-brand-ink px-6 text-sm font-medium text-white transition-opacity duration-200 hover:opacity-85"
          >
            Browse stays
          </Link>
          <Link
            to="/onboarding"
            className="flex h-12 items-center border border-brand-ink px-6 text-sm font-medium transition-colors duration-200 hover:bg-brand-ink/10"
          >
            List your property
          </Link>
        </div>
      </div>
    </section>
  );
}
