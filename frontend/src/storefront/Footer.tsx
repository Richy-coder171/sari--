import { useId, useState } from "react";
import { ArrowRight, Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import { brand, instagramHref, isPlaceholder, whatsappHref } from "../config/brand";
import type { Page } from "./routes";
import Wordmark from "./Wordmark";

function Newsletter({ onSubscribe }: { onSubscribe: (email: string) => Promise<void> }) {
  const inputId = useId();
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  return (
    <form
      className="newsletter-form"
      onSubmit={async (event) => {
        event.preventDefault();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          setError("Enter a valid email address.");
          return;
        }
        setError("");
        setSubmitting(true);
        try {
          await onSubscribe(email);
          setEmail("");
        } catch (error) {
          setError(
            error instanceof Error
              ? error.message
              : "We could not save your email. Please try again.",
          );
        } finally {
          setSubmitting(false);
        }
      }}
    >
      <label className="sr-only" htmlFor={inputId}>
        Email address
      </label>
      <input
        id={inputId}
        type="email"
        placeholder="Your email address"
        value={email}
        onChange={(event) => {
          setEmail(event.target.value);
          setError("");
        }}
      />
      <button type="submit" aria-label="Subscribe" disabled={submitting}>
        <ArrowRight size={18} />
      </button>
      {error && (
        <span className="form-error" role="status">
          {error}
        </span>
      )}
    </form>
  );
}

export default function Footer({
  navTo,
  showCollection,
  subscribe,
}: {
  navTo: (page: Page) => void;
  showCollection: (category: string) => void;
  subscribe: (email: string) => Promise<void>;
}) {
  const updates = whatsappHref(
    "Namaste Sumitra Collection, please add me to your WhatsApp updates.",
  );
  const instagram = instagramHref();
  return (
    <footer className="site-footer">
      <div className="footer-main">
        <div className="footer-brand">
          <Wordmark onHome={() => navTo("Home")} />
          <span className="footer-location">CRAFTED WITH CARE IN INDIA</span>
          <div className="footer-contact">
            {!isPlaceholder(brand.storeAddress) && (
              <span>
                <MapPin size={14} /> {brand.storeAddress}
              </span>
            )}
            {!isPlaceholder(brand.supportEmail) && (
              <span>
                <Mail size={14} /> {brand.supportEmail}
              </span>
            )}
            {!isPlaceholder(brand.whatsappNumber) && (
              <span>
                <Phone size={14} /> {brand.whatsappNumber}
              </span>
            )}
          </div>
        </div>
        <div className="footer-column">
          <h3>Explore</h3>
          <button onClick={() => showCollection("New Arrivals")}>New Arrivals</button>
          <button onClick={() => showCollection("Silk Sarees")}>Silk Sarees</button>
          <button onClick={() => showCollection("Bridal & Shaadi")}>Bridal & Shaadi</button>
          <button onClick={() => showCollection("Festive")}>Festive</button>
          <button onClick={() => showCollection("Handloom Cotton")}>Handloom Cotton</button>
        </div>
        <div className="footer-column">
          <h3>We can help</h3>
          <button onClick={() => navTo("contact")}>Contact us</button>
          <button onClick={() => navTo("shipping")}>Shipping & delivery</button>
          <button onClick={() => navTo("refunds")}>Returns & refunds</button>
          <button onClick={() => navTo("About")}>Our story</button>
        </div>
        <div className="footer-news">
          <h3>A note from our showroom</h3>
          <Newsletter onSubscribe={subscribe} />
          {updates && (
            <a href={updates} className="footer-whatsapp">
              <MessageCircle size={16} /> WhatsApp updates
            </a>
          )}
        </div>
      </div>
      <div className="footer-bottom">
        <span>{brand.copyright}</span>
        <span className="footer-legal">
          <button onClick={() => navTo("privacy")}>Privacy</button>
          <button onClick={() => navTo("terms")}>Terms</button>
          {instagram && <a href={instagram}>Instagram</a>}
        </span>
      </div>
    </footer>
  );
}
