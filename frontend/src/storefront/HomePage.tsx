import { ArrowRight, RotateCcw, Sparkles, Truck } from "lucide-react";
import { brand } from "../config/brand";
import type { Product } from "../types";
import { latestProducts, matchesPrice, money, priceRanges } from "./catalog";
import ProductGrid, { type ShoppingActions } from "./ProductGrid";
import Campaign from "./Campaign";
import "./home.css";

const categories = ["Kanjivaram", "Banarasi", "Organza", "Silk Sarees", "Handloom", "Chiffon"];

function Flourish() {
  return (
    <svg width="84" height="18" viewBox="0 0 84 18" fill="currentColor" aria-hidden="true">
      <path d="M0 9L58 8.4V9.6Z M55 9L59 6L63 9L59 12Z M67 9Q74 4 83 9Q74 14 67 9M67 7Q66 2 74 1Q72 6 67 7M67 11Q66 16 74 17Q72 12 67 11" />
      <circle cx="65" cy="9" r="1.4" />
    </svg>
  );
}

type HomeProps = {
  products: Product[];
  actions: ShoppingActions;
  loading: boolean;
  error: string;
  shop: (name: string) => void;
  byPrice: (range: string) => void;
  onStory: () => void;
};

export default function HomePage({
  products,
  loading,
  error,
  actions,
  shop,
  byPrice,
  onStory,
}: HomeProps) {
  const bands = priceRanges
    .slice(1)
    .map((range) => ({
      ...range,
      count: products.filter((item) => matchesPrice(item.price, range.value)).length,
    }))
    .filter((range) => range.count);

  return (
    <>
      <Campaign shop={shop} />
      <section className="weaves section-shell" aria-labelledby="categories-title">
        <h2 id="categories-title">
          <Flourish />
          Shop by Category
          <Flourish />
        </h2>
        <div className="grid grid-cols-3 gap-x-3 gap-y-5 md:grid-cols-6 md:gap-x-[1.4vw]">
          {categories.map((name, index) => (
            <button key={name} className="weave" onClick={() => shop(name)}>
              <span className="weave-photo">
                <span
                  style={{
                    backgroundPosition: (index % 3) * 50 + "% " + Math.floor(index / 3) * 100 + "%",
                  }}
                />
              </span>
              {name}
            </button>
          ))}
        </div>
      </section>
      <section className="section-shell arrivals-section">
        <div className="section-topline">
          <h2>New Arrivals</h2>
          <button className="under-link" onClick={() => shop("New Arrivals")}>
            View all <ArrowRight size={16} />
          </button>
        </div>
        {loading ? (
          <div className="product-grid" role="status" aria-label="Loading new arrivals">
            {categories.slice(0, 4).map((name) => (
              <span key={name} className="skeleton-block loading-product-photo" />
            ))}
          </div>
        ) : products.length ? (
          <ProductGrid products={latestProducts(products).slice(0, 4)} actions={actions} />
        ) : (
          <div className="text-center py-8">
            <p>
              {error
                ? "We couldn’t load the latest sarees."
                : "There are no new arrivals at the moment."}
            </p>
            {error && (
              <button className="under-link mt-3" onClick={() => window.location.reload()}>
                Try again
              </button>
            )}
          </div>
        )}
      </section>
      <section className="story-banner">
        <img
          src="/sumitra/hero-1024.webp"
          alt="Maroon Kanjivaram saree with floral gold zari"
          loading="lazy"
        />
        <div className="story-copy">
          <h2>Our story</h2>
          <p>
            From a family showroom to an online collection, we work with weaving families across
            India to bring their sarees to your wardrobe.
          </p>
          <button className="button-light" onClick={onStory}>
            About Sumitra <ArrowRight size={17} />
          </button>
        </div>
      </section>
      {bands.length > 0 && (
        <section className="section-shell budget-section">
          <div className="budget-layout">
            <div className="section-intro budget-intro">
              <h2>Shop by Price</h2>
            </div>
            <div className="budget-list">
              {bands.map((band) => (
                <button key={band.value} className="budget-row" onClick={() => byPrice(band.value)}>
                  <span className="budget-range">{band.label}</span>
                  <span className="budget-meta">
                    {band.count} {band.count === 1 ? "saree" : "sarees"}
                  </span>
                  <ArrowRight size={18} />
                </button>
              ))}
            </div>
          </div>
        </section>
      )}
      <section className="service-strip" aria-label="Shopping with Sumitra">
        <div>
          <Truck className="service-icon" />
          <p>
            <strong>Pan-India delivery</strong>
            <span>Free on orders of {money(brand.freeDeliveryThreshold)} and above</span>
          </p>
        </div>
        <div>
          <Sparkles className="service-icon" />
          <p>
            <strong>Checked by hand</strong>
            <span>We inspect each weave, border and finish</span>
          </p>
        </div>
        <div>
          <RotateCcw className="service-icon" />
          <p>
            <strong>Easy returns</strong>
            <span>7 days to decide</span>
          </p>
        </div>
      </section>
    </>
  );
}
