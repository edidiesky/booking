import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";
import { Link } from "react-router-dom";

interface ShellProps {
  title: string;
  description?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  /** Changes when the step changes so the content cross-fades. */
  stepKey: string;
}

export function AuthShell({
  title,
  description,
  children,
  footer,
  stepKey,
}: ShellProps) {
  const reduce = useReducedMotion();

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-[#FBFBFB] px-4 py-10 text-[#1C1D1F]">
      <motion.div
        key={stepKey}
        initial={reduce ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.18, ease: "easeOut" }}
        className="flex w-full max-w-[360px] flex-col items-center"
      >
        <Link to="/" className="flex items-center gap-2 lg:mb-14">
          <span className="block h-12 w-12 overflow-hidden">
            <img
              src="/icons/Icon.svg"
              alt=""
              className="block h-12 w-auto max-w-none"
            />
          </span>
          <span className="text-2xl lg:text-3xl text-dark">Bukking</span>
        </Link>

        <div className="flex w-full flex-col gap-2">
          <h1 className="text-balance text-center text-2xl font-medium tracking-tight">
            {title}
          </h1>
          {description && (
            <p className="text-balance text-center text-base lg:text-lg leading-relaxed text-[#6B6F76]">
              {description}
            </p>
          )}
        </div>

        <div className="mt-8 flex w-full flex-col gap-3">{children}</div>

        {footer && (
          <div className="mt-8 text-balance text-center text-[13px] leading-relaxed text-[#6B6F76]">
            {footer}
          </div>
        )}
      </motion.div>
    </main>
  );
}

type Variant = "primary" | "secondary" | "ghost";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-[#6E79D6] text-white hover:bg-[#5F6AC9]",
  secondary:
    "bg-white text-[#1C1D1F] hover:bg-[#F4F4F5] border border-black/[0.12]",
  ghost: "text-[#1C1D1F] hover:text-black/60",
};

export function PillButton({
  variant = "secondary",
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      type="button"
      {...props}
      className={cn(
        "flex h-12 w-full items-center justify-center gap-2 rounded-xl text-base font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6E79D6] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FBFBFB] disabled:pointer-events-none disabled:opacity-50",
        variant === "ghost" && "h-auto py-1",
        VARIANTS[variant],
        className,
      )}
    />
  );
}

export const authInputClass =
  "h-12 w-full rounded-xl border border-black/[0.12] bg-transparent px-4 text-base text-[#1C1D1F] placeholder:text-[#9A9DA3] transition-colors duration-150 focus:border-[#6E79D6] focus:outline-none";
