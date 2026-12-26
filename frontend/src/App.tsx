import { useEffect, useId, useMemo, useState } from "react";

type Product = { id: string; name: string; image: string; price: number; category: string; note: string; rating: string };
type CartLine = { id: string; quantity: number };
const money = (amount: number) => `₹${amount.toLocaleString("en-IN")}`;
const picture = (name: string) => `/vastraa/${name}.webp`;
const collectionCategories = ["All sarees", "Kanjivaram", "Banarasi", "Organza", "Chiffon", "Bridal"];
function categoryPath(category: string) { return `/collections/${category === "All sarees" ? "all" : category.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`; }
function routeFromLocation() {
  let path = "/";
  try { path = decodeURIComponent(window.location.pathname); } catch { return { screen: "Home", productId: "temple-maroon", filter: "All sarees" }; }
  if (path === "/favorites") return { screen: "Favorites", productId: "temple-maroon", filter: "All sarees" };
  if (path === "/about") return { screen: "About", productId: "temple-maroon", filter: "All sarees" };
  const productMatch = path.match(/^\/products\/([a-z0-9-]+)$/);
  if (productMatch) return { screen: "Product", productId: productMatch[1], filter: "All sarees" };
  const collectionMatch = path.match(/^\/collections\/([a-z0-9-]+)$/);
  if (collectionMatch) {
    const category = collectionCategories.find((item) => (item === "All sarees" ? "all" : item.toLowerCase().replace(/[^a-z0-9]+/g, "-")) === collectionMatch[1]) ?? "All sarees";
    return { screen: "Collection", productId: "temple-maroon", filter: category };
  }
  return { screen: "Home", productId: "temple-maroon", filter: "All sarees" };
}
function cartSessionId() {
  let sessionId = localStorage.getItem("vastraa-cart-id");
  if (!sessionId) { sessionId = crypto.randomUUID(); localStorage.setItem("vastraa-cart-id", sessionId); }
  return sessionId;
}
async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`/api${path}`, { ...init, headers: { "Content-Type": "application/json", "X-Cart-Id": cartSessionId(), ...init.headers } });
  const result = await response.json() as T & { error?: string };
  if (!response.ok) throw new Error(result.error || "The store could not complete that request.");
  return result;
}

