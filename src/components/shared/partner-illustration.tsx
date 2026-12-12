"use client";

import { motion, useReducedMotion } from "motion/react";
import { GraduationCap } from "lucide-react";
import { useEffect, useState } from "react";

export function PartnerIllustration() {
  const reduceMotion = useReducedMotion();
  const animateEntrance = reduceMotion === false;
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const className = "mb-12 flex h-48 items-center justify-center";
  const content = (
    <div className="relative flex size-44 items-center justify-center rounded-full border border-blue-200/80 dark:border-blue-900/80">
      <div className="absolute size-32 rounded-full border border-blue-300/70 dark:border-blue-800/80" />
      <div className="absolute size-20 rotate-12 rounded-2xl border border-blue-400/70 bg-blue-500/10" />
      <div className="bg-primary flex size-14 items-center justify-center rounded-2xl text-white shadow-lg shadow-blue-500/20">
        <GraduationCap className="size-7" />
      </div>
      <span className="absolute top-7 right-0 size-2 rounded-full bg-blue-500" />
      <span className="absolute bottom-4 left-2 size-1.5 rounded-full bg-blue-400" />
    </div>
  );

  if (!mounted) {
    return (
      <div aria-hidden="true" className={className}>
        {content}
      </div>
    );
  }

  return (
    <motion.div
      aria-hidden="true"
      className={className}
      initial={animateEntrance ? { opacity: 0, scale: 0.98 } : false}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: animateEntrance ? 0.35 : 0, ease: "easeOut" }}
    >
      {content}
    </motion.div>
  );
}
