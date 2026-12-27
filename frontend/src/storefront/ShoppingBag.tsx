import { useEffect, useState, type FormEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Check, Minus, Plus, Sparkles, X } from "lucide-react";
import { brand, isPromoCodeValid, normalizePromoCode, promoDiscountFor } from "../config/brand";
import { pressMotion } from "../lib/motion";
import type { Product } from "../types";
import { money, productImage } from "./catalog";

export default function ShoppingBag({
  cartOpen,
  cartProducts,
  cartCount,
  promoCode,
  setPromoCode,
  changeQuantity,
  onClose,
  onCheckout,
  onExplore,
}: {
  cartOpen: boolean;
  cartProducts: { id: string; product: Product; quantity: number }[];
  cartCount: number;
  promoCode: string;
  setPromoCode: (code: string) => void;
  changeQuantity: (id: string, delta: number) => Promise<void>;
  onClose: () => void;
  onCheckout: () => void;
  onExplore: () => void;
}) {
  const [promoInput, setPromoInput] = useState("");
  const [promoError, setPromoError] = useState("");
  const subtotal = cartProducts.reduce((sum, line) => sum + line.product.price * line.quantity, 0);
  const discount = promoCode ? promoDiscountFor(subtotal) : 0;
  const delivery =
    subtotal === 0 || subtotal >= brand.freeDeliveryThreshold ? 0 : brand.deliveryFee;
  const cartTotal = Math.max(0, subtotal - discount + delivery);

  useEffect(() => {
    if (!cartOpen) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [cartOpen, onClose]);
  const applyPromo = (event: FormEvent) => {
    event.preventDefault();
    const code = normalizePromoCode(promoInput);
    if (!isPromoCodeValid(code)) {
      setPromoError("Enter a valid promo code.");
      return;
    }
    setPromoCode(brand.promoCode);
    setPromoInput("");
    setPromoError("");
  };
  return (
    <AnimatePresence>
      {cartOpen && (
        <motion.div
          className="drawer-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.24, ease: "easeOut" }}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) onClose();
          }}
        >
          <motion.aside
            className="cart-drawer"
            aria-label="Shopping bag"
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ duration: 0.24, ease: [0.22, 0.61, 0.36, 1] }}
          >
            <div className="drawer-header">
              <div>
                <h2>
                  Your bag <small>({cartCount})</small>
                </h2>
              </div>
              <button className="drawer-close" onClick={() => onClose()} aria-label="Close bag">
                <X size={19} />
              </button>
            </div>
            {cartProducts.length ? (
              <>
                <div className="cart-lines">
                  {cartProducts.map((line) => (
                    <article className="cart-line" key={line.id}>
                      <img src={productImage(line.product)} alt={line.product.name} />
                      <div className="cart-line-copy">
                        <h3>{line.product.name}</h3>
                        <p>{line.id.split(":")[1]}</p>
                        <strong>{money(line.product.price)}</strong>
                        <div className="quantity-control">
                          <button
                            onClick={() => void changeQuantity(line.id, -1)}
                            aria-label="Remove one"
                          >
                            <Minus size={14} />
                          </button>
                          <span>{line.quantity}</span>
                          <button
                            onClick={() => void changeQuantity(line.id, 1)}
                            aria-label="Add one"
                          >
                            <Plus size={14} />
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
                <div className="cart-summary">
                  <div className="promo-block">
                    {promoCode ? (
                      <div className="promo-applied">
                        <span>
                          <Check size={14} /> {promoCode} applied · {brand.promoPercent}% off
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setPromoCode("");
                            setPromoError("");
                          }}
                        >
                          Remove
                        </button>
                      </div>
                    ) : (
                      <form className="promo-form" onSubmit={applyPromo}>
                        <label className="sr-only" htmlFor="promo-code">
                          Promo code
                        </label>
                        <input
                          id="promo-code"
                          value={promoInput}
                          onChange={(event) => {
                            setPromoInput(event.target.value);
                            setPromoError("");
                          }}
                          placeholder="Promo code"
                        />
                        <motion.button type="submit" {...pressMotion}>
                          Apply
                        </motion.button>
                      </form>
                    )}
                    {promoError && (
                      <p className="promo-error" role="status">
                        {promoError}
                      </p>
                    )}
                  </div>
                  <p>
                    <span>Subtotal</span>
                    <strong>{money(subtotal)}</strong>
                  </p>
                  {discount > 0 && (
                    <p className="discount-row">
                      <span>Promo ({promoCode})</span>
                      <strong>−{money(discount)}</strong>
                    </p>
                  )}
                  <p>
                    <span>Delivery</span>
                    <strong>{delivery ? money(delivery) : "Complimentary"}</strong>
                  </p>
                  <div className="cart-total">
                    <span>Total</span>
                    <strong>{money(cartTotal)}</strong>
                  </div>
                  <small>
                    Free shipping on orders of {money(brand.freeDeliveryThreshold)} and above.
                  </small>
                  <motion.button
                    className="add-button"
                    onClick={() => {
                      onCheckout();
                    }}
                    {...pressMotion}
                  >
                    Continue to checkout <ArrowRight size={17} />
                  </motion.button>
                </div>
              </>
            ) : (
              <div className="cart-empty">
                <span>
                  <Sparkles size={30} />
                </span>
                <h3>Your bag is empty.</h3>
                <motion.button
                  className="button-dark"
                  onClick={() => {
                    onExplore();
                  }}
                  {...pressMotion}
                >
                  Explore sarees <ArrowRight size={17} />
                </motion.button>
              </div>
            )}
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
