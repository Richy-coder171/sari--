import { useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Gift,
  Heart,
  MessageCircle,
  RotateCcw,
  ShieldCheck,
  Star,
  Truck,
  ZoomIn,
} from "lucide-react";
import { whatsappHref } from "../config/brand";
import { imageSettle, pressMotion } from "../lib/motion";
import type { Product } from "../types";
import { money, productImage, fabricLabel } from "./catalog";
import ProductGrid, { type ShoppingActions } from "./ProductGrid";
import type { Page } from "./routes";

export default function ProductPage({
  activeProduct,
  products,
  actions,
  navTo,
  showCollection,
  openWhatsApp,
  setCartOpen,
}: {
  activeProduct: Product;
  products: Product[];
  actions: ShoppingActions;
  navTo: (page: Page) => void;
  showCollection: (category: string) => void;
  openWhatsApp: (message: string) => void;
  setCartOpen: (open: boolean) => void;
}) {
  const { wishes, toggleWish, addToCart } = actions;
  const [size, setSize] = useState("Unstitched");
  const [isZoomed, setIsZoomed] = useState(false);
  const related = products.filter((item) => item.id !== activeProduct.id).slice(0, 4);
  return (
    <>
      <section className="product-detail">
        <div className="breadcrumb">
          <button onClick={() => navTo("Home")}>Home</button>
          <span>/</span>
          <button onClick={() => showCollection(activeProduct.category)}>
            {activeProduct.category}
          </button>
          <span>/</span>
          <span>{activeProduct.name}</span>
        </div>
        <div className="detail-layout">
          <div className="detail-gallery">
            <motion.button
              type="button"
              className={`detail-main-image ${isZoomed ? "is-zoomed" : ""}`}
              onClick={() => setIsZoomed((zoomed) => !zoomed)}
              aria-label={isZoomed ? "Zoom out of saree image" : "Zoom into saree image"}
            >
              <motion.img
                src={productImage(activeProduct)}
                alt={`${activeProduct.name}, full view`}
                {...imageSettle}
              />
              <span className="zoom-hint">
                <ZoomIn size={15} /> {isZoomed ? "Click to zoom out" : "Click to zoom"}
              </span>
            </motion.button>
            <div className="detail-thumbnails variant-swatches">
              {[activeProduct, ...related.slice(0, 3)].map((item) => (
                <button
                  key={item.id}
                  className={activeProduct.id === item.id ? "selected" : ""}
                  onClick={() => {
                    actions.openProduct(item);
                  }}
                  aria-label={`Choose ${item.name}`}
                >
                  <img src={productImage(item)} alt={item.name} />
                </button>
              ))}
            </div>
          </div>
          <div className="detail-copy">
            <h1>{activeProduct.name}</h1>
            {activeProduct.rating && (
              <p className="detail-rating">
                <Star size={14} fill="currentColor" /> {activeProduct.rating}
              </p>
            )}
            <p className="detail-price">{money(activeProduct.price)}</p>
            <p className="detail-tax">Inclusive of all taxes</p>
            <p className="detail-description">
              {activeProduct.description ||
                `${activeProduct.name} is a thoughtfully chosen ${activeProduct.category.toLowerCase()} saree from Sumitra Collection, finished by hand with ${activeProduct.note.toLowerCase()}. Each piece carries small variations that are part of its handmade character.`}
            </p>
            <dl className="detail-specs">
              <div>
                <dt>Fabric & weave</dt>
                <dd>
                  {fabricLabel(activeProduct)}
                  {activeProduct.note ? ` · ${activeProduct.note}` : ""}
                </dd>
              </div>
              <div>
                <dt>Colour</dt>
                <dd>{activeProduct.color || "As shown in the image"}</dd>
              </div>
              <div>
                <dt>Occasion</dt>
                <dd>{activeProduct.occasion || "Festive & traditional occasions"}</dd>
              </div>
              <div>
                <dt>Blouse piece</dt>
                <dd>
                  {activeProduct.blouseDetails ||
                    "Unstitched blouse piece included with matching fabric and border."}
                </dd>
              </div>
              <div>
                <dt>Care</dt>
                <dd>
                  {activeProduct.careInstructions ||
                    "Dry clean only. Store wrapped in soft muslin away from direct sunlight."}
                </dd>
              </div>
              <div>
                <dt>Availability</dt>
                <dd>
                  <span
                    className={`stock-label ${typeof activeProduct.stock === "number" && activeProduct.stock <= 0 ? "out" : ""}`}
                  >
                    {typeof activeProduct.stock === "number"
                      ? activeProduct.stock > 5
                        ? `${activeProduct.stock} available`
                        : activeProduct.stock > 0
                          ? `Only ${activeProduct.stock} left in this batch`
                          : "Currently unavailable"
                      : "Available to order"}
                  </span>
                </dd>
              </div>
            </dl>
            <p className="detail-label">Blouse piece option</p>
            <div className="size-options">
              {["Unstitched", "Ready to stitch"].map((option) => (
                <button
                  key={option}
                  className={size === option ? "selected" : ""}
                  onClick={() => setSize(option)}
                  aria-pressed={size === option}
                >
                  {option}
                </button>
              ))}
            </div>
            <motion.button
              className="add-button"
              disabled={typeof activeProduct.stock === "number" && activeProduct.stock <= 0}
              onClick={() => void addToCart(activeProduct.id, size)}
              {...pressMotion}
            >
              {typeof activeProduct.stock === "number" && activeProduct.stock <= 0
                ? "Currently unavailable"
                : `Add to bag · ${money(activeProduct.price)}`}
            </motion.button>
            <p className="urgency-note detail-urgency">
              Packed by hand · Dispatched in 2–3 working days
            </p>
            {whatsappHref() && (
              <motion.button
                className="whatsapp-button"
                onClick={() =>
                  openWhatsApp(
                    `Namaste Sumitra Collection, I would like to know more about ${activeProduct.name} (${money(activeProduct.price)}).`,
                  )
                }
                {...pressMotion}
              >
                <MessageCircle size={17} /> Buy / Inquire on WhatsApp
              </motion.button>
            )}
            <button
              className={`detail-wish ${wishes.includes(activeProduct.id) ? "is-wished" : ""}`}
              onClick={() => toggleWish(activeProduct.id)}
            >
              <Heart size={17} fill={wishes.includes(activeProduct.id) ? "currentColor" : "none"} />
              {wishes.includes(activeProduct.id) ? "Saved to your favorites" : "Save to favorites"}
            </button>
            <div className="detail-perks">
              <p>
                <Truck size={18} /> Complimentary delivery over ₹5,000
              </p>
              <p>
                <ShieldCheck size={17} /> Your sarees are reserved for 30 minutes at checkout
              </p>
              <p>
                <RotateCcw size={17} /> Easy returns within 7 days
              </p>
              <p>
                <Gift size={17} /> Gift wrap available at checkout
              </p>
            </div>
          </div>
        </div>
        <div className="related-section">
          <div className="section-topline">
            <div>
              <h2>You may also like</h2>
            </div>
            <button className="under-link" onClick={() => showCollection(activeProduct.category)}>
              Shop this weave <ArrowRight size={16} />
            </button>
          </div>
          <ProductGrid products={related} actions={actions} />
        </div>
      </section>
      <div className="mobile-product-actions">
        <motion.button
          className="mobile-save"
          aria-label={wishes.includes(activeProduct.id) ? "Remove from saved sarees" : "Save saree"}
          aria-pressed={wishes.includes(activeProduct.id)}
          onClick={() => toggleWish(activeProduct.id)}
          whileTap={{ scale: 0.9 }}
        >
          <Heart size={20} fill={wishes.includes(activeProduct.id) ? "currentColor" : "none"} />
        </motion.button>
        <motion.button
          whileTap={{ scale: 0.97 }}
          disabled={(activeProduct.stock ?? 1) <= 0}
          className="mobile-add"
          onClick={() => void addToCart(activeProduct.id, size)}
        >
          Add to bag
        </motion.button>
        <motion.button
          whileTap={{ scale: 0.97 }}
          disabled={(activeProduct.stock ?? 1) <= 0}
          className="mobile-buy"
          onClick={() => {
            void addToCart(activeProduct.id, size).then((added) => {
              if (added) setCartOpen(true);
            });
          }}
        >
          {(activeProduct.stock ?? 1) <= 0 ? "Sold out" : "Buy now"}
        </motion.button>
      </div>
    </>
  );
}
