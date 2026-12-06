import { useRef } from "react";
import { motion, useInView } from "framer-motion";
import { slideup, LargeSlideup } from "@/constants/framer";

type Props = {
  children: string;
  type?: "bigtext" | "bigtext_Center";
  /** Offset for the stagger, so a second line continues after the first. */
  startIndex?: number;
};

export default function AnimateTextWord({
  children,
  type,
  startIndex = 0,
}: Props) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, {
    margin: "0px 100px -120px 0px",
    once: false,
  });

  const variant = type ? LargeSlideup : slideup;
  const wrapperClass =
    type === "bigtext_Center"
      ? "flex lg:inline-block gap-[4px] flex-wrap w-full items-center lg:space-x-[10px] lg:items-center relative"
      : type === "bigtext"
      ? "flex gap-x-[6px] gap-y-[5px] flex-wrap w-full items-center relative"
      : "flex gap-x-[5px] gap-y-[2px] flex-wrap w-full items-center relative";

  return (
    <span ref={ref} className={wrapperClass}>
      {children.split(" ").map((word, index) => (
        <span key={index} className="hide relative inline-flex">
          <motion.span
            variants={variant}
            custom={startIndex + index}
            initial="initial"
            animate={inView ? "animate" : "exit"}
          >
            {word}
          </motion.span>
        </span>
      ))}
    </span>
  );
}