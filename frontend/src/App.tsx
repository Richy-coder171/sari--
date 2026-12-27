import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight, Check, Gift, Heart, Home, Mail, MapPin, Menu, MessageCircle, Minus, Phone, Plus,
  RotateCcw, Search, ShieldCheck, ShoppingBag, SlidersHorizontal, Sparkles, Star, Truck, User, X, ZoomIn,
} from "lucide-react";
import { apiRequest, clearCsrfToken, getCartSessionId } from "./lib/api";
import { resolveProductImage } from "./lib/images";
import {
  brand, instagramHref, isPlaceholder, isPromoCodeValid, normalizePromoCode, promoDiscountFor, supportEmailHref, whatsappHref,
} from "./config/brand";
import {
  fadeUp, iconPressMotion, imageSettle, pageTransition, pressMotion, staggerContainer, viewportOnce,
} from "./lib/motion";
import type { Product } from "./types";
import LoginPage from "./pages/auth/LoginPage";
import AccountPage from "./pages/account/AccountPage";
import CreateAccountPage from "./pages/account/CreateAccountPage";
import ResetPasswordPage from "./pages/account/ResetPasswordPage";
import AdminPage from "./pages/admin/AdminPage";
import CheckoutPage from "./pages/checkout/CheckoutPage";
import PolicyPage, { policyCopy } from "./pages/policies/PolicyPage";

type CartLine = { id: string; quantity: number };
type StoreUser = { id: string; email: string; fullName: string; phone?: string; role: string };

const money = (amount: number) => `₹${amount.toLocaleString("en-IN")}`;
const catalogCategories = ["All sarees", "Kanjivaram", "Banarasi", "Organza", "Chiffon", "Bridal", "Handloom"];
const specialCollections = ["New Arrivals", "Silk Sarees", "Bridal & Shaadi", "Festive", "Handloom Cotton", "Daily Elegance"];
const allCollectionCategories = [...new Set([...catalogCategories, ...specialCollections])];
const priceRanges = [
  { value: "", label: "All prices" },
  { value: "under-15000", label: "Under ₹15,000" },
  { value: "15000-25000", label: "₹15,000 – ₹25,000" },
  { value: "above-25000", label: "Above ₹25,000" },
];

function categorySlug(category: string) {
  return category === "All sarees" ? "all" : category.toLowerCase().replace(/[^a-z0-9]+/g, "-");
}
function categoryPath(category: string) {
  return `/collections/${categorySlug(category)}`;
}
function matchesCollection(product: Product, category: string) {
  const haystack = `${product.name} ${product.category} ${product.note} ${product.material || ""} ${product.occasion || ""}`.toLowerCase();
  switch (category) {
    case "All sarees":
    case "New Arrivals":
      return true;
    case "Silk Sarees":
      return /silk|kanjivaram|banarasi/.test(haystack);
    case "Bridal & Shaadi":
      return product.category === "Bridal" || /wedding|bridal|shaadi/.test(haystack);
    case "Festive":
      return /festive/.test(product.occasion?.toLowerCase() || "") || ["Organza", "Chiffon", "Banarasi"].includes(product.category);
    case "Handloom Cotton":
      return /handloom|cotton/.test(haystack);
    case "Daily Elegance":
      return /daily|everyday/.test(product.occasion?.toLowerCase() || "") || ["Chiffon", "Handloom"].includes(product.category);
    default:
      return product.category === category;
  }
}
function routeFromLocation() {
  let path = "/";
  try {
    path = decodeURIComponent(window.location.pathname);
  } catch {
    return { screen: "Home", productId: "temple-maroon", filter: "All sarees" };
  }
  const base = { productId: "temple-maroon", filter: "All sarees" };
  if (path === "/favorites") return { ...base, screen: "Favorites" };
  if (path === "/about") return { ...base, screen: "About" };
  if (path === "/login") return { ...base, screen: "Login" };
  if (path === "/account") return { ...base, screen: "Account" };
  if (path === "/admin") return { ...base, screen: "Admin" };
  if (path === "/checkout") return { ...base, screen: "Checkout" };
  if (path === "/create-account") return { ...base, screen: "CreateAccount" };
  if (path === "/reset-password") return { ...base, screen: "ResetPassword" };
  if (/^\/orders\/[0-9a-f-]+\/confirmation$/i.test(path)) return { ...base, screen: "OrderConfirmation" };
  if (/^\/(privacy|terms|shipping|refunds|contact)$/.test(path)) return { ...base, screen: path.slice(1) };
  const productMatch = path.match(/^\/products\/([a-z0-9-]+)$/);
  if (productMatch) return { ...base, screen: "Product", productId: productMatch[1] };
  const collectionMatch = path.match(/^\/collections\/([a-z0-9-]+)$/);
  if (collectionMatch) {
    const category = allCollectionCategories.find((item) => categorySlug(item) === collectionMatch[1]) ?? "All sarees";
    return { ...base, screen: "Collection", filter: category };
  }
  return { ...base, screen: "Home" };
}
const fabricLabel = (product: Product) => product.material || product.note.split("·")[0].trim() || product.category;
const productImage = (product: Product, fallback = "hero") => resolveProductImage(product.image || fallback);

function ProductCard({ product, onOpen, wished, toggleWish, onAdd, index = 0 }: {
  product: Product;
  onOpen: () => void;
  wished: boolean;
  toggleWish: () => void;
  onAdd?: () => void;
  index?: number;
}) {
  const unavailable = typeof product.stock === "number" && product.stock <= 0;
  return <motion.article variants={fadeUp} className={`product-card product-card-${index % 4}`}>
    <div className="product-image-wrap">
      <button className="product-image" onClick={onOpen} aria-label={`View ${product.name}`}>
        <img src={productImage(product)} alt={`${product.name} saree`} loading="lazy" decoding="async" />
      </button>
      <span className="product-fabric">{fabricLabel(product)}</span>
      <motion.button
        type="button"
        className={`wish-button ${wished ? "is-wished" : ""}`}
        onClick={toggleWish}
        aria-label={wished ? `Remove ${product.name} from favorites` : `Save ${product.name} to favorites`}
        aria-pressed={wished}
        {...iconPressMotion}
      >
        <Heart size={18} fill={wished ? "currentColor" : "none"} />
      </motion.button>
      {unavailable && <span className="sold-out-badge">Sold out</span>}
    </div>
    <div className="product-info">
      <button className="product-name" onClick={onOpen}>{product.name}</button>
      <p className="product-note">{product.note}</p>
      <div className="product-meta">
        <span className="product-rating">{product.rating ? <><Star size={12} fill="currentColor" /> {product.rating}</> : <span className="sr-only">No reviews yet</span>}</span>
        <strong>{money(product.price)}</strong>
      </div>
      <div className="product-card-footer">
        {typeof product.stock === "number" && product.stock > 0 && product.stock <= 5 && <span className="low-stock product-low-stock">Only {product.stock} left</span>}
        {onAdd && <motion.button type="button" className="quick-add" onClick={onAdd} disabled={unavailable} {...pressMotion}>{unavailable ? "Sold out" : "Add to bag"}</motion.button>}
      </div>
    </div>
  </motion.article>;
}

function FilterControls({ categories, category, onCategoryChange, fabric, setFabric, fabricOptions, occasion, setOccasion, occasionOptions, color, setColor, colorOptions, priceRange, setPriceRange, onClear }: {
  categories: string[];
  category: string;
  onCategoryChange: (value: string) => void;
  fabric: string;
  setFabric: (value: string) => void;
  fabricOptions: string[];
  occasion: string;
  setOccasion: (value: string) => void;
  occasionOptions: string[];
  color: string;
  setColor: (value: string) => void;
  colorOptions: string[];
  priceRange: string;
  setPriceRange: (value: string) => void;
  onClear: () => void;
}) {
  const categoryChoices = Array.from(new Set([category, ...categories]));
  return <div className="filter-controls">
    <div className="filter-group">
      <label htmlFor="filter-category">Category</label>
      <select id="filter-category" value={category} onChange={(event) => onCategoryChange(event.target.value)}>
        {categoryChoices.map((item) => <option key={item} value={item}>{item}</option>)}
      </select>
    </div>
    <div className="filter-group">
      <label htmlFor="filter-fabric">Fabric</label>
      <select id="filter-fabric" value={fabric} onChange={(event) => setFabric(event.target.value)}>
        <option value="">All fabrics</option>
        {fabricOptions.map((item) => <option key={item} value={item}>{item}</option>)}
      </select>
    </div>
    <div className="filter-group">
      <label htmlFor="filter-occasion">Occasion</label>
      <select id="filter-occasion" value={occasion} onChange={(event) => setOccasion(event.target.value)}>
        <option value="">All occasions</option>
        {occasionOptions.map((item) => <option key={item} value={item}>{item}</option>)}
      </select>
    </div>
    <div className="filter-group">
      <label htmlFor="filter-color">Colour</label>
      <select id="filter-color" value={color} onChange={(event) => setColor(event.target.value)}>
        <option value="">All colours</option>
        {colorOptions.map((item) => <option key={item} value={item}>{item}</option>)}
      </select>
    </div>
    <div className="filter-group">
      <label htmlFor="filter-price">Price range</label>
      <select id="filter-price" value={priceRange} onChange={(event) => setPriceRange(event.target.value)}>
        {priceRanges.map((range) => <option key={range.value} value={range.value}>{range.label}</option>)}
      </select>
    </div>
    <button type="button" className="filter-clear" onClick={onClear}>Clear all filters</button>
  </div>;
}

