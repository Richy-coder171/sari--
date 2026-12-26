import type { ReactNode } from "react";
import { motion } from "framer-motion";
import { brand } from "../config/brand";
import { pageTransition } from "../lib/motion";

export const field = "field-control";
export const button = "btn-primary";

export function PageFrame({ title, eyebrow, children, onBack }: { title: string; eyebrow: string; children: ReactNode; onBack: () => void }) {
  return (
    <motion.main variants={pageTransition} initial="initial" animate="animate" className="min-h-svh bg-[#FAF6F4] px-4 py-7 text-[#27151A] sm:px-8">
      <div className="mx-auto max-w-5xl">
        <button type="button" className="mb-7 min-h-11 text-[13px] font-medium text-[#4E0D1B] underline decoration-[#C5A059] underline-offset-4" onClick={onBack}>
          ← Back to {brand.name}
        </button>
        <p className="text-[13px] font-semibold tracking-[.08em] text-[#6A565B]">{eyebrow}</p>
        <h1 className="mt-2 font-['Playfair_Display',Georgia,serif] text-4xl font-normal leading-tight text-[#4E0D1B]">{title}</h1>
        {children}
      </div>
    </motion.main>
  );
}
