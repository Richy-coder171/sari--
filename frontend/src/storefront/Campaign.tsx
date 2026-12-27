import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import usePhone from "./usePhone";
import { useState } from "react";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";

const campaigns = [
  {
    image: "wedding",
    alt: "Crimson bridal silk with a wide gold zari border",
    label: "Handwoven in India",
    title: "The Wedding",
    accent: "Collection",
    description: "Rich silks and intricate zari for your bridal trousseau.",
    action: "Shop Bridal Sarees",
    category: "Bridal & Shaadi",
  },
  {
    image: "festive",
    alt: "Emerald green saree with gold motifs and a sheer pallu",
    label: "Festive wear",
    title: "Colours of",
    accent: "Celebration",
    description: "Light organzas and bright silks for the festive season.",
    action: "Shop Festive Sarees",
    category: "Festive",
  },
  {
    image: "hero",
    alt: "Deep maroon silk saree with a woven floral border",
    label: "Signature weaves",
    title: "The Silk",
    accent: "Collection",
    description: "Explore Banarasi brocades and Kanjivaram silks.",
    action: "Shop Silk Sarees",
    category: "Silk Sarees",
  },
];

export default function Campaign({ shop }: { shop: (category: string) => void }) {
  const phone = usePhone();
  const [index, setIndex] = useState(0);
  const slide = campaigns[index];
  function advance(direction: number) {
    setIndex((current) => (current + direction + campaigns.length) % campaigns.length);
  }
  if (phone) return <PhoneCampaign index={index} shop={shop} advance={advance} />;
  return (
    <section
      className={"campaign campaign-" + slide.image}
      aria-label="Featured collections"
      aria-roledescription="carousel"
    >
      <img
        key={slide.image}
        className="campaign-photo"
        src={"/sumitra/" + slide.image + ".webp"}
        alt={slide.alt}
        fetchPriority="high"
      />
      <div className="campaign-inner">
        <div aria-live="polite" aria-atomic="true">
          <div className="campaign-copy" key={slide.title}>
            <p className="campaign-label">
              <span aria-hidden="true" />
              {slide.label}
            </p>
            <h1>
              {slide.title}
              <em>{slide.accent}</em>
            </h1>
            <p className="campaign-description">{slide.description}</p>
            <button onClick={() => shop(slide.category)}>
              {slide.action}
              <ArrowRight size={20} strokeWidth={1.5} />
            </button>
          </div>
        </div>
        <div className="campaign-controls">
          <button aria-label="Previous collection" onClick={() => advance(-1)}>
            <ChevronLeft size={17} />
          </button>
          <button aria-label="Next collection" onClick={() => advance(1)}>
            <ChevronRight size={17} />
          </button>
          <span className="ml-3">0{index + 1}</span>
          <div aria-hidden="true">
            <span style={{ transform: "translateX(" + index * 100 + "%)" }} />
          </div>
          <span>0{campaigns.length}</span>
        </div>
      </div>
    </section>
  );
}

function PhoneCampaign({
  index,
  shop,
  advance,
}: {
  index: number;
  shop: (category: string) => void;
  advance: (direction: number) => void;
}) {
  const slide = campaigns[index];
  const reduced = useReducedMotion();
  return (
    <motion.section
      aria-label="Featured collections"
      aria-roledescription="carousel"
      className="phone-campaign"
      onPanEnd={(_, { offset }) => {
        if (Math.abs(offset.x) > 50 && Math.abs(offset.x) > Math.abs(offset.y))
          advance(offset.x < 0 ? 1 : -1);
      }}
    >
      <AnimatePresence initial={false}>
        <motion.img
          key={slide.image}
          src={"/sumitra/" + slide.image + ".webp"}
          alt={slide.alt}
          fetchPriority="high"
          draggable={false}
          data-photo={slide.image}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduced ? 0 : 0.32 }}
        />
      </AnimatePresence>
      <div className="phone-campaign-copy" aria-live="polite" aria-atomic="true">
        <motion.div
          key={slide.category}
          initial={reduced ? false : { y: 10, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.28 }}
        >
          <p className="campaign-label">
            <span aria-hidden="true" />
            {slide.label}
          </p>
          <h1>
            {slide.title}
            <em>{slide.accent}</em>
          </h1>
        </motion.div>
      </div>
      <div className="phone-campaign-buttons">
        <motion.button
          className="phone-cta"
          whileTap={{ scale: 0.97 }}
          onClick={() => shop(slide.category)}
        >
          {slide.action}
          <ArrowRight size={18} />
        </motion.button>
        <motion.button
          aria-label="Previous collection"
          whileTap={{ scale: 0.9 }}
          onClick={() => advance(-1)}
        >
          <ChevronLeft size={19} />
        </motion.button>
        <motion.button
          aria-label="Next collection"
          whileTap={{ scale: 0.9 }}
          onClick={() => advance(1)}
        >
          <ChevronRight size={19} />
        </motion.button>
      </div>
      <div className="phone-progress" aria-hidden="true">
        {campaigns.map((item, i) => (
          <span key={item.image}>
            {index === i && (
              <motion.span
                layoutId="campaign-position"
                transition={{ duration: reduced ? 0 : 0.27 }}
              />
            )}
          </span>
        ))}
      </div>
    </motion.section>
  );
}
