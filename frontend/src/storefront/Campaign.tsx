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
  const [index, setIndex] = useState(0);
  const slide = campaigns[index];
  function advance(direction: number) {
    setIndex((current) => (current + direction + campaigns.length) % campaigns.length);
  }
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