function StorefrontSkeleton() {
  return <div className="loading-screen" role="status" aria-label={`Loading ${brand.name} storefront`}>
    <span className="sr-only">Loading the {brand.name} collection…</span>
    <div className="loading-announcement"><span className="skeleton-block" /><span className="skeleton-block" /></div>
    <header className="loading-header"><span className="skeleton-block loading-menu" /><span className="skeleton-block loading-wordmark" /><div><span className="skeleton-block loading-icon" /><span className="skeleton-block loading-icon" /><span className="skeleton-block loading-icon" /></div></header>
    <main>
      <section className="loading-hero"><div className="loading-hero-copy"><span className="skeleton-block loading-kicker" /><span className="skeleton-block loading-title" /><span className="skeleton-block loading-title loading-title-short" /><span className="skeleton-block loading-description" /><span className="skeleton-block loading-description loading-description-short" /><span className="skeleton-block loading-button" /></div><span className="skeleton-block loading-photo" /></section>
      <section className="loading-products" aria-hidden="true"><span className="skeleton-block loading-kicker" /><span className="skeleton-block loading-heading" /><div className="loading-product-grid">{[0, 1, 2, 3].map((item) => <article className="loading-product" key={item}><span className="skeleton-block loading-product-photo" /><span className="skeleton-block loading-product-name" /><span className="skeleton-block loading-product-note" /><span className="skeleton-block loading-product-price" /></article>)}</div></section>
    </main>
  </div>;
}

function Newsletter({ onSubscribe }: { onSubscribe: (email: string) => Promise<void> }) {
  const inputId = useId();
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  return <form className="newsletter-form" onSubmit={async (event) => {
    event.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setError("Enter a valid email address."); return; }
    setError("");
    setSubmitting(true);
    try { await onSubscribe(email); setEmail(""); } catch (error) {
      setError(error instanceof Error ? error.message : "We could not save your email. Please try again.");
    } finally { setSubmitting(false); }
  }}>
    <label className="sr-only" htmlFor={inputId}>Email address</label>
    <input id={inputId} type="email" placeholder="Your email address" value={email} onChange={(event) => { setEmail(event.target.value); setError(""); }} />
    <button type="submit" aria-label="Subscribe" disabled={submitting}><ArrowRight size={18} /></button>
    {error && <span className="form-error" role="status">{error}</span>}
  </form>;
}

const occasionCards = [
  { name: "Wedding & Bridal", filter: "Bridal & Shaadi", image: "bridal" },
  { name: "Festive Wear", filter: "Festive", image: "emerald" },
  { name: "Banarasi Silk", filter: "Banarasi", image: "ivory" },
  { name: "Handloom Cotton", filter: "Handloom Cotton", image: "teal" },
  { name: "Daily Elegance", filter: "Daily Elegance", image: "rose" },
];
const testimonials = [
  { quote: "The Kanjivaram I chose for my daughter's wedding was even more beautiful in person. The zari work and the personal styling guidance made our family feel truly cared for.", name: "Lakshmi R.", place: "Chennai" },
  { quote: "Sumitra Collection helped me find a Banarasi for my first Diwali as a bride. The blouse piece and the fall were perfect, and it arrived beautifully packed.", name: "Ananya S.", place: "Bengaluru" },
  { quote: "My mother has worn handloom her whole life and she immediately recognised the quality of my cotton sari. Warm service, honest guidance and delivery right on time.", name: "Meera K.", place: "Pune" },
];

