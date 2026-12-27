import { useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight, Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import { brand, isPlaceholder, supportEmailHref } from "../config/brand";
import { resolveProductImage } from "../lib/images";
import { fadeUp, imageSettle, pressMotion, staggerContainer, viewportOnce } from "../lib/motion";

const testimonials = [
  {
    quote:
      "The Kanjivaram I chose for my daughter's wedding was even more beautiful in person. The zari work and the personal styling guidance made our family feel truly cared for.",
    name: "Lakshmi R.",
    place: "Chennai",
  },
  {
    quote:
      "Sumitra Collection helped me find a Banarasi for my first Diwali as a bride. The blouse piece and the fall were perfect, and it arrived beautifully packed.",
    name: "Ananya S.",
    place: "Bengaluru",
  },
  {
    quote:
      "My mother has worn handloom her whole life and she immediately recognised the quality of my cotton sari. Warm service, honest guidance and delivery right on time.",
    name: "Meera K.",
    place: "Pune",
  },
];

export default function AboutPage({
  showCollection,
  openWhatsApp,
}: {
  showCollection: (name: string) => void;
  openWhatsApp: (message: string) => void;
}) {
  const [review, setReview] = useState(0);
  return (
    <section className="about-page">
      <div className="about-hero">
        <motion.img
          src={resolveProductImage("hero")}
          alt="A model wearing a handwoven saree from Sumitra Collection"
          {...imageSettle}
        />
        <motion.div variants={staggerContainer} initial="hidden" animate="show">
          <motion.h1 variants={fadeUp}>
            Keeping the<span className="about-title-accent">loom alive.</span>
          </motion.h1>
          <motion.p variants={fadeUp}>
            Sumitra Collection began as a small family showroom with a simple belief: the most
            beautiful things are made slowly, by people who care. Today we bring that same
            traditional sari shop warmth online.
          </motion.p>
        </motion.div>
      </div>
      <motion.div
        className="about-body"
        initial="hidden"
        whileInView="show"
        viewport={viewportOnce}
        variants={staggerContainer}
      >
        <motion.h2 variants={fadeUp}>The hands behind every weave.</motion.h2>
        <motion.p variants={fadeUp}>
          We partner with independent weaving families across India, bringing their work into a
          considered collection of saris made for real life and the milestones within it. Every
          piece carries the rhythm of a handloom and the knowledge passed from one generation to the
          next.
        </motion.p>
        <motion.p variants={fadeUp}>
          From a bride's first Banarasi to a grandmother's favourite handloom cotton, we help you
          find a saree with meaning — and we stay with you through styling, delivery and care.
        </motion.p>
        <motion.button
          className="button-dark"
          onClick={() => showCollection("All sarees")}
          {...pressMotion}
        >
          Find your saree <ArrowRight size={17} />
        </motion.button>
      </motion.div>
      <section className="customer-stories" aria-label="Customer stories">
        <figure aria-live="polite">
          <blockquote>“{testimonials[review].quote}”</blockquote>
          <figcaption>
            {testimonials[review].name} · {testimonials[review].place}
          </figcaption>
        </figure>
        <div className="flex justify-center">
          {testimonials.map((item, index) => (
            <button
              key={item.name}
              aria-label={"Read review by " + item.name}
              aria-pressed={index === review}
              onClick={() => setReview(index)}
              className="grid size-11 place-items-center"
            >
              <span
                className={
                  index === review
                    ? "size-2 rotate-45 bg-current"
                    : "size-2 rotate-45 border border-current"
                }
              />
            </button>
          ))}
        </div>
      </section>
      <motion.section
        className="about-contact section-shell"
        initial="hidden"
        whileInView="show"
        viewport={viewportOnce}
        variants={staggerContainer}
      >
        <motion.div className="about-contact-card" variants={fadeUp}>
          <h2>We would love to help you choose.</h2>
          <div className="about-contact-list">
            {!isPlaceholder(brand.storeAddress) && (
              <p>
                <MapPin size={17} />
                <span>{brand.storeAddress}</span>
              </p>
            )}
            {!isPlaceholder(brand.whatsappNumber) && (
              <p>
                <Phone size={17} />
                <span>{brand.whatsappNumber}</span>
              </p>
            )}
            {!isPlaceholder(brand.supportEmail) && (
              <p>
                <Mail size={17} />
                <span>{brand.supportEmail}</span>
              </p>
            )}
            {!isPlaceholder(brand.careHours) && (
              <p>
                <MessageCircle size={17} />
                <span>{brand.careHours}</span>
              </p>
            )}
          </div>
          <div className="about-contact-actions">
            {!isPlaceholder(brand.whatsappNumber) && (
              <motion.button
                className="button-dark"
                onClick={() =>
                  openWhatsApp("Namaste Sumitra Collection, I would like styling assistance.")
                }
                {...pressMotion}
              >
                <MessageCircle size={16} /> Chat on WhatsApp
              </motion.button>
            )}
            {!isPlaceholder(brand.supportEmail) && (
              <a className="under-link" href={supportEmailHref()}>
                Email our care team <ArrowRight size={15} />
              </a>
            )}
          </div>
        </motion.div>
      </motion.section>
    </section>
  );
}
