import { useEffect, useRef, useState } from "react";
import { useInView, useReducedMotion } from "framer-motion";

type Props = {
  value: string;
  duration?: number; // ms
  delay?: number; // ms
  className?: string;
};

const easeOutExpo = (t: number) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));

export default function CountUp({
  value,
  duration = 1800,
  delay = 0,
  className,
}: Props) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "0px 0px -10% 0px" });
  const reduced = useReducedMotion();

  // Split "1.2K" into number "1.2" and suffix "K"
  const match = value.match(/^(\d+(?:\.\d+)?)(.*)$/);
  const target = match ? parseFloat(match[1]) : 0;
  const decimals = match?.[1].split(".")[1]?.length ?? 0;
  const suffix = match?.[2] ?? "";

  const [text, setText] = useState(
    match && !reduced ? `${(0).toFixed(decimals)}${suffix}` : value
  );

  useEffect(() => {
    if (!match || reduced || !inView) return;

    let raf = 0;
    let start = 0;
    let lastScramble = 0;
    let randomDigit = 0;

    const tick = (now: number) => {
      if (!start) start = now;
      const t = Math.min(1, Math.max(0, (now - start - delay) / duration));
      const current = (target * easeOutExpo(t)).toFixed(decimals);

      if (t >= 1) {
        setText(value);
        return;
      }

      // Re-roll the last digit every ~60ms so it "mixes up"
      if (now - lastScramble > 60) {
        randomDigit = Math.floor(Math.random() * 10);
        lastScramble = now;
      }
      setText(`${current.slice(0, -1)}${randomDigit}${suffix}`);
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [inView, reduced, value, target, decimals, suffix, duration, delay]);

  return (
    <span ref={ref} className={className}>
      <span className="sr-only">{value}</span>
      <span aria-hidden="true">{text}</span>
    </span>
  );
}