export default function App() {
  const [products, setProducts] = useState<Product[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [catalogError, setCatalogError] = useState("");
  const [screen, setScreen] = useState(() => routeFromLocation().screen);
  const [productId, setProductId] = useState(() => routeFromLocation().productId);
  const [detailImage, setDetailImage] = useState("maroon");
  const [isZoomed, setIsZoomed] = useState(false);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [wishes, setWishes] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem("sumitra-wishes") ?? "[]") as string[]; } catch { return []; } });
  const [cartOpen, setCartOpen] = useState(false);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [filterDrawerOpen, setFilterDrawerOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState(() => routeFromLocation().filter);
  const [fabric, setFabric] = useState("");
  const [occasion, setOccasion] = useState("");
  const [color, setColor] = useState("");
  const [priceRange, setPriceRange] = useState("");
  const [sort, setSort] = useState("Featured");
  const [promoInput, setPromoInput] = useState("");
  const [promoCode, setPromoCode] = useState("");
  const [promoError, setPromoError] = useState("");
  const [notice, setNotice] = useState("");
  const [user, setUser] = useState<StoreUser | null>(null);
  const [size, setSize] = useState("Unstitched");
  const mobileMenuPanelRef = useRef<HTMLElement | null>(null);
  const mobileMenuButtonRef = useRef<HTMLButtonElement | null>(null);
  const prefersReducedMotion = useReducedMotion();

  const activeProduct = products.find((product) => product.id === productId);
  const cartCount = cart.reduce((sum, line) => sum + line.quantity, 0);
  const cartProducts = cart.map((line) => ({ ...line, product: products.find((item) => item.id === line.id.split(":")[0])! })).filter((line) => line.product);
  const subtotal = cartProducts.reduce((sum, line) => sum + line.product.price * line.quantity, 0);
  const discount = promoCode ? promoDiscountFor(subtotal) : 0;
  const delivery = subtotal === 0 || subtotal >= brand.freeDeliveryThreshold ? 0 : brand.deliveryFee;
  const cartTotal = Math.max(0, subtotal - discount + delivery);

  const fabricOptions = useMemo(() => Array.from(new Set(products.map((item) => item.material || "").filter(Boolean))).sort(), [products]);
  const occasionOptions = useMemo(() => Array.from(new Set(products.map((item) => item.occasion || "").filter(Boolean))).sort(), [products]);
  const colorOptions = useMemo(() => Array.from(new Set(products.map((item) => item.color || "").filter(Boolean))).sort(), [products]);

  const filteredProducts = useMemo(() => {
    const needle = query.toLowerCase().trim();
    let results = products.filter((item) => {
      if (screen === "Favorites" && !wishes.includes(item.id)) return false;
      if (!matchesCollection(item, filter)) return false;
      if (needle && !`${item.name} ${item.category} ${item.note} ${item.material || ""} ${item.color || ""} ${item.occasion || ""}`.toLowerCase().includes(needle)) return false;
      if (fabric && (item.material || "") !== fabric) return false;
      if (occasion && (item.occasion || "") !== occasion) return false;
      if (color && (item.color || "") !== color) return false;
      if (priceRange === "under-15000" && item.price >= 15000) return false;
      if (priceRange === "15000-25000" && (item.price < 15000 || item.price > 25000)) return false;
      if (priceRange === "above-25000" && item.price <= 25000) return false;
      return true;
    });
    if (sort === "Price: low to high") results = [...results].sort((a, b) => a.price - b.price);
    if (sort === "Price: high to low") results = [...results].sort((a, b) => b.price - a.price);
    return results;
  }, [products, filter, query, screen, sort, wishes, fabric, occasion, color, priceRange]);
  const budgetBands = priceRanges.slice(1).map((range) => ({
    ...range,
    count: products.filter((item) => range.value === "under-15000" ? item.price < 15000 : range.value === "15000-25000" ? item.price >= 15000 && item.price <= 25000 : item.price > 25000).length,
  })).filter((range) => range.count > 0);

  useEffect(() => {
    let cancelled = false;
    apiRequest<{ products: Product[] }>("/products").then((catalog) => {
      if (cancelled) return;
      setProducts(catalog.products);
      setCatalogError("");
    }).catch((error: unknown) => {
      if (cancelled) return;
      const message = error instanceof Error ? error.message : "The collection could not be loaded.";
      setCatalogError(message);
      setNotice(`Store connection issue: ${message}`);
    }).finally(() => { if (!cancelled) setIsLoading(false); });
    apiRequest<{ cart: { lines: CartLine[] } }>("/cart").then((cartResponse) => {
      if (!cancelled) setCart(cartResponse.cart.lines.map((line) => ({ id: line.id, quantity: line.quantity })));
    }).catch((error: unknown) => {
      if (!cancelled) setNotice(error instanceof Error ? `Bag connection issue: ${error.message}` : "Your bag could not be loaded.");
    });
    return () => { cancelled = true; };
  }, []);
  useEffect(() => { apiRequest<{ user: StoreUser | null; csrfToken: string | null }>("/auth/me").then((result) => setUser(result.user)).catch(() => {}); }, []);
  useEffect(() => {
    if (!user) return;
    apiRequest<{ productIds: string[] }>("/wishlist").then(async ({ productIds }) => {
      const guests = JSON.parse(localStorage.getItem("sumitra-wishes") ?? "[]") as string[];
      const merged = [...new Set([...productIds, ...guests])];
      setWishes(merged);
      await Promise.all(guests.map((id) => apiRequest("/wishlist", { method: "PUT", body: JSON.stringify({ productId: id, saved: true }) })));
    }).catch(() => {});
  }, [user]);
  useEffect(() => {
    const onPopState = () => {
      const route = routeFromLocation();
      setScreen(route.screen);
      setProductId(route.productId);
      setFilter(route.filter);
      setQuery("");
      setFabric("");
      setOccasion("");
      setColor("");
      setPriceRange("");
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);
  useEffect(() => {
    if (!mobileMenu) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setMobileMenu(false);
      mobileMenuButtonRef.current?.focus();
    };
    const closeOnOutsidePointer = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (!mobileMenuPanelRef.current?.contains(target) && !mobileMenuButtonRef.current?.contains(target)) setMobileMenu(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    window.addEventListener("pointerdown", closeOnOutsidePointer);
    return () => {
      window.removeEventListener("keydown", closeOnEscape);
      window.removeEventListener("pointerdown", closeOnOutsidePointer);
    };
  }, [mobileMenu]);
  useEffect(() => {
    if (screen === "Product") {
      const selected = products.find((item) => item.id === productId);
      if (selected) setDetailImage(selected.image);
      setIsZoomed(false);
    }
  }, [products, productId, screen]);
  useEffect(() => { localStorage.setItem("sumitra-wishes", JSON.stringify(wishes)); }, [wishes]);
  useEffect(() => { window.scrollTo({ top: 0, behavior: "smooth" }); setMobileMenu(false); setFilterDrawerOpen(false); }, [screen]);
  useEffect(() => { if (!notice) return; const timeout = window.setTimeout(() => setNotice(""), 3200); return () => window.clearTimeout(timeout); }, [notice]);

  const openWhatsApp = (message?: string) => {
    const link = whatsappHref(message);
    if (link) { window.open(link, "_blank", "noopener,noreferrer"); return; }
    setNotice("WhatsApp support is unavailable.");
  };
  const openInstagram = () => {
    const link = instagramHref();
    if (link) { window.open(link, "_blank", "noopener,noreferrer"); return; }
    setNotice("Instagram is unavailable.");
  };
  const openSupportEmail = () => {
    const link = supportEmailHref();
    if (link) { window.location.href = link; return; }
    setNotice("Email support is unavailable.");
  };

  const openProduct = (item: Product) => {
    window.history.pushState({}, "", `/products/${encodeURIComponent(item.id)}`);
    setProductId(item.id);
    setDetailImage(item.image);
    setSize("Unstitched");
    setScreen("Product");
  };
  const clearExtraFilters = () => { setFabric(""); setOccasion(""); setColor(""); setPriceRange(""); };
  const showCollection = (category = "All sarees") => {
    window.history.pushState({}, "", categoryPath(category));
    setFilter(category);
    setQuery("");
    clearExtraFilters();
    setSort("Featured");
    setScreen("Collection");
    setFilterDrawerOpen(false);
  };
  const selectCategory = (category: string) => {
    window.history.pushState({}, "", categoryPath(category));
    setFilter(category);
    setScreen("Collection");
  };
  const showCollectionByPrice = (range: string) => {
    window.history.pushState({}, "", categoryPath("All sarees"));
    setFilter("All sarees");
    setQuery("");
    setFabric("");
    setOccasion("");
    setColor("");
    setPriceRange(range);
    setSort("Featured");
    setScreen("Collection");
    setFilterDrawerOpen(false);
  };
  const clearFilters = () => {
    setFilter("All sarees");
    setQuery("");
    clearExtraFilters();
    if (screen === "Collection") window.history.replaceState({}, "", categoryPath("All sarees"));
  };
  const toggleWish = (id: string) => {
    const saved = !wishes.includes(id);
    setWishes((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
    if (user) void apiRequest("/wishlist", { method: "PUT", body: JSON.stringify({ productId: id, saved }) }).catch((error) => setNotice(error instanceof Error ? error.message : "Could not save this favorite."));
  };
  const addToCart = async (id: string, chosenSize = "Unstitched") => {
    try {
      const result = await apiRequest<{ cart: { lines: CartLine[] } }>("/cart/items", { method: "POST", body: JSON.stringify({ productId: id, size: chosenSize }) });
      setCart(result.cart.lines.map((line) => ({ id: line.id, quantity: line.quantity })));
      setNotice("Added to your bag.");
      return true;
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not add this saree to your bag."); return false; }
  };
  const changeQuantity = async (lineId: string, delta: number) => {
    const quantity = Math.max(0, (cart.find((line) => line.id === lineId)?.quantity ?? 0) + delta);
    try {
      const result = await apiRequest<{ cart: { lines: CartLine[] } }>("/cart/items", { method: "PATCH", body: JSON.stringify({ id: lineId, quantity }) });
      setCart(result.cart.lines.map((line) => ({ id: line.id, quantity: line.quantity })));
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not update your bag."); }
  };
  const applyPromo = (event: FormEvent) => {
    event.preventDefault();
    const code = normalizePromoCode(promoInput);
    if (!isPromoCodeValid(code)) { setPromoError("Enter a valid promo code."); return; }
    setPromoCode(brand.promoCode);
    setPromoInput("");
    setPromoError("");
    setNotice(`${brand.promoCode} applied — ${brand.promoPercent}% off your sarees.`);
  };
  const navTo = (destination: string) => {
    const routes: Record<string, string> = { Home: "/", Favorites: "/favorites", About: "/about", Login: "/login", Account: "/account", Admin: "/admin", Checkout: "/checkout", CreateAccount: "/create-account", privacy: "/privacy", terms: "/terms", shipping: "/shipping", refunds: "/refunds", contact: "/contact" };
    const route = routes[destination] || categoryPath("All sarees");
    window.history.pushState({}, "", route);
    setScreen(destination);
    setQuery("");
    clearExtraFilters();
    if (destination === "Collection") setFilter("All sarees");
    if (destination === "Favorites") setFilter("All sarees");
  };
  const subscribe = async (email: string) => {
    await apiRequest<{ subscribed: boolean }>("/newsletter", { method: "POST", body: JSON.stringify({ email }) });
    setNotice("You're on the list. Look out for a letter from Sumitra Collection.");
  };
  const navLinks = [
    ["Home", "Home"],
    ["New Arrivals", "New Arrivals"],
    ["Bridal & Shaadi", "Bridal & Shaadi"],
    ["Silk Sarees", "Silk Sarees"],
    ["Festive", "Festive"],
    ["Our Story", "About"],
  ];
  const activeDesktopDestination = screen === "Home"
    ? "Home"
    : screen === "About"
      ? "About"
      : screen === "Collection"
        ? navLinks.find(([, destination]) => destination === filter)?.[1] || null
        : screen === "Product" && activeProduct
          ? navLinks.find(([, destination]) => ["Bridal & Shaadi", "Silk Sarees", "Festive"].includes(destination) && matchesCollection(activeProduct, destination))?.[1] || null
          : null;
  const activeMobileTab = cartOpen ? "bag" : screen === "Home" ? "home" : screen === "Collection" ? "shop" : screen === "Favorites" ? "saved" : null;
  const navIndicatorTransition = prefersReducedMotion ? { duration: 0.01 } : { type: "spring" as const, stiffness: 400, damping: 30 };
  const mobileMenuVariants = {
    closed: { opacity: 0, y: prefersReducedMotion ? 0 : -8, transition: { duration: prefersReducedMotion ? 0.01 : 0.16, ease: "easeOut" as const } },
    open: { opacity: 1, y: 0, transition: { duration: prefersReducedMotion ? 0.01 : 0.2, ease: "easeOut" as const, delayChildren: prefersReducedMotion ? 0 : 0.02, staggerChildren: prefersReducedMotion ? 0 : 0.035 } },
  };
  const mobileMenuItemVariants = {
    closed: { opacity: 0, y: prefersReducedMotion ? 0 : -5 },
    open: { opacity: 1, y: 0, transition: { duration: prefersReducedMotion ? 0.01 : 0.14, ease: "easeOut" as const } },
  };
  const followNavLink = (destination: string) => {
    if (destination === "Home" || destination === "About") navTo(destination);
    else showCollection(destination);
    setMobileMenu(false);
  };
  const loginDestination = screen === "Admin" ? "Admin" : "Account";
  const loginPage = <LoginPage
    onBack={() => navTo("Home")}
    onGuest={() => navTo("Home")}
    onCreateAccount={() => navTo("CreateAccount")}
    onPolicy={(page) => navTo(page)}
    onForgotPassword={async (email) => { await apiRequest("/auth/password-reset", { method: "POST", body: JSON.stringify({ email }) }); }}
    onSubmit={async (values) => {
      if (values.mode === "mobile") {
        const phone = `${values.countryCode}${values.mobile}`;
        if (!values.code) { await apiRequest("/auth/otp/request", { method: "POST", body: JSON.stringify({ phone }) }); return; }
        const result = await apiRequest<{ user: StoreUser }>("/auth/otp/verify", { method: "POST", body: JSON.stringify({ phone, code: values.code }) });
        setUser(result.user);
      } else {
        const result = await apiRequest<{ user: StoreUser }>("/auth/login", { method: "POST", body: JSON.stringify({ email: values.email, password: values.password }) });
        setUser(result.user);
      }
      await apiRequest<{ csrfToken: string | null }>("/auth/me");
      navTo(loginDestination);
    }}
  />;

  if (screen === "Login") return loginPage;
  if(screen==="ResetPassword")return <ResetPasswordPage token={new URLSearchParams(window.location.search).get("token")||""} onBack={()=>navTo("Login")} onDone={()=>navTo("Login")} />;
  if(screen==="CreateAccount")return <CreateAccountPage onBack={()=>navTo("Login")} onCreated={(created)=>{setUser(created);navTo("Account")}} onGuest={()=>navTo("Home")} onPolicy={(page)=>navTo(page)} />;
  if(screen==="Account")return user?<AccountPage user={user} onPhoneVerified={(phone)=>setUser({...user,phone})} onBack={()=>navTo("Home")} onAdmin={()=>navTo("Admin")} onLogout={async()=>{await apiRequest("/auth/logout",{method:"POST",body:"{}"});setUser(null);clearCsrfToken();navTo("Home")}} />:loginPage;
  if(screen==="Admin")return user?.role==="admin"?<AdminPage onBack={()=>navTo("Home")} />:loginPage;
  if(screen==="Checkout")return <CheckoutPage cartId={getCartSessionId()} user={user} promoCode={promoCode} lines={cartProducts.map((line)=>({name:line.product.name,price:line.product.price,quantity:line.quantity,option:line.id.split(":")[1]}))} onBack={()=>{navTo("Home");setCartOpen(true)}} />;
  if(screen in policyCopy)return <PolicyPage page={screen as keyof typeof policyCopy} onBack={()=>navTo("Home")} />;
  if(screen==="OrderConfirmation") {
    const orderId = window.location.pathname.match(/^\/orders\/([^/]+)\/confirmation$/i)?.[1];
    const orderNumber = orderId ? sessionStorage.getItem(`sumitra-order-number:${orderId}`) : null;
    return <motion.main className="confirmation-page" variants={pageTransition} initial="initial" animate="animate"><div className="confirmation-card"><h1>Your order is confirmed.</h1>{orderNumber && <p className="order-number">Order {orderNumber}</p>}<p>Thank you for choosing {brand.name}. We will send your confirmation and delivery updates by email, and our team is here on WhatsApp if you need us.</p><div className="confirmation-actions"><motion.button className="button-dark" {...pressMotion} onClick={() => navTo("Account")}>View your orders <ArrowRight size={16} /></motion.button><motion.button className="under-link" {...pressMotion} onClick={() => navTo("Home")}>Return to the collection</motion.button></div></div></motion.main>;
  }
  if (isLoading) return <StorefrontSkeleton />;

  const catalogTitle = screen === "Favorites" ? "Your saved pieces" : filter === "All sarees" ? "A collection of keepsakes." : filter === "New Arrivals" ? "Newly arrived weaves." : filter === "Bridal & Shaadi" ? "The Bridal & Shaadi edit." : filter === "Silk Sarees" ? "Silk sarees, woven to last." : filter === "Festive" ? "The festive edit." : filter === "Handloom Cotton" ? "Handloom cotton, everyday ease." : filter === "Daily Elegance" ? "Daily elegance." : `${filter}, woven to last.`;
  const catalogSubtitle = screen === "Favorites" ? "Pieces you've saved from the Sumitra Collection — ready when you are." : filter === "Bridal & Shaadi" ? "Heirloom silks and ceremonial drapes for the wedding season and every shaadi ritual." : filter === "Silk Sarees" ? "Pure silk and handloom weaves with zari borders, temple motifs and graceful pallus." : filter === "Festive" ? "Luminous organzas, Banarasi brocades and soft drapes for every celebration." : "Thoughtfully chosen traditional sarees, made to stay with you for years.";
  const hasActiveFilters = Boolean(query || fabric || occasion || color || priceRange || filter !== "All sarees");
  const categoryHeroImage = filter === "All sarees" ? "ivory" : (products.find((item) => matchesCollection(item, filter))?.image ?? "hero");
  const routeKey = screen === "Product" ? `product-${productId}` : screen === "Collection" ? `collection-${filter}` : screen;

  return <div className={`storefront ${screen === "Product" ? "has-product" : ""}`}>
    <div className="announcement"><span>Complimentary delivery on orders over ₹5,000</span><span className="announcement-right">Small-batch weaves · Ships in 2–3 working days</span></div>
    <header className="site-header">
      <motion.button ref={mobileMenuButtonRef} type="button" className="mobile-menu-button" onClick={() => setMobileMenu((isOpen) => !isOpen)} aria-label={mobileMenu ? "Close menu" : "Open menu"} aria-expanded={mobileMenu} aria-controls="mobile-site-navigation" {...iconPressMotion}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.span key={mobileMenu ? "close" : "menu"} className="inline-flex" initial={{ opacity: 0, rotate: prefersReducedMotion ? 0 : mobileMenu ? 90 : -90 }} animate={{ opacity: 1, rotate: 0 }} exit={{ opacity: 0, rotate: prefersReducedMotion ? 0 : mobileMenu ? -90 : 90 }} transition={{ duration: prefersReducedMotion ? 0.01 : 0.18 }}>
            {mobileMenu ? <X size={21} /> : <Menu size={21} />}
          </motion.span>
        </AnimatePresence>
      </motion.button>
      <button className="wordmark" onClick={() => navTo("Home")} aria-label={`${brand.name} home`}>
        <span className="wordmark-name">SUMITRA <em>COLLECTION</em></span>
        <span className="wordmark-tag">{brand.tagline.toUpperCase()}</span>
      </button>
      <nav className="desktop-nav" aria-label="Main navigation">
        {navLinks.map(([label, destination]) => {
          const isActive = activeDesktopDestination === destination;
          return <button key={label} aria-current={isActive ? "page" : undefined} onClick={() => followNavLink(destination)}>
            {isActive && <motion.span className="desktop-nav-indicator" layoutId="desktop-nav-indicator" transition={navIndicatorTransition} />}
            <span>{label}</span>
          </button>;
        })}
      </nav>
      <AnimatePresence initial={false}>
        {mobileMenu && <motion.nav ref={mobileMenuPanelRef} id="mobile-site-navigation" className="mobile-menu-panel" aria-label="Mobile navigation" initial="closed" animate="open" exit="closed" variants={mobileMenuVariants}>
          {navLinks.map(([label, destination]) => <motion.button key={label} aria-current={activeDesktopDestination === destination ? "page" : undefined} variants={mobileMenuItemVariants} onClick={() => followNavLink(destination)}>{label}</motion.button>)}
          <motion.button variants={mobileMenuItemVariants} className="nav-account-mobile" onClick={() => { navTo(user ? "Account" : "Login"); setMobileMenu(false); }}>{user ? "Your Account" : "Sign In / Create Account"}</motion.button>
        </motion.nav>}
      </AnimatePresence>
      <div className="header-tools">
        <motion.button type="button" aria-label="Search" onClick={() => setSearchOpen(!searchOpen)} {...iconPressMotion}><Search size={20} /></motion.button>
        <motion.button type="button" aria-label={`Favorites, ${wishes.length} saved`} onClick={() => navTo("Favorites")} {...iconPressMotion}><Heart size={20} />{wishes.length > 0 && <i>{wishes.length}</i>}</motion.button>
        <motion.button type="button" className="header-account" aria-label={user ? "Your account" : "Sign in"} onClick={() => navTo(user ? "Account" : "Login")} {...iconPressMotion}><User size={19} /><span>{user ? "Account" : "Sign In"}</span></motion.button>
        <motion.button type="button" aria-label={`Shopping bag, ${cartCount} items`} onClick={() => setCartOpen(true)} {...iconPressMotion}><ShoppingBag size={20} />{cartCount > 0 && <i>{cartCount}</i>}</motion.button>
      </div>
    </header>
    <AnimatePresence>
      {searchOpen && <motion.form
        key="search"
        className="search-panel"
        initial={{ opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -12 }}
        transition={{ duration: 0.22, ease: "easeOut" }}
        onSubmit={(event) => { event.preventDefault(); window.history.pushState({}, "", categoryPath("All sarees")); setFilter("All sarees"); clearExtraFilters(); setScreen("Collection"); setSearchOpen(false); }}
      >
        <Search size={20} />
        <input autoFocus placeholder="Search by weave, colour or occasion" value={query} onChange={(event) => setQuery(event.target.value)} />
        <button type="submit">Search</button>
        <button type="button" className="search-close" onClick={() => { setSearchOpen(false); setQuery(""); }} aria-label="Close search"><X size={18} /></button>
      </motion.form>}
    </AnimatePresence>

    <main>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={routeKey} variants={pageTransition} initial="initial" animate="animate" exit="exit">
          {screen === "Home" && <>
            <motion.section className="home-hero" initial="hidden" animate="show">
              <div className="hero-visual">
                <motion.img className="home-hero-image" src="/sumitra/hero-1024.webp" srcSet="/sumitra/hero-640.webp 640w, /sumitra/hero-1024.webp 1024w, /sumitra/hero-1400.webp 1400w" sizes="(max-width: 720px) 100vw, 70vw" width={1792} height={768} fetchPriority="high" decoding="async" alt="Model draped in a festive handwoven silk saree" {...imageSettle} />
              </div>
              <span className="hero-beam" aria-hidden="true" />
              <motion.div className="hero-content" variants={staggerContainer} initial="hidden" animate="show">
                <motion.h1 variants={fadeUp}>Timeless weaves,<span className="hero-title-accent">woven for your story.</span></motion.h1>
                <motion.p variants={fadeUp}>Handpicked silk and handloom sarees for every occasion.</motion.p>
                <motion.div variants={fadeUp} className="hero-actions">
                  <motion.button className="button-dark" onClick={() => showCollection("All sarees")} {...pressMotion}>Explore Collection <ArrowRight size={17} /></motion.button>
                  <motion.button className="hero-link" onClick={() => showCollection("Bridal & Shaadi")} {...pressMotion}>Bridal & Shaadi Edit <ArrowRight size={16} /></motion.button>
                </motion.div>
              </motion.div>
            </motion.section>

            <section className="section-shell category-section">
              <motion.div className="section-intro" initial="hidden" whileInView="show" viewport={viewportOnce} variants={staggerContainer}>
                <motion.h2 variants={fadeUp}>A weave for every chapter.</motion.h2>
              </motion.div>
              <motion.div className="category-editorial" variants={staggerContainer} initial="hidden" whileInView="show" viewport={viewportOnce}>
                {occasionCards.map((category) => <motion.button className="category-editorial-card" key={category.name} onClick={() => showCollection(category.filter)} variants={fadeUp} whileHover={{ y: -4 }} whileTap={{ scale: 0.98 }} transition={{ type: "spring", stiffness: 400, damping: 24 }}>
                  <span className="category-photo"><img src={resolveProductImage(category.image)} alt={`${category.name} saree`} loading="lazy" decoding="async" /></span>
                  <span className="category-name">{category.name}<ArrowRight size={17} /></span>
                </motion.button>)}
              </motion.div>
            </section>

            <section className="section-shell arrivals-section">
              <motion.div className="section-topline" initial="hidden" whileInView="show" viewport={viewportOnce} variants={staggerContainer}>
                <motion.div variants={fadeUp}><h2>Pieces to pass down.</h2></motion.div>
                <motion.button className="under-link" variants={fadeUp} onClick={() => showCollection("All sarees")} {...pressMotion}>View all sarees <ArrowRight size={16} /></motion.button>
              </motion.div>
              <motion.div className="product-grid home-grid" variants={staggerContainer} initial="hidden" whileInView="show" viewport={viewportOnce}>
                {products.slice(0, 4).map((item, index) => <ProductCard key={item.id} product={item} index={index} onOpen={() => openProduct(item)} wished={wishes.includes(item.id)} toggleWish={() => toggleWish(item.id)} onAdd={() => void addToCart(item.id)} />)}
              </motion.div>
            </section>

            {budgetBands.length > 0 && <section className="section-shell budget-section" aria-labelledby="budget-heading">
              <motion.div className="budget-layout" initial="hidden" whileInView="show" viewport={viewportOnce} variants={staggerContainer}>
                <motion.div className="section-intro budget-intro" variants={fadeUp}>
                  <h2 id="budget-heading">Find your weave by budget.</h2>
                  <p className="budget-note">Choose a range to see every saree in it.</p>
                </motion.div>
                <motion.div className="budget-list" variants={staggerContainer}>
                  {budgetBands.map((band) => <motion.div key={band.value} variants={fadeUp}>
                    <button type="button" className="budget-row" onClick={() => showCollectionByPrice(band.value)}>
                      <span className="budget-range">{band.label}</span>
                      <span className="budget-meta">{band.count} {band.count === 1 ? "saree" : "sarees"}</span>
                      <ArrowRight size={18} aria-hidden="true" />
                    </button>
                  </motion.div>)}
                </motion.div>
              </motion.div>
            </section>}

            <motion.section className="values-section" initial="hidden" whileInView="show" viewport={viewportOnce} variants={staggerContainer}>
              <div className="section-shell">
                <motion.div className="section-intro section-intro-center" variants={fadeUp}><h2>The warmth of a traditional showroom, online.</h2></motion.div>
                <div className="values-grid">
                  <motion.article className="value-card" variants={fadeUp}><span className="value-icon"><Sparkles size={22} /></span><h3>Authentic Weaves</h3><p>Sourced in small batches from trusted weaving clusters in Kanchipuram, Varanasi, Bhagalpur and beyond.</p></motion.article>
                  <motion.article className="value-card" variants={fadeUp}><span className="value-icon"><ShieldCheck size={22} /></span><h3>Handpicked Quality</h3><p>Every saree is checked by hand for weave, zari, fall and finish before it reaches your home.</p></motion.article>
                  <motion.article className="value-card" variants={fadeUp}><span className="value-icon"><MessageCircle size={22} /></span><h3>Personal Styling & WhatsApp Assistance</h3><p>Share your occasion, budget and colour palette — our stylists help you choose with patience and warmth.</p></motion.article>
                  <motion.article className="value-card" variants={fadeUp}><span className="value-icon"><Truck size={22} /></span><h3>Pan-India Delivery</h3><p>Beautifully wrapped and dispatched in 2–3 working days. Complimentary shipping over ₹5,000.</p></motion.article>
                </div>
                <motion.div className="values-cta" variants={fadeUp}><motion.button className="button-outline" onClick={() => openWhatsApp("Namaste Sumitra Collection, I would like personal styling help choosing a saree.")} {...pressMotion}><MessageCircle size={17} /> Chat on WhatsApp</motion.button></motion.div>
              </div>
            </motion.section>

            <motion.section className="story-banner" initial="hidden" whileInView="show" viewport={viewportOnce} variants={fadeUp}>
              <img src={resolveProductImage("bridal")} alt="Detail of an ivory bridal handloom saree" loading="lazy" decoding="async" />
              <div className="story-copy"><h2>Made slowly.<br />Kept forever.</h2><motion.button className="button-light" onClick={() => navTo("About")} {...pressMotion}>Meet our makers <ArrowRight size={16} /></motion.button></div>
            </motion.section>

            <motion.section className="reviews-section section-shell" initial="hidden" whileInView="show" viewport={viewportOnce} variants={staggerContainer}>
              <motion.div className="section-intro section-intro-center" variants={fadeUp}><h2>Kind words from our patrons.</h2></motion.div>
              <div className="reviews-grid">
                {testimonials.map((review) => <motion.figure className="review-card" key={review.name} variants={fadeUp}><div className="review-stars" aria-label="5 out of 5 stars">{[0, 1, 2, 3, 4].map((star) => <Star key={star} size={14} fill="currentColor" />)}</div><blockquote>“{review.quote}”</blockquote><figcaption><strong>{review.name}</strong><span>{review.place}</span></figcaption></motion.figure>)}
              </div>
            </motion.section>

            <motion.section className="service-strip" initial="hidden" whileInView="show" viewport={viewportOnce} variants={staggerContainer}>
              <motion.div variants={fadeUp}><Truck size={22} className="service-icon" /><p><strong>Careful delivery</strong><span>Ships in 2–3 days · Free over ₹5,000</span></p></motion.div>
              <motion.div variants={fadeUp}><Sparkles size={21} className="service-icon" /><p><strong>Made by hand</strong><span>Small-batch weaves from India</span></p></motion.div>
              <motion.div variants={fadeUp}><RotateCcw size={21} className="service-icon" /><p><strong>Easy returns</strong><span>7 days to decide</span></p></motion.div>
            </motion.section>

            <motion.section className="newsletter" initial="hidden" whileInView="show" viewport={viewportOnce} variants={staggerContainer}>
              <motion.h2 variants={fadeUp}>A little beauty in your inbox.</motion.h2>
              <motion.p variants={fadeUp}>New weaves and festive edits, sent to your inbox.</motion.p>
              <motion.div className="newsletter-actions" variants={fadeUp}><Newsletter onSubscribe={subscribe} /><motion.button className="button-outline" onClick={() => openWhatsApp("Namaste Sumitra Collection, please share new arrivals and updates on WhatsApp.")} {...pressMotion}><MessageCircle size={17} /> Get updates on WhatsApp</motion.button></motion.div>
            </motion.section>
          </>}

          {(screen === "Collection" || screen === "Favorites") && <section className="catalog-page">
            <motion.div className="catalog-hero" initial="hidden" animate="show" variants={fadeUp}>
              <img src={resolveProductImage(categoryHeroImage)} alt="Traditional saree from the Sumitra Collection" />
              <div><h1>{catalogTitle}</h1><p>{catalogSubtitle}</p></div>
            </motion.div>
            <div className="catalog-toolbar">
              <div className="filter-list" role="tablist" aria-label="Saree categories">
                {catalogCategories.map((category) => <button key={category} role="tab" aria-selected={filter === category} className={filter === category ? "active" : ""} onClick={() => selectCategory(category)}>
                  {filter === category && <motion.span className="active-category-pill" layoutId="active-category-pill" transition={{ type: "spring", stiffness: 400, damping: 30 }} />}
                  <span className="filter-list-label">{category}</span>
                </button>)}
              </div>
              <div className="catalog-toolbar-right">
                <motion.button type="button" className="filter-trigger" onClick={() => setFilterDrawerOpen(true)} {...pressMotion}><SlidersHorizontal size={16} /> Filters{hasActiveFilters && <i />}</motion.button>
                <label className="sort-select">Sort by <select value={sort} onChange={(event) => setSort(event.target.value)}><option>Featured</option><option>Price: low to high</option><option>Price: high to low</option></select></label>
              </div>
            </div>
            <div className="catalog-layout">
              <aside className="filter-sidebar" aria-label="Filter sarees">
                <h2>Filters</h2>
                <FilterControls categories={catalogCategories} category={filter} onCategoryChange={selectCategory} fabric={fabric} setFabric={setFabric} fabricOptions={fabricOptions} occasion={occasion} setOccasion={setOccasion} occasionOptions={occasionOptions} color={color} setColor={setColor} colorOptions={colorOptions} priceRange={priceRange} setPriceRange={setPriceRange} onClear={clearFilters} />
              </aside>
              <div className="catalog-results">
                {catalogError ? <div className="empty-state"><span>!</span><h2>We couldn't load the collection.</h2><p>The catalog service is unavailable. Check your connection and refresh to try again.</p><motion.button className="button-dark" onClick={() => window.location.reload()} {...pressMotion}>Try again</motion.button></div> : <>
                  <div className="results-top"><p className="result-count">{filteredProducts.length} {filteredProducts.length === 1 ? "piece" : "pieces"}</p>{hasActiveFilters && <button className="clear-inline" onClick={clearFilters}>Clear all filters</button>}</div>
                  {filteredProducts.length ? <motion.div className="product-grid catalog-grid" variants={staggerContainer} initial="hidden" whileInView="show" viewport={viewportOnce}>
                    {filteredProducts.map((item, index) => <ProductCard key={item.id} product={item} index={index} onOpen={() => openProduct(item)} wished={wishes.includes(item.id)} toggleWish={() => toggleWish(item.id)} onAdd={() => void addToCart(item.id)} />)}
                  </motion.div> : <div className="empty-state"><span><Heart size={34} /></span><h2>{screen === "Favorites" ? "Your list is waiting." : "No pieces found."}</h2><p>{screen === "Favorites" ? "Save a saree you love and it will find a place here." : "Try another weave, colour or occasion — our collection has a drape for every story."}</p><motion.button className="button-dark" onClick={() => screen === "Favorites" ? showCollection("All sarees") : clearFilters()} {...pressMotion}>{screen === "Favorites" ? "Explore the collection" : "Clear filters"}</motion.button></div>}
                </>}
              </div>
            </div>
          </section>}

          {screen === "Product" && activeProduct && <section className="product-detail">
            <div className="breadcrumb"><button onClick={() => navTo("Home")}>Home</button><span>/</span><button onClick={() => showCollection(activeProduct.category)}>{activeProduct.category}</button><span>/</span><span>{activeProduct.name}</span></div>
            <div className="detail-layout">
              <div className="detail-gallery">
                <motion.button type="button" className={`detail-main-image ${isZoomed ? "is-zoomed" : ""}`} onClick={() => setIsZoomed((zoomed) => !zoomed)} aria-label={isZoomed ? "Zoom out of saree image" : "Zoom into saree image"}>
                  <motion.img src={resolveProductImage(detailImage)} alt={`${activeProduct.name}, full view`} {...imageSettle} />
                  <span className="zoom-hint"><ZoomIn size={15} /> {isZoomed ? "Click to zoom out" : "Click to zoom"}</span>
                </motion.button>
                <div className="detail-thumbnails variant-swatches">{products.slice(0, 4).map((item) => <button key={item.id} className={activeProduct.id === item.id ? "selected" : ""} onClick={() => { window.history.pushState({}, "", `/products/${encodeURIComponent(item.id)}`); setProductId(item.id); setDetailImage(item.image); setIsZoomed(false); }} aria-label={`Choose ${item.name}`}><img src={productImage(item)} alt={item.name} /></button>)}</div>
              </div>
              <div className="detail-copy">
                <h1>{activeProduct.name}</h1>
                {activeProduct.rating && <p className="detail-rating"><Star size={14} fill="currentColor" /> {activeProduct.rating}</p>}
                <p className="detail-price">{money(activeProduct.price)}</p>
                <p className="detail-tax">Inclusive of all taxes</p>
                <p className="detail-description">{activeProduct.description || `${activeProduct.name} is a thoughtfully chosen ${activeProduct.category.toLowerCase()} saree from Sumitra Collection, finished by hand with ${activeProduct.note.toLowerCase()}. Each piece carries small variations that are part of its handmade character.`}</p>
                <dl className="detail-specs">
                  <div><dt>Fabric & weave</dt><dd>{fabricLabel(activeProduct)}{activeProduct.note ? ` · ${activeProduct.note}` : ""}</dd></div>
                  <div><dt>Colour</dt><dd>{activeProduct.color || "As shown in the image"}</dd></div>
                  <div><dt>Occasion</dt><dd>{activeProduct.occasion || "Festive & traditional occasions"}</dd></div>
                  <div><dt>Blouse piece</dt><dd>{activeProduct.blouseDetails || "Unstitched blouse piece included with matching fabric and border."}</dd></div>
                  <div><dt>Care</dt><dd>{activeProduct.careInstructions || "Dry clean only. Store wrapped in soft muslin away from direct sunlight."}</dd></div>
                  <div><dt>Availability</dt><dd><span className={`stock-label ${typeof activeProduct.stock === "number" && activeProduct.stock <= 0 ? "out" : ""}`}>{typeof activeProduct.stock === "number" ? (activeProduct.stock > 5 ? `${activeProduct.stock} available` : activeProduct.stock > 0 ? `Only ${activeProduct.stock} left in this batch` : "Currently unavailable") : "Available to order"}</span></dd></div>
                </dl>
                <p className="detail-label">Blouse piece option</p>
                <div className="size-options">{["Unstitched", "Ready to stitch"].map((option) => <button key={option} className={size === option ? "selected" : ""} onClick={() => setSize(option)} aria-pressed={size === option}>{option}</button>)}</div>
                <motion.button className="add-button" disabled={typeof activeProduct.stock === "number" && activeProduct.stock <= 0} onClick={() => void addToCart(activeProduct.id, size)} {...pressMotion}>{typeof activeProduct.stock === "number" && activeProduct.stock <= 0 ? "Currently unavailable" : `Add to bag · ${money(activeProduct.price)}`}</motion.button>
                <p className="urgency-note detail-urgency">Packed by hand · Dispatched in 2–3 working days</p>
                <motion.button className="whatsapp-button" onClick={() => openWhatsApp(`Namaste Sumitra Collection, I would like to know more about ${activeProduct.name} (${money(activeProduct.price)}).`)} {...pressMotion}><MessageCircle size={17} /> Buy / Inquire on WhatsApp</motion.button>
                <button className={`detail-wish ${wishes.includes(activeProduct.id) ? "is-wished" : ""}`} onClick={() => toggleWish(activeProduct.id)}><Heart size={17} fill={wishes.includes(activeProduct.id) ? "currentColor" : "none"} />{wishes.includes(activeProduct.id) ? "Saved to your favorites" : "Save to favorites"}</button>
                <div className="detail-perks"><p><Truck size={18} /> Complimentary delivery over ₹5,000</p><p><ShieldCheck size={17} /> Your sarees are reserved for 30 minutes at checkout</p><p><RotateCcw size={17} /> Easy returns within 7 days</p><p><Gift size={17} /> Gift wrap available at checkout</p></div>
              </div>
            </div>
            <div className="related-section"><div className="section-topline"><div><h2>Picked for you.</h2></div><button className="under-link" onClick={() => showCollection(activeProduct.category)}>Shop this weave <ArrowRight size={16} /></button></div><motion.div className="product-grid" variants={staggerContainer} initial="hidden" whileInView="show" viewport={viewportOnce}>{products.filter((item) => item.id !== activeProduct.id).slice(0, 4).map((item, index) => <ProductCard key={item.id} product={item} index={index} onOpen={() => openProduct(item)} wished={wishes.includes(item.id)} toggleWish={() => toggleWish(item.id)} onAdd={() => void addToCart(item.id)} />)}</motion.div></div>
          </section>}
          {screen === "Product" && !activeProduct && <section className="empty-state"><span><Search size={32} /></span><h2>{catalogError ? "We couldn't load this saree." : "This saree isn't here."}</h2><p>{catalogError ? "The product service is unavailable. Try again in a moment." : "That product link may be out of date. Explore the collection to find another favourite."}</p><motion.button className="button-dark" onClick={() => catalogError ? window.location.reload() : showCollection("All sarees")} {...pressMotion}>{catalogError ? "Try again" : "View collection"}</motion.button></section>}

          {screen === "About" && <section className="about-page">
            <div className="about-hero">
              <motion.img src={resolveProductImage("hero")} alt="A model wearing a handwoven saree from Sumitra Collection" {...imageSettle} />
              <motion.div variants={staggerContainer} initial="hidden" animate="show">
                <motion.h1 variants={fadeUp}>Keeping the<span className="about-title-accent">loom alive.</span></motion.h1>
                <motion.p variants={fadeUp}>Sumitra Collection began as a small family showroom with a simple belief: the most beautiful things are made slowly, by people who care. Today we bring that same traditional sari shop warmth online.</motion.p>
              </motion.div>
            </div>
            <motion.div className="about-body" initial="hidden" whileInView="show" viewport={viewportOnce} variants={staggerContainer}>
              <motion.h2 variants={fadeUp}>The hands behind every weave.</motion.h2>
              <motion.p variants={fadeUp}>We partner with independent weaving families across India, bringing their work into a considered collection of saris made for real life and the milestones within it. Every piece carries the rhythm of a handloom and the knowledge passed from one generation to the next.</motion.p>
              <motion.p variants={fadeUp}>From a bride's first Banarasi to a grandmother's favourite handloom cotton, we help you find a saree with meaning — and we stay with you through styling, delivery and care.</motion.p>
              <motion.button className="button-dark" onClick={() => showCollection("All sarees")} {...pressMotion}>Find your saree <ArrowRight size={17} /></motion.button>
            </motion.div>
            <motion.section className="about-contact section-shell" initial="hidden" whileInView="show" viewport={viewportOnce} variants={staggerContainer}>
              <motion.div className="about-contact-card" variants={fadeUp}>
                <h2>We would love to help you choose.</h2>
                <div className="about-contact-list">
                  {!isPlaceholder(brand.storeAddress) && <p><MapPin size={17} /><span>{brand.storeAddress}</span></p>}
                  {!isPlaceholder(brand.whatsappNumber) && <p><Phone size={17} /><span>{brand.whatsappNumber}</span></p>}
                  {!isPlaceholder(brand.supportEmail) && <p><Mail size={17} /><span>{brand.supportEmail}</span></p>}
                  {!isPlaceholder(brand.careHours) && <p><MessageCircle size={17} /><span>{brand.careHours}</span></p>}
                </div>
                <div className="about-contact-actions">{!isPlaceholder(brand.whatsappNumber) && <motion.button className="button-dark" onClick={() => openWhatsApp("Namaste Sumitra Collection, I would like styling assistance.")} {...pressMotion}><MessageCircle size={16} /> Chat on WhatsApp</motion.button>}{!isPlaceholder(brand.supportEmail) && <button className="under-link" onClick={openSupportEmail}>Email our care team <ArrowRight size={15} /></button>}</div>
              </motion.div>
            </motion.section>
          </section>}
        </motion.div>
      </AnimatePresence>
    </main>

    <footer className="site-footer">
      <div className="footer-main">
        <div className="footer-brand">
          <button className="wordmark footer-wordmark" onClick={() => navTo("Home")} aria-label={`${brand.name} home`}><span className="wordmark-name">SUMITRA <em>COLLECTION</em></span><span className="wordmark-tag">{brand.tagline.toUpperCase()}</span></button>
          <span className="footer-location">CRAFTED WITH CARE IN INDIA</span>
          <div className="footer-contact">{!isPlaceholder(brand.storeAddress) && <span><MapPin size={14} /> {brand.storeAddress}</span>}{!isPlaceholder(brand.supportEmail) && <span><Mail size={14} /> {brand.supportEmail}</span>}{!isPlaceholder(brand.whatsappNumber) && <span><Phone size={14} /> {brand.whatsappNumber}</span>}</div>
        </div>
        <div className="footer-column"><h3>Explore</h3><button onClick={() => showCollection("New Arrivals")}>New Arrivals</button><button onClick={() => showCollection("Silk Sarees")}>Silk Sarees</button><button onClick={() => showCollection("Bridal & Shaadi")}>Bridal & Shaadi</button><button onClick={() => showCollection("Festive")}>Festive</button><button onClick={() => showCollection("Handloom Cotton")}>Handloom Cotton</button></div>
        <div className="footer-column"><h3>We can help</h3><button onClick={() => navTo("contact")}>Contact us</button><button onClick={() => navTo("shipping")}>Shipping & delivery</button><button onClick={() => navTo("refunds")}>Returns & refunds</button><button onClick={() => navTo("About")}>Our story</button></div>
        <div className="footer-news"><h3>A note from our showroom</h3><Newsletter onSubscribe={subscribe} /><button className="footer-whatsapp" onClick={() => openWhatsApp("Namaste Sumitra Collection, please add me to your WhatsApp updates.")}><MessageCircle size={16} /> WhatsApp updates</button></div>
      </div>
      <div className="footer-bottom"><span>{brand.copyright}</span><span className="footer-legal"><button onClick={() => navTo("privacy")}>Privacy</button><button onClick={() => navTo("terms")}>Terms</button><button onClick={openInstagram}>Instagram</button></span></div>
    </footer>

    {screen !== "Product" && screen !== "Login" && <nav className="mobile-nav" aria-label="Shop navigation">
      <button className={activeMobileTab === "home" ? "current" : ""} aria-current={activeMobileTab === "home" ? "page" : undefined} onClick={() => navTo("Home")}>
        {activeMobileTab === "home" && <motion.span className="mobile-nav-highlight" layoutId="mobile-nav-highlight" transition={navIndicatorTransition} />}
        <Home size={19} /><span>Home</span>
      </button>
      <button className={activeMobileTab === "shop" ? "current" : ""} aria-current={activeMobileTab === "shop" ? "page" : undefined} onClick={() => showCollection("All sarees")}>
        {activeMobileTab === "shop" && <motion.span className="mobile-nav-highlight" layoutId="mobile-nav-highlight" transition={navIndicatorTransition} />}
        <Search size={19} /><span>Shop</span>
      </button>
      <button className={activeMobileTab === "saved" ? "current" : ""} aria-current={activeMobileTab === "saved" ? "page" : undefined} onClick={() => navTo("Favorites")}>
        {activeMobileTab === "saved" && <motion.span className="mobile-nav-highlight" layoutId="mobile-nav-highlight" transition={navIndicatorTransition} />}
        <Heart size={19} /><span>Saved</span>
      </button>
      <button className={activeMobileTab === "bag" ? "current" : ""} aria-current={activeMobileTab === "bag" ? "page" : undefined} onClick={() => setCartOpen(true)}>
        {activeMobileTab === "bag" && <motion.span className="mobile-nav-highlight" layoutId="mobile-nav-highlight" transition={navIndicatorTransition} />}
        <ShoppingBag size={19} /><span>Bag{cartCount > 0 && ` · ${cartCount}`}</span>
      </button>
    </nav>}
    {screen === "Product" && activeProduct && <div className="mobile-product-actions"><button className="mobile-add" onClick={() => void addToCart(activeProduct.id, size)}>Add to bag</button><button className="mobile-buy" onClick={() => { void addToCart(activeProduct.id, size).then((added) => { if (added) setCartOpen(true); }); }}>Buy now</button></div>}

    <AnimatePresence>
      {filterDrawerOpen && <motion.div className="filter-drawer-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.24, ease: "easeOut" }} onMouseDown={(event) => { if (event.target === event.currentTarget) setFilterDrawerOpen(false); }}>
        <motion.aside className="filter-drawer" aria-label="Filter sarees" initial={{ x: "-100%" }} animate={{ x: 0 }} exit={{ x: "-100%" }} transition={{ duration: 0.24, ease: [0.22, 0.61, 0.36, 1] }}>
          <div className="drawer-header"><div><h2>Filters</h2></div><button className="drawer-close" onClick={() => setFilterDrawerOpen(false)} aria-label="Close filters"><X size={19} /></button></div>
          <FilterControls categories={catalogCategories} category={filter} onCategoryChange={(value) => { selectCategory(value); setFilterDrawerOpen(false); }} fabric={fabric} setFabric={setFabric} fabricOptions={fabricOptions} occasion={occasion} setOccasion={setOccasion} occasionOptions={occasionOptions} color={color} setColor={setColor} colorOptions={colorOptions} priceRange={priceRange} setPriceRange={setPriceRange} onClear={() => { clearFilters(); setFilterDrawerOpen(false); }} />
          <motion.button className="add-button" onClick={() => setFilterDrawerOpen(false)} {...pressMotion}>Show {filteredProducts.length} {filteredProducts.length === 1 ? "piece" : "pieces"}</motion.button>
        </motion.aside>
      </motion.div>}
    </AnimatePresence>

    <AnimatePresence>
      {cartOpen && <motion.div className="drawer-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.24, ease: "easeOut" }} onMouseDown={(event) => { if (event.target === event.currentTarget) setCartOpen(false); }}>
        <motion.aside className="cart-drawer" aria-label="Shopping bag" initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }} transition={{ duration: 0.24, ease: [0.22, 0.61, 0.36, 1] }}>
          <div className="drawer-header"><div><h2>Your bag <small>({cartCount})</small></h2></div><button className="drawer-close" onClick={() => setCartOpen(false)} aria-label="Close bag"><X size={19} /></button></div>
          {cartProducts.length ? <>
            <div className="cart-lines">{cartProducts.map((line) => <article className="cart-line" key={line.id}><img src={productImage(line.product)} alt={line.product.name} /><div className="cart-line-copy"><h3>{line.product.name}</h3><p>{line.id.split(":")[1]}</p><strong>{money(line.product.price)}</strong><div className="quantity-control"><button onClick={() => void changeQuantity(line.id, -1)} aria-label="Remove one"><Minus size={14} /></button><span>{line.quantity}</span><button onClick={() => void changeQuantity(line.id, 1)} aria-label="Add one"><Plus size={14} /></button></div></div></article>)}</div>
            <div className="cart-summary">
              <div className="promo-block">
                {promoCode ? <div className="promo-applied"><span><Check size={14} /> {promoCode} applied · {brand.promoPercent}% off</span><button type="button" onClick={() => { setPromoCode(""); setPromoError(""); }}>Remove</button></div> : <form className="promo-form" onSubmit={applyPromo}><label className="sr-only" htmlFor="promo-code">Promo code</label><input id="promo-code" value={promoInput} onChange={(event) => { setPromoInput(event.target.value); setPromoError(""); }} placeholder="Promo code" /><motion.button type="submit" {...pressMotion}>Apply</motion.button></form>}
                {promoError && <p className="promo-error" role="status">{promoError}</p>}
              </div>
              <p><span>Subtotal</span><strong>{money(subtotal)}</strong></p>
              {discount > 0 && <p className="discount-row"><span>Promo ({promoCode})</span><strong>−{money(discount)}</strong></p>}
              <p><span>Delivery</span><strong>{delivery ? money(delivery) : "Complimentary"}</strong></p>
              <div className="cart-total"><span>Total</span><strong>{money(cartTotal)}</strong></div>
              <small>Complimentary delivery over ₹5,000.</small>
              <motion.button className="add-button" onClick={() => { setCartOpen(false); navTo("Checkout"); }} {...pressMotion}>Continue to checkout <ArrowRight size={17} /></motion.button>
            </div>
          </> : <div className="cart-empty"><span><Sparkles size={30} /></span><h3>Your bag is waiting for something beautiful.</h3><motion.button className="button-dark" onClick={() => { setCartOpen(false); showCollection("All sarees"); }} {...pressMotion}>Explore sarees <ArrowRight size={17} /></motion.button></div>}
        </motion.aside>
      </motion.div>}
    </AnimatePresence>

    <AnimatePresence>
      {notice && <motion.div className="toast" role="status" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }} transition={{ type: "spring", stiffness: 400, damping: 28 }}>{notice}<button onClick={() => setNotice("")} aria-label="Dismiss"><X size={16} /></button></motion.div>}
    </AnimatePresence>
  </div>;
}
