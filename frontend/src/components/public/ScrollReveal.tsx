import { useRef } from "react";
import {
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
  type MotionValue,
} from "framer-motion";

interface WordProps {
  word: string;
  progress: MotionValue<number>;
  range: [number, number];
}
function Word({ word, progress, range }: WordProps) {
  const opacity = useTransform(progress, range, [0.18, 1]);
  const filter = useTransform(progress, range, ["blur(6px)", "blur(0px)"]);

  return (
    <motion.span
      style={{ opacity, filter }}
      className="mr-[0.25em] inline-block will-change-[opacity,filter]"
    >
      {word}
    </motion.span>
  );
}

export default function ScrollReveal({
  text,
  className,
  progress,
  range = [0, 1],
}: {
  text: string;
  className?: string;
  progress?: MotionValue<number>;
  /** Slice of `progress` over which the words light up. */
  range?: [number, number];
}) {
  const ref = useRef<HTMLParagraphElement>(null);
  const reduced = useReducedMotion();

  // Own progress, from this paragraph's position in the viewport
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start 0.85", "end 0.5"],
  });

  const external = useTransform(progress ?? scrollYProgress, range, [0, 1], {
    clamp: true,
  });

  // Plain value, not a hook, so it's fine after the hooks above
  const p = progress ? external : scrollYProgress;

  if (reduced) return <p className={className}>{text}</p>;

  const words = text.split(" ");
  return (
    <h3 ref={ref} className={className} aria-label={text}>
      {words.map((word, i) => (
        <Word
          key={i}
          word={word}
          progress={p}
          range={[i / words.length, (i + 1) / words.length]}
        />
      ))}
    </h3>
  );
}