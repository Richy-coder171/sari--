import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Heart, Home, Search, ShoppingBag, X } from "lucide-react";
import AboutPage from "./storefront/AboutPage";
import BagDrawer from "./storefront/ShoppingBag";
import Header from "./storefront/Header";
import Footer from "./storefront/Footer";
import HomePage from "./storefront/HomePage";
import CatalogPage from "./storefront/CatalogPage";
import ProductPage from "./storefront/ProductPage";
import { categoryPath } from "./storefront/catalog";
import { pagePaths, routeFromLocation, type Page } from "./storefront/routes";
import { apiRequest, clearCsrfToken, getCartSessionId } from "./lib/api";
import { brand, whatsappHref } from "./config/brand";
import { pageTransition, pressMotion } from "./lib/motion";
import type { Product, User as StoreUser } from "./types";
import LoginPage from "./pages/auth/LoginPage";
import AccountPage from "./pages/account/AccountPage";
import CreateAccountPage from "./pages/account/CreateAccountPage";
import ResetPasswordPage from "./pages/account/ResetPasswordPage";
import AdminPage from "./pages/admin/AdminPage";
import CheckoutPage from "./pages/checkout/CheckoutPage";
import PolicyPage, { policyCopy } from "./pages/policies/PolicyPage";

type CartLine = { id: string; quantity: number };
export default function App() {
  const [products, setProducts] = useState<Product[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [catalogError, setCatalogError] = useState("");
  const [location, setLocation] = useState(() => new URL(window.location.href));
  const { screen, productId, filter } = routeFromLocation(location);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [wishes, setWishes] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem("sumitra-wishes") ?? "[]") as string[];
    } catch {
      return [];
    }
  });
  const [cartOpen, setCartOpen] = useState(false);
  const [promoCode, setPromoCode] = useState("");
  const [notice, setNotice] = useState("");
  const [sessionReady, setSessionReady] = useState(false);
  const [user, setUser] = useState<StoreUser | null>(null);
  const prefersReducedMotion = useReducedMotion();

  const activeProduct = products.find((product) => product.id === productId);
  const cartCount = cart.reduce((sum, line) => sum + line.quantity, 0);
  const cartProducts = cart
    .map((line) => ({
      ...line,
      product: products.find((item) => item.id === line.id.split(":")[0])!,
    }))
    .filter((line) => line.product);
  useEffect(() => {
    let cancelled = false;
    apiRequest<{ products: Product[] }>("/products")
      .then((catalog) => {
        if (cancelled) return;
        setProducts(catalog.products);
        setCatalogError("");
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        const message =
          error instanceof Error ? error.message : "The collection could not be loaded.";
        setCatalogError(message);
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    apiRequest<{ cart: { lines: CartLine[] } }>("/cart")
      .then((cartResponse) => {
        if (!cancelled)
          setCart(
            cartResponse.cart.lines.map((line) => ({ id: line.id, quantity: line.quantity })),
          );
      })
      .catch((error: unknown) => {
        if (!cancelled) setNotice("Your bag could not be loaded. Please try again later.");
      });
    return () => {
      cancelled = true;
    };
  }, []);
  useEffect(() => {
    apiRequest<{ user: StoreUser | null; csrfToken: string | null }>("/auth/me")
      .then((result) => setUser(result.user))
      .catch(() => {})
      .finally(() => setSessionReady(true));
  }, []);
  useEffect(() => {
    if (!user) return;
    apiRequest<{ productIds: string[] }>("/wishlist")
      .then(async ({ productIds }) => {
        const guests = JSON.parse(localStorage.getItem("sumitra-wishes") ?? "[]") as string[];
        const merged = [...new Set([...productIds, ...guests])];
        setWishes(merged);
        await Promise.all(
          guests.map((id) =>
            apiRequest("/wishlist", {
              method: "PUT",
              body: JSON.stringify({ productId: id, saved: true }),
            }),
          ),
        );
      })
      .catch(() => {});
  }, [user]);
  useEffect(() => {
    const onPopState = () => {
      setLocation(new URL(window.location.href));
      setCartOpen(false);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);
  useEffect(() => {
    localStorage.setItem("sumitra-wishes", JSON.stringify(wishes));
  }, [wishes]);
  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(""), 3200);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  const openWhatsApp = (message?: string) => {
    const link = whatsappHref(message);
    if (link) {
      window.open(link, "_blank", "noopener,noreferrer");
      return;
    }
    setNotice("WhatsApp support is unavailable.");
  };
  const navigate = (path: string, resetScroll = true) => {
    window.history.pushState({}, "", path);
    setLocation(new URL(window.location.href));
    if (resetScroll) window.scrollTo({ top: 0, behavior: "instant" });
  };
  const navTo = (page: Page) => navigate(pagePaths[page]);
  const openProduct = (item: Product) => navigate(`/products/${encodeURIComponent(item.id)}`);
  const showCollection = (name = "All sarees") => navigate(categoryPath(name));
  const browse = (key: string, value: string) =>
    navigate(
      categoryPath("All sarees") + (value ? "?" + new URLSearchParams({ [key]: value }) : ""),
    );
  const toggleWish = (id: string) => {
    const saved = !wishes.includes(id);
    setWishes((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );
    if (user)
      void apiRequest("/wishlist", {
        method: "PUT",
        body: JSON.stringify({ productId: id, saved }),
      }).catch((error) =>
        setNotice(error instanceof Error ? error.message : "Could not save this favorite."),
      );
  };
  const addToCart = async (id: string, chosenSize = "Unstitched") => {
    try {
      const result = await apiRequest<{ cart: { lines: CartLine[] } }>("/cart/items", {
        method: "POST",
        body: JSON.stringify({ productId: id, size: chosenSize }),
      });
      setCart(result.cart.lines.map((line) => ({ id: line.id, quantity: line.quantity })));
      setNotice("Added to your bag.");
      return true;
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not add this saree to your bag.");
      return false;
    }
  };
  const changeQuantity = async (lineId: string, delta: number) => {
    const quantity = Math.max(0, (cart.find((line) => line.id === lineId)?.quantity ?? 0) + delta);
    try {
      const result = await apiRequest<{ cart: { lines: CartLine[] } }>("/cart/items", {
        method: "PATCH",
        body: JSON.stringify({ id: lineId, quantity }),
      });
      setCart(result.cart.lines.map((line) => ({ id: line.id, quantity: line.quantity })));
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not update your bag.");
    }
  };
  const subscribe = async (email: string) => {
    await apiRequest<{ subscribed: boolean }>("/newsletter", {
      method: "POST",
      body: JSON.stringify({ email }),
    });
    setNotice("You're on the list. Look out for a letter from Sumitra Collection.");
  };
  const actions = { openProduct, wishes, toggleWish, addToCart };
  const activeMobileTab = cartOpen
    ? "bag"
    : screen === "Home"
      ? "home"
      : screen === "Collection"
        ? "shop"
        : screen === "Favorites"
          ? "saved"
          : null;
  const navIndicatorTransition = prefersReducedMotion
    ? { duration: 0.01 }
    : { type: "spring" as const, stiffness: 400, damping: 30 };
  const loginDestination = screen === "Admin" ? "Admin" : "Account";
  const loginPage = (
    <LoginPage
      onBack={() => navTo("Home")}
      onGuest={() => navTo("Home")}
      onCreateAccount={() => navTo("CreateAccount")}
      onPolicy={(page) => navTo(page)}
      onForgotPassword={async (email) => {
        await apiRequest("/auth/password-reset", {
          method: "POST",
          body: JSON.stringify({ email }),
        });
      }}
      onSubmit={async (values) => {
        if (values.mode === "mobile") {
          const phone = `${values.countryCode}${values.mobile}`;
          if (!values.code) {
            await apiRequest("/auth/otp/request", {
              method: "POST",
              body: JSON.stringify({ phone }),
            });
            return;
          }
          const result = await apiRequest<{ user: StoreUser }>("/auth/otp/verify", {
            method: "POST",
            body: JSON.stringify({ phone, code: values.code }),
          });
          setUser(result.user);
        } else {
          const result = await apiRequest<{ user: StoreUser }>("/auth/login", {
            method: "POST",
            body: JSON.stringify({ email: values.email, password: values.password }),
          });
          setUser(result.user);
        }
        await apiRequest<{ csrfToken: string | null }>("/auth/me");
        navTo(loginDestination);
      }}
    />
  );

  if (screen === "Login") return loginPage;
  if (screen === "ResetPassword")
    return (
      <ResetPasswordPage
        onHome={() => navTo("Home")}
        token={new URLSearchParams(window.location.search).get("token") || ""}
        onBack={() => navTo("Login")}
        onDone={() => navTo("Login")}
      />
    );
  if (screen === "CreateAccount")
    return (
      <CreateAccountPage
        onBack={() => navTo("Login")}
        onCreated={(created) => {
          setUser(created);
          navTo("Account");
        }}
        onGuest={() => navTo("Home")}
        onPolicy={(page) => navTo(page)}
      />
    );
  if (screen === "Account" && !sessionReady)
    return (
      <main className="section-shell" role="status">
        Loading your account…
      </main>
    );
  if (screen === "Account" && !user) return loginPage;
  if (screen === "Admin")
    return user?.role === "admin" ? <AdminPage onBack={() => navTo("Home")} /> : loginPage;
  if (screen === "Checkout")
    return (
      <CheckoutPage
        cartId={getCartSessionId()}
        user={user}
        promoCode={promoCode}
        lines={cartProducts.map((line) => ({
          name: line.product.name,
          price: line.product.price,
          quantity: line.quantity,
          option: line.id.split(":")[1],
        }))}
        onBack={() => {
          navTo("Home");
          setCartOpen(true);
        }}
      />
    );
  if (screen in policyCopy)
    return <PolicyPage page={screen as keyof typeof policyCopy} onBack={() => navTo("Home")} />;
  if (screen === "OrderConfirmation") {
    const orderId = window.location.pathname.match(/^\/orders\/([^/]+)\/confirmation$/i)?.[1];
    const orderNumber = orderId ? sessionStorage.getItem(`sumitra-order-number:${orderId}`) : null;
    return (
      <motion.main
        className="confirmation-page"
        variants={pageTransition}
        initial="initial"
        animate="animate"
      >
        <div className="confirmation-card">
          <h1>Your order is confirmed.</h1>
          {orderNumber && <p className="order-number">Order {orderNumber}</p>}
          <p>
            Thank you for choosing {brand.name}. We will send your confirmation and delivery updates
            by email, and our team is here on WhatsApp if you need us.
          </p>
          <div className="confirmation-actions">
            <motion.button
              className="button-dark"
              {...pressMotion}
              onClick={() => navigate("/account#orders")}
            >
              View your orders <ArrowRight size={16} />
            </motion.button>
            <motion.button className="under-link" {...pressMotion} onClick={() => navTo("Home")}>
              Return to the collection
            </motion.button>
          </div>
        </div>
      </motion.main>
    );
  }
  const routeKey = screen === "Product" ? productId : screen;

  return (
    <div className={`storefront ${screen === "Product" ? "has-product" : ""}`}>
      <Header
        screen={screen}
        category={filter}
        signedIn={Boolean(user)}
        saved={wishes.length}
        bag={cartCount}
        navTo={navTo}
        showCollection={showCollection}
        onSearch={(term) => browse("q", term)}
        openBag={() => setCartOpen(true)}
      />
      <main id="store-content">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={routeKey}
            variants={pageTransition}
            initial="initial"
            animate="animate"
            exit="exit"
          >
            {isLoading && ["Collection", "Favorites", "Product"].includes(screen) && (
              <div className="section-shell min-h-screen" role="status" aria-label="Loading sarees">
                <span className="skeleton-block loading-heading" />
                <div className="product-grid">
                  {[0, 1, 2, 3].map((i) => (
                    <span className="skeleton-block loading-product-photo" key={i} />
                  ))}
                </div>
              </div>
            )}
            {screen === "Account" && user && (
              <AccountPage
                user={user}
                onSaved={() => navTo("Favorites")}
                onShop={() => showCollection()}
                showOrders={location.hash === "#orders"}
                onPhoneVerified={(phone) => setUser({ ...user, phone })}

                onAdmin={() => navTo("Admin")}
                onLogout={async () => {
                  await apiRequest("/auth/logout", { method: "POST", body: "{}" });
                  setUser(null);
                  clearCsrfToken();
                  navTo("Home");
                }}
              />
            )}
            {screen === "Home" && (
              <HomePage
                products={products}
                actions={actions}
                shop={showCollection}
                loading={isLoading}
                error={catalogError}
                byPrice={(range) => browse("price", range)}
                onStory={() => navTo("About")}
              />
            )}
            {!isLoading && (screen === "Collection" || screen === "Favorites") && (
              <CatalogPage
                products={products}
                saved={screen === "Favorites"}
                actions={actions}
                params={location.searchParams}
                filter={filter}
                navigate={(path) => navigate(path, path === "/")}
                error={catalogError}
              />
            )}
            {screen === "Product" && activeProduct && (
              <ProductPage
                activeProduct={activeProduct}
                products={products}
                actions={actions}
                navTo={navTo}
                showCollection={showCollection}
                openWhatsApp={openWhatsApp}
                setCartOpen={setCartOpen}
              />
            )}
            {!isLoading && screen === "Product" && !activeProduct && (
              <section className="empty-state">
                <span>
                  <Search size={32} />
                </span>
                <h2>{catalogError ? "We couldn't load this saree." : "This saree isn't here."}</h2>
                <p>
                  {catalogError
                    ? "The product service is unavailable. Try again in a moment."
                    : "That product link may be out of date. Explore the collection to find another favourite."}
                </p>
                <motion.button
                  className="button-dark"
                  onClick={() =>
                    catalogError ? window.location.reload() : showCollection("All sarees")
                  }
                  {...pressMotion}
                >
                  {catalogError ? "Try again" : "View collection"}
                </motion.button>
              </section>
            )}

            {screen === "About" && (
              <AboutPage showCollection={showCollection} openWhatsApp={openWhatsApp} />
            )}
          </motion.div>
        </AnimatePresence>
      </main>

      <Footer navTo={navTo} showCollection={showCollection} subscribe={subscribe} />

      {screen !== "Product" && screen !== "Login" && (
        <nav className="mobile-nav" aria-label="Shop navigation">
          <button
            className={activeMobileTab === "home" ? "current" : ""}
            aria-current={activeMobileTab === "home" ? "page" : undefined}
            onClick={() => navTo("Home")}
          >
            {activeMobileTab === "home" && (
              <motion.span
                className="mobile-nav-highlight"
                layoutId="mobile-nav-highlight"
                transition={navIndicatorTransition}
              />
            )}
            <Home size={19} />
            <span>Home</span>
          </button>
          <button
            className={activeMobileTab === "shop" ? "current" : ""}
            aria-current={activeMobileTab === "shop" ? "page" : undefined}
            onClick={() => showCollection("All sarees")}
          >
            {activeMobileTab === "shop" && (
              <motion.span
                className="mobile-nav-highlight"
                layoutId="mobile-nav-highlight"
                transition={navIndicatorTransition}
              />
            )}
            <Search size={19} />
            <span>Shop</span>
          </button>
          <button
            className={activeMobileTab === "saved" ? "current" : ""}
            aria-current={activeMobileTab === "saved" ? "page" : undefined}
            onClick={() => navTo("Favorites")}
          >
            {activeMobileTab === "saved" && (
              <motion.span
                className="mobile-nav-highlight"
                layoutId="mobile-nav-highlight"
                transition={navIndicatorTransition}
              />
            )}
            <Heart size={19} />
            <span>Saved</span>
          </button>
          <button
            className={activeMobileTab === "bag" ? "current" : ""}
            aria-current={activeMobileTab === "bag" ? "page" : undefined}
            onClick={() => setCartOpen(true)}
          >
            {activeMobileTab === "bag" && (
              <motion.span
                className="mobile-nav-highlight"
                layoutId="mobile-nav-highlight"
                transition={navIndicatorTransition}
              />
            )}
            <ShoppingBag size={19} />
            <span>Bag{cartCount > 0 && ` · ${cartCount}`}</span>
          </button>
        </nav>
      )}
      <BagDrawer
        cartOpen={cartOpen}
        cartProducts={cartProducts}
        cartCount={cartCount}
        promoCode={promoCode}
        setPromoCode={setPromoCode}
        changeQuantity={changeQuantity}
        onClose={() => setCartOpen(false)}
        onCheckout={() => {
          setCartOpen(false);
          navTo("Checkout");
        }}
        onExplore={() => {
          setCartOpen(false);
          showCollection();
        }}
      />

      <AnimatePresence>
        {notice && (
          <motion.div
            className="toast"
            role="status"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ type: "spring", stiffness: 400, damping: 28 }}
          >
            {notice}
            <button onClick={() => setNotice("")} aria-label="Dismiss">
              <X size={16} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