function Icon({ name, size = 20 }: { name: string; size?: number }) {
  const paths: Record<string, React.ReactNode> = {
    menu: <path d="M4 7h16M4 12h16M4 17h16"/>, close: <path d="m6 6 12 12M18 6 6 18"/>,
    search: <><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 4.5 4.5"/></>,
    bag: <><path d="M5 8h14l1 13H4L5 8Zm4 1V6a3 3 0 0 1 6 0v3"/></>,
    heart: <path d="M20.8 8.4c0 4.1-8.8 10-8.8 10s-8.8-5.9-8.8-10A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8.8 1.4Z"/>,
    arrow: <path d="M4 12h15m-6-6 6 6-6 6"/>, back: <path d="m15 18-6-6 6-6M9 12h11"/>,
    filter: <><path d="M4 6h16M7 12h10m-7 6h4"/><circle cx="8" cy="6" r="1.5" fill="currentColor"/><circle cx="15" cy="12" r="1.5" fill="currentColor"/></>,
    user: <><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></>,
    truck: <><path d="M3 6h11v12H3zM14 10h4l3 3v5h-7z"/><circle cx="7" cy="19" r="1.5"/><circle cx="18" cy="19" r="1.5"/></>,
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

function ProductCard({ product, onOpen, wished, toggleWish, index = 0 }: { product: Product; onOpen: () => void; wished: boolean; toggleWish: () => void; index?: number }) {
  return <article className={`product-card product-card-${index % 4}`}>
    <div className="product-image-wrap"><button className="product-image" onClick={onOpen} aria-label={`View ${product.name}`}><img src={picture(product.image)} alt={`${product.name} sari`} loading="lazy"/></button><button className={`wish-button ${wished ? "is-wished" : ""}`} onClick={toggleWish} aria-label={wished ? `Remove ${product.name} from favorites` : `Save ${product.name} to favorites`} aria-pressed={wished}><Icon name="heart" size={18}/></button></div>
    <button className="product-name" onClick={onOpen}>{product.name}</button><p className="product-note">{product.note}</p><div className="product-meta"><span className="product-rating">{product.rating ? `★ ${product.rating}` : "New"}</span><strong>{money(product.price)}</strong></div>
  </article>;
}

function StorefrontSkeleton() {
  return <div className="loading-screen" role="status" aria-label="Loading Vastraa storefront">
    <span className="sr-only">Loading the collection…</span>
    <div className="loading-announcement"><span className="skeleton-block"/><span className="skeleton-block"/></div>
    <header className="loading-header"><span className="skeleton-block loading-menu"/><span className="skeleton-block loading-wordmark"/><div><span className="skeleton-block loading-icon"/><span className="skeleton-block loading-icon"/><span className="skeleton-block loading-icon"/></div></header>
    <main>
      <section className="loading-hero"><div className="loading-hero-copy"><span className="skeleton-block loading-kicker"/><span className="skeleton-block loading-title"/><span className="skeleton-block loading-title loading-title-short"/><span className="skeleton-block loading-description"/><span className="skeleton-block loading-description loading-description-short"/><span className="skeleton-block loading-button"/></div><span className="skeleton-block loading-photo"/></section>
      <section className="loading-products" aria-hidden="true"><span className="skeleton-block loading-kicker"/><span className="skeleton-block loading-heading"/><div className="loading-product-grid">{[0, 1, 2, 3].map((item) => <article className="loading-product" key={item}><span className="skeleton-block loading-product-photo"/><span className="skeleton-block loading-product-name"/><span className="skeleton-block loading-product-note"/><span className="skeleton-block loading-product-price"/></article>)}</div></section>
    </main>
  </div>;
}

export default function App() {
  const [products, setProducts] = useState<Product[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [catalogError, setCatalogError] = useState("");
  const [screen, setScreen] = useState(() => routeFromLocation().screen);
  const [productId, setProductId] = useState(() => routeFromLocation().productId);
  const [detailImage, setDetailImage] = useState("maroon");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [wishes, setWishes] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem("vastraa-wishes") ?? "[]") as string[]; } catch { return []; } });
  const [cartOpen, setCartOpen] = useState(false);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState(() => routeFromLocation().filter);
  const [sort, setSort] = useState("Featured");
  const [notice, setNotice] = useState("");
  const [size, setSize] = useState("Unstitched");
  const activeProduct = products.find((product) => product.id === productId);
  const cartCount = cart.reduce((sum, line) => sum + line.quantity, 0);
  const cartProducts = cart.map((line) => ({ ...line, product: products.find((item) => item.id === line.id.split(":")[0])! })).filter((line) => line.product);
  const subtotal = cartProducts.reduce((sum, line) => sum + line.product.price * line.quantity, 0);
  const filteredProducts = useMemo(() => {
    let results = products.filter((item) => (filter === "All sarees" || item.category === filter) && `${item.name} ${item.category} ${item.note}`.toLowerCase().includes(query.toLowerCase().trim()));
    if (screen === "Favorites") results = results.filter((item) => wishes.includes(item.id));
    if (sort === "Price: low to high") results = [...results].sort((a, b) => a.price - b.price);
    if (sort === "Price: high to low") results = [...results].sort((a, b) => b.price - a.price);
    return results;
  }, [products, filter, query, screen, sort, wishes]);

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
      if (!cancelled) setNotice(error instanceof Error ? `Cart connection issue: ${error.message}` : "The bag could not be loaded.");
    });
    return () => { cancelled = true; };
  }, []);
  useEffect(() => {
    const onPopState = () => {
      const route = routeFromLocation();
      setScreen(route.screen);
      setProductId(route.productId);
      setFilter(route.filter);
      setQuery("");
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);
  useEffect(() => {
    if (screen === "Product") {
      const selected = products.find((item) => item.id === productId);
      if (selected) setDetailImage(selected.image);
    }
  }, [products, productId, screen]);
  useEffect(() => { localStorage.setItem("vastraa-wishes", JSON.stringify(wishes)); }, [wishes]);
  useEffect(() => { window.scrollTo({ top: 0, behavior: "smooth" }); setMobileMenu(false); }, [screen]);
  useEffect(() => { if (!notice) return; const timeout = window.setTimeout(() => setNotice(""), 2600); return () => window.clearTimeout(timeout); }, [notice]);

  const openProduct = (item: Product) => { window.history.pushState({}, "", `/products/${encodeURIComponent(item.id)}`); setProductId(item.id); setDetailImage(item.image); setScreen("Product"); setSize("Unstitched"); };
  const showCollection = (category = "All sarees") => { window.history.pushState({}, "", categoryPath(category)); setFilter(category); setQuery(""); setScreen("Collection"); };
  const toggleWish = (id: string) => setWishes((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  const addToCart = async (id: string, chosenSize = "Unstitched") => {
    try {
      const result = await apiRequest<{ cart: { lines: CartLine[] } }>("/cart/items", { method: "POST", body: JSON.stringify({ productId: id, size: chosenSize }) });
      setCart(result.cart.lines.map((line) => ({ id: line.id, quantity: line.quantity })));
      setNotice("Added to your bag");
      return true;
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not add this sari to your bag."); return false; }
  };
  const changeQuantity = async (lineId: string, delta: number) => {
    const quantity = Math.max(0, (cart.find((line) => line.id === lineId)?.quantity ?? 0) + delta);
    try {
      const result = await apiRequest<{ cart: { lines: CartLine[] } }>("/cart/items", { method: "PATCH", body: JSON.stringify({ id: lineId, quantity }) });
      setCart(result.cart.lines.map((line) => ({ id: line.id, quantity: line.quantity })));
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not update your bag."); }
  };
  const navTo = (destination: string) => {
    const route = destination === "Home" ? "/" : destination === "Favorites" ? "/favorites" : destination === "About" ? "/about" : categoryPath("All sarees");
    window.history.pushState({}, "", route);
    setScreen(destination);
    setQuery("");
    if (destination === "Collection") setFilter("All sarees");
  };
  const selectCategory = (category: string) => { window.history.pushState({}, "", categoryPath(category)); setScreen("Collection"); setFilter(category); };
  const subscribe = async (email: string) => {
    await apiRequest<{ subscribed: boolean }>("/newsletter", { method: "POST", body: JSON.stringify({ email }) });
    setNotice("You're on the list. Look out for a note from us.");
  };
  const navLinks = [["New arrivals", "New arrivals"], ["Kanjivaram", "Kanjivaram"], ["Banarasi", "Banarasi"], ["Bridal edit", "Bridal"]];

  if (isLoading) return <StorefrontSkeleton/>;

  return <div className="storefront">
    <div className="announcement"><span>Complimentary delivery on orders over ₹5,000</span><span className="announcement-right">Thoughtfully woven. Made to be kept.</span></div>
    <header className="site-header">
      <button className="mobile-menu-button" onClick={() => setMobileMenu(!mobileMenu)} aria-label={mobileMenu ? "Close menu" : "Open menu"}><Icon name={mobileMenu ? "close" : "menu"}/></button>
      <button className="wordmark" onClick={() => navTo("Home")} aria-label="Vastraa home">vastraa<span>.</span></button>
      <nav className={`desktop-nav ${mobileMenu ? "mobile-open" : ""}`} aria-label="Main navigation"><button onClick={() => navTo("Home")}>Home</button>{navLinks.map(([label, category]) => <button key={label} onClick={() => showCollection(category === "New arrivals" ? "All sarees" : category)}>{label}</button>)}<button onClick={() => navTo("About")}>Our story</button></nav>
      <div className="header-tools"><button aria-label="Search" onClick={() => setSearchOpen(!searchOpen)}><Icon name="search"/></button><button aria-label={`Favorites, ${wishes.length} saved`} onClick={() => navTo("Favorites")}><Icon name="heart"/>{wishes.length > 0 && <i>{wishes.length}</i>}</button><button aria-label={`Shopping bag, ${cartCount} items`} onClick={() => setCartOpen(true)}><Icon name="bag"/>{cartCount > 0 && <i>{cartCount}</i>}</button></div>
    </header>
    {searchOpen && <form className="search-panel" onSubmit={(event) => { event.preventDefault(); window.history.pushState({}, "", categoryPath("All sarees")); setFilter("All sarees"); setScreen("Collection"); setSearchOpen(false); }}><Icon name="search"/><input autoFocus placeholder="Search by weave, colour or occasion" value={query} onChange={(event) => setQuery(event.target.value)}/><button type="submit">Search</button><button type="button" className="search-close" onClick={() => { setSearchOpen(false); setQuery(""); }} aria-label="Close search"><Icon name="close" size={18}/></button></form>}

    <main>
      {screen === "Home" && <>
        <section className="home-hero"><img className="home-hero-image" src={picture("hero")} alt="Model in a richly woven festive sari"/><div className="hero-overlay"/><div className="hero-content"><span className="kicker">THE FESTIVE EDIT · READY FOR THE SEASON</span><h1>Woven with<br/><em>meaning.</em></h1><p>Handloom saris for the moments<br className="desktop-break"/> that become family stories.</p><button className="button-dark" onClick={() => showCollection("All sarees")}>Explore the collection <Icon name="arrow" size={17}/></button></div><span className="hero-caption">01 / THE FESTIVE EDIT</span></section>
        <section className="craft-note"><span className="craft-star">✳</span><p>Every thread has a story.<br/><em>Wear yours well.</em></p><span className="craft-line"/><span className="craft-caption">HANDWOVEN IN INDIA</span></section>
        <section className="section-shell category-section"><div className="section-intro"><span className="kicker">FIND YOUR WEAVE</span><h2>Tradition, in every texture.</h2></div><div className="category-editorial">{[{ name: "Kanjivaram", image: "maroon", label: "01 — THE HEIRLOOM" }, { name: "Banarasi", image: "ivory", label: "02 — THE CLASSIC" }, { name: "Organza", image: "emerald", label: "03 — THE LIGHTWEIGHT" }, { name: "Chiffon", image: "rose", label: "04 — THE EVERYDAY" }].map((category) => <button className="category-editorial-card" key={category.name} onClick={() => showCollection(category.name)}><span className="category-photo"><img src={picture(category.image)} alt={`${category.name} sari`} loading="lazy"/></span><span className="category-label">{category.label}</span><span className="category-name">{category.name}<Icon name="arrow" size={17}/></span></button>)}</div></section>
        <section className="section-shell arrivals-section"><div className="section-topline"><div><span className="kicker">JUST ARRIVED</span><h2>Pieces to pass down.</h2></div><button className="under-link" onClick={() => showCollection("All sarees")}>View all saris <Icon name="arrow" size={16}/></button></div><div className="product-grid home-grid">{products.slice(0, 4).map((item, index) => <ProductCard key={item.id} product={item} index={index} onOpen={() => openProduct(item)} wished={wishes.includes(item.id)} toggleWish={() => toggleWish(item.id)}/>)}</div></section>
        <section className="story-banner"><img src={picture("bridal")} alt="Detail of an ivory bridal handloom sari" loading="lazy"/><div className="story-copy"><span className="kicker">A SARI WITH A PAST. A LIFE AHEAD.</span><h2>Made slowly.<br/>Kept forever.</h2><p>We work with generations of weaving families to bring you pieces with a little more soul in every thread.</p><button className="button-light" onClick={() => navTo("About")}>Meet our makers <Icon name="arrow" size={16}/></button></div></section>
        <section className="service-strip"><div><Icon name="truck"/><p><strong>Careful delivery</strong><span>Complimentary over ₹5,000</span></p></div><div><span className="service-icon">✳</span><p><strong>Made by hand</strong><span>From India's weaving towns</span></p></div><div><span className="service-icon">↺</span><p><strong>Easy returns</strong><span>7 days to decide</span></p></div></section>
        <section className="newsletter"><span className="kicker">LETTERS FROM THE LOOM</span><h2>A little beauty in your inbox.</h2><p>New collections, stories from our weavers, and notes on caring for your sari.</p><Newsletter onSubscribe={subscribe}/></section>
      </>}

      {(screen === "Collection" || screen === "Favorites") && <section className="catalog-page"><div className="catalog-hero"><img src={picture(filter === "All sarees" ? "ivory" : (products.find((item) => item.category === filter)?.image ?? "hero"))} alt="Sari from the collection"/><div><span className="kicker">VAStraa · THE COLLECTION</span><h1>{screen === "Favorites" ? "Your saved pieces" : filter === "All sarees" ? "A collection of keepsakes." : `${filter}, woven to last.`}</h1><p>Thoughtfully made saris, chosen to stay with you for years.</p></div></div><div className="catalog-controls"><div className="filter-list">{collectionCategories.map((category) => <button key={category} className={filter === category ? "active" : ""} onClick={() => selectCategory(category)}>{category}</button>)}</div><label className="sort-select">Sort by <select value={sort} onChange={(event) => setSort(event.target.value)}><option>Featured</option><option>Price: low to high</option><option>Price: high to low</option></select></label></div>{catalogError ? <div className="empty-state"><span>!</span><h2>We couldn’t load the collection.</h2><p>The catalog service is unavailable. Check your connection and refresh to try again.</p><button className="button-dark" onClick={() => window.location.reload()}>Try again</button></div> : <><p className="result-count">{filteredProducts.length} {filteredProducts.length === 1 ? "piece" : "pieces"}</p>{filteredProducts.length ? <div className="product-grid catalog-grid">{filteredProducts.map((item, index) => <ProductCard key={item.id} product={item} index={index} onOpen={() => openProduct(item)} wished={wishes.includes(item.id)} toggleWish={() => toggleWish(item.id)}/>)}</div> : <div className="empty-state"><span>♡</span><h2>{screen === "Favorites" ? "Your list is waiting." : "No pieces found."}</h2><p>{screen === "Favorites" ? "Save a sari you love and it will find a place here." : "Try another search or choose a different weave."}</p><button className="button-dark" onClick={() => screen === "Favorites" ? showCollection("All sarees") : (selectCategory("All sarees"), setQuery(""))}>{screen === "Favorites" ? "Explore the collection" : "Clear filters"}</button></div>}</>}</section>}

      {screen === "Product" && activeProduct && <section className="product-detail"><div className="breadcrumb"><button onClick={() => navTo("Home")}>Home</button><span>/</span><button onClick={() => showCollection(activeProduct.category)}>{activeProduct.category}</button><span>/</span><span>{activeProduct.name}</span></div><div className="detail-layout"><div className="detail-gallery"><div className="detail-main-image"><img src={picture(detailImage)} alt={`${activeProduct.name}, full view`} /></div><div className="detail-thumbnails variant-swatches">{products.slice(0, 4).map((item) => <button key={item.id} className={activeProduct.id === item.id ? "selected" : ""} onClick={() => { window.history.pushState({}, "", `/products/${encodeURIComponent(item.id)}`); setProductId(item.id); setDetailImage(item.image); }} aria-label={`Choose ${item.name}`}><img src={picture(item.image)} alt={item.name}/></button>)}</div></div><div className="detail-copy"><span className="kicker">HANDWOVEN · {activeProduct.category.toUpperCase()}</span><h1>{activeProduct.name}</h1>{activeProduct.rating && <p className="detail-rating">★ {activeProduct.rating}</p>}<p className="detail-price">{money(activeProduct.price)}</p><p className="detail-tax">Inclusive of all taxes</p><div className="detail-rule"/><p className="detail-description">A considered heirloom in pure handloom silk, finished with a richly woven border. Each piece is made by hand, so small variations are part of its character.</p><p className="detail-label">Blouse piece</p><div className="size-options">{["Unstitched", "Ready to stitch"].map((option) => <button key={option} className={size === option ? "selected" : ""} onClick={() => setSize(option)}>{option}</button>)}</div><button className="add-button" onClick={() => addToCart(activeProduct.id, size)}>Add to bag · {money(activeProduct.price)}</button><button className={`detail-wish ${wishes.includes(activeProduct.id) ? "is-wished" : ""}`} onClick={() => toggleWish(activeProduct.id)}><Icon name="heart" size={17}/>{wishes.includes(activeProduct.id) ? "Saved to your favorites" : "Save to favorites"}</button><div className="detail-perks"><p><Icon name="truck" size={18}/>Complimentary delivery over ₹5,000</p><p>↺ &nbsp;Easy returns within 7 days</p><p>✳ &nbsp;Gift wrap available at checkout</p></div></div></div><div className="related-section"><div className="section-topline"><div><span className="kicker">MORE TO LOVE</span><h2>Picked for you.</h2></div><button className="under-link" onClick={() => showCollection(activeProduct.category)}>Shop this weave <Icon name="arrow" size={16}/></button></div><div className="product-grid">{products.filter((item) => item.id !== activeProduct.id).slice(0, 4).map((item, index) => <ProductCard key={item.id} product={item} index={index} onOpen={() => openProduct(item)} wished={wishes.includes(item.id)} toggleWish={() => toggleWish(item.id)}/>)}</div></div></section>}
      {screen === "Product" && !activeProduct && <section className="empty-state"><span>⌕</span><h2>{catalogError ? "We couldn’t load this sari." : "This sari isn’t here."}</h2><p>{catalogError ? "The product service is unavailable. Try again in a moment." : "That product link may be out of date. Explore the collection to find another favourite."}</p><button className="button-dark" onClick={() => catalogError ? window.location.reload() : showCollection("All sarees")}>{catalogError ? "Try again" : "View collection"}</button></section>}

      {screen === "About" && <section className="about-page"><div className="about-hero"><img src={picture("hero")} alt="A model wearing a handwoven sari"/><div><span className="kicker">OUR STORY</span><h1>Keeping the<br/><em>loom alive.</em></h1><p>Vastraa began with a simple belief: the most beautiful things are made slowly, by people who care.</p></div></div><div className="about-body"><span className="kicker">FROM OUR HANDS TO YOURS</span><h2>More than a beautiful drape.</h2><p>We partner with independent weaving families across India, bringing their work into a considered collection of saris made for real life and the milestones within it. Every piece carries the rhythm of a handloom and the knowledge passed from one generation to the next.</p><button className="button-dark" onClick={() => showCollection("All sarees")}>Find your sari <Icon name="arrow" size={17}/></button></div></section>}
    </main>

    <footer className="site-footer"><div className="footer-main"><div className="footer-brand"><button className="wordmark" onClick={() => navTo("Home")}>vastraa<span>.</span></button><p>Handwoven stories,<br/>made to be kept.</p><span className="footer-location">CRAFTED WITH CARE IN INDIA</span></div><div className="footer-column"><h3>Explore</h3><button onClick={() => showCollection("All sarees")}>All saris</button><button onClick={() => showCollection("Kanjivaram")}>Kanjivaram</button><button onClick={() => showCollection("Banarasi")}>Banarasi</button><button onClick={() => showCollection("Bridal")}>Bridal edit</button></div><div className="footer-column"><h3>We can help</h3><button onClick={() => setNotice("Our team is here at care@vastraa.example")}>Contact us</button><button onClick={() => setNotice("Complimentary delivery applies to orders over ₹5,000.")}>Shipping & delivery</button><button onClick={() => setNotice("Returns are accepted within 7 days of delivery.")}>Returns</button><button onClick={() => navTo("About")}>Our story</button></div><div className="footer-news"><h3>A note from the loom</h3><p>Occasional letters, new arrivals, and stories from our weaving communities.</p><Newsletter onSubscribe={subscribe}/></div></div><div className="footer-bottom"><span>© 2026 Vastraa. Made with care.</span><span>Privacy &nbsp;&nbsp; Terms &nbsp;&nbsp; Instagram</span></div></footer>

    {screen !== "Product" && <nav className="mobile-nav" aria-label="Shop navigation"><button className={screen === "Home" ? "current" : ""} onClick={() => navTo("Home")}><span>⌂</span>Home</button><button className={screen === "Collection" ? "current" : ""} onClick={() => showCollection("All sarees")}><span>⌕</span>Shop</button><button className={screen === "Favorites" ? "current" : ""} onClick={() => navTo("Favorites")}><Icon name="heart" size={19}/>Saved</button><button onClick={() => setCartOpen(true)}><Icon name="bag" size={19}/>Bag{cartCount > 0 && ` · ${cartCount}`}</button></nav>}
    {screen === "Product" && activeProduct && <div className="mobile-product-actions"><button className="mobile-add" onClick={() => addToCart(activeProduct.id, size)}>Add to cart</button><button className="mobile-buy" onClick={() => { void addToCart(activeProduct.id, size).then((added) => { if (added) setCartOpen(true); }); }}>Buy now</button></div>}
    {cartOpen && <div className="drawer-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setCartOpen(false); }}><aside className="cart-drawer" aria-label="Shopping bag"><div className="drawer-header"><div><span className="kicker">YOUR SELECTION</span><h2>Your bag <small>({cartCount})</small></h2></div><button className="drawer-close" onClick={() => setCartOpen(false)} aria-label="Close bag"><Icon name="close"/></button></div>{cartProducts.length ? <><div className="cart-lines">{cartProducts.map((line) => <article className="cart-line" key={line.id}><img src={picture(line.product.image)} alt={line.product.name}/><div className="cart-line-copy"><h3>{line.product.name}</h3><p>{line.id.split(":")[1]}</p><strong>{money(line.product.price)}</strong><div className="quantity-control"><button onClick={() => changeQuantity(line.id, -1)} aria-label="Remove one">−</button><span>{line.quantity}</span><button onClick={() => changeQuantity(line.id, 1)} aria-label="Add one">+</button></div></div></article>)}</div><div className="cart-summary"><p><span>Subtotal</span><strong>{money(subtotal)}</strong></p><small>Delivery calculated at checkout. Complimentary over ₹5,000.</small><button className="add-button" onClick={() => setNotice("Checkout is ready to connect to your payment provider.")}>Continue to checkout <Icon name="arrow" size={17}/></button></div></> : <div className="cart-empty"><span>✳</span><h3>Your bag is taking a rest.</h3><p>Find a piece you love and it will be waiting here.</p><button className="button-dark" onClick={() => { setCartOpen(false); showCollection("All sarees"); }}>Explore saris <Icon name="arrow" size={16}/></button></div>}</aside></div>}
    {notice && <div className="toast" role="status">{notice}<button onClick={() => setNotice("")} aria-label="Dismiss">×</button></div>}
  </div>;
}

function Newsletter({ onSubscribe }: { onSubscribe: (email: string) => Promise<void> }) {
  const inputId = useId();
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  return <form className="newsletter-form" onSubmit={async (event) => { event.preventDefault(); if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setError("Enter a valid email address."); return; } setError(""); setSubmitting(true); try { await onSubscribe(email); setEmail(""); } catch (error) { setError(error instanceof Error ? error.message : "We could not save your email. Please try again."); } finally { setSubmitting(false); } }}><label className="sr-only" htmlFor={inputId}>Email address</label><input id={inputId} type="email" placeholder="Your email address" value={email} onChange={(event) => { setEmail(event.target.value); setError(""); }}/><button aria-label="Subscribe" disabled={submitting}><Icon name="arrow" size={18}/></button>{error && <span className="form-error" role="status">{error}</span>}</form>;
}
