import { motion } from "framer-motion";
import { Heart, Star } from "lucide-react";
import { fadeUp, iconPressMotion, pressMotion, staggerContainer } from "../lib/motion";
import type { Product } from "../types";
import { fabricLabel, money, productImage } from "./catalog";

export type ShoppingActions = {
  openProduct: (item: Product) => void;
  wishes: string[];
  toggleWish: (id: string) => void;
  addToCart: (id: string, size?: string) => Promise<boolean>;
};

export default function ProductGrid({
  products,
  actions,
  catalog = false,
}: {
  products: Product[];
  actions: ShoppingActions;
  catalog?: boolean;
}) {
  return (
    <motion.div
      className={catalog ? "product-grid catalog-grid" : "product-grid"}
      variants={staggerContainer}
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, amount: "some" }}
    >
      {products.map((item) => (
        <ProductCard
          key={item.id}
          product={item}
          onOpen={() => actions.openProduct(item)}
          wished={actions.wishes.includes(item.id)}
          toggleWish={() => actions.toggleWish(item.id)}
          onAdd={() => void actions.addToCart(item.id)}
        />
      ))}
    </motion.div>
  );
}

function ProductCard({
  product,
  onOpen,
  wished,
  toggleWish,
  onAdd,
}: {
  product: Product;
  onOpen: () => void;
  wished: boolean;
  toggleWish: () => void;
  onAdd?: () => void;
}) {
  const unavailable = typeof product.stock === "number" && product.stock <= 0;
  return (
    <motion.article variants={fadeUp} className="product-card">
      <div className="product-image-wrap">
        <button className="product-image" onClick={onOpen} aria-label={`View ${product.name}`}>
          <img
            src={productImage(product)}
            alt={`${product.name} saree`}
            loading="lazy"
            decoding="async"
          />
        </button>
        <motion.button
          type="button"
          className={`wish-button ${wished ? "is-wished" : ""}`}
          onClick={toggleWish}
          aria-label={
            wished ? `Remove ${product.name} from favorites` : `Save ${product.name} to favorites`
          }
          aria-pressed={wished}
          {...iconPressMotion}
        >
          <Heart size={18} fill={wished ? "currentColor" : "none"} />
        </motion.button>
        {unavailable && <span className="sold-out-badge">Sold out</span>}
      </div>
      <div className="product-info">
        <span className="product-fabric">{fabricLabel(product)}</span>
        <button className="product-name" onClick={onOpen}>
          {product.name}
        </button>
        <p className="product-note">{product.note}</p>
        <div className="product-meta">
          <strong>{money(product.price)}</strong>
          <span className="product-rating">
            {product.rating ? (
              <>
                <Star size={12} fill="currentColor" /> {product.rating}
              </>
            ) : (
              <span className="sr-only">No reviews yet</span>
            )}
          </span>
        </div>
        <div className="product-card-footer">
          {typeof product.stock === "number" && product.stock > 0 && product.stock <= 5 && (
            <span className="low-stock product-low-stock">Only {product.stock} left</span>
          )}
          {onAdd && (
            <motion.button
              type="button"
              className="quick-add"
              onClick={onAdd}
              disabled={unavailable}
              {...pressMotion}
            >
              {unavailable ? "Sold out" : "Add to bag"}
            </motion.button>
          )}
        </div>
      </div>
    </motion.article>
  );
}
