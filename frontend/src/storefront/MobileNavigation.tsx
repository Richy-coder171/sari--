import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  ChevronRight,
  Ellipsis,
  Heart,
  House,
  LayoutGrid,
  MapPin,
  Menu,
  MessageCircle,
  Package,
  RotateCcw,
  Search,
  ShoppingBag,
  Store,
  Truck,
  UserRound,
  X,
} from "lucide-react";
import type Header from "./Header";
import Wordmark from "./Wordmark";
import { brand } from "../config/brand";
import { money } from "./catalog";
import "./mobile.css";

type Panel = "Menu" | "Search" | "More";
type Props = ComponentProps<typeof Header> & {
  cartOpen: boolean;
  admin: boolean;
  openSection: (section: string) => void;
  query: string;
};

const collections = [
  ["New In", "New Arrivals", "rose"],
  ["Bridal", "Bridal & Shaadi", "maroon"],
  ["Silks", "Silk Sarees", "mustard"],
  ["Festive", "Festive", "emerald"],
  ["Everyday", "Daily Elegance", "ivory"],
];
const fabrics = ["Kanjivaram", "Banarasi", "Organza", "Chiffon", "Handloom", "Handloom Cotton"];
const infoLinks = [
  ["Our story", "About", Store],
  ["Contact us", "contact", MessageCircle],
  ["Shipping & delivery", "shipping", Truck],
  ["Returns & refunds", "refunds", RotateCcw],
] as const;

function NavigationPanel({
  panel,
  close,
  children,
}: {
  panel: Panel;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const reduced = useReducedMotion();
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    dialog.querySelector("input")?.focus();
    window.addEventListener("popstate", close);
    return () => {
      window.removeEventListener("popstate", close);
      dialog.close();
    };
  }, [close]);
  const offset = reduced
    ? {}
    : panel === "Menu"
      ? { x: "-100%" }
      : { y: panel === "More" ? "100%" : "-100%" };
  return (
    <motion.dialog
      ref={ref}
      className="phone-dialog"
      data-panel={panel}
      aria-label={panel}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: reduced ? 0 : 0.18 }}
    >
      <motion.div
        className="phone-panel"
        initial={offset}
        animate={{ x: 0, y: 0 }}
        exit={offset}
        transition={{ duration: reduced ? 0 : 0.26, ease: [0.22, 0.75, 0.22, 1] }}
      >
        <div className="phone-panel-title">
          <h2>{panel === "Menu" ? "Shop sarees" : panel}</h2>
          <motion.button
            aria-label={"Close " + panel.toLowerCase()}
            whileTap={{ scale: 0.9 }}
            onClick={close}
          >
            <X />
          </motion.button>
        </div>
        {children}
      </motion.div>
    </motion.dialog>
  );
}

export default function MobileNavigation({
  screen,
  category,
  signedIn,
  admin,
  saved,
  bag,
  cartOpen,
  navTo,
  showCollection,
  openBag,
  onSearch,
  openSection,
  query,
}: Props) {
  const [panel, setPanel] = useState<Panel | null>(null);
  const reduced = useReducedMotion();
  const closePanel = useCallback(() => setPanel(null), []);
  const tap = reduced ? undefined : { scale: 0.94 };
  const account = () => navTo(signedIn ? "Account" : "Login");
  const tabs = [
    { name: "Home", Icon: House, open: () => navTo("Home"), current: screen === "Home" },
    {
      name: "Shop",
      Icon: LayoutGrid,
      open: () => showCollection("All sarees"),
      current: screen === "Collection",
    },
    {
      name: "Saved",
      Icon: Heart,
      open: () => navTo("Favorites"),
      current: screen === "Favorites",
      count: saved,
    },
    { name: "Bag", Icon: ShoppingBag, open: openBag, current: false, count: bag },
    {
      name: "More",
      Icon: Ellipsis,
      open: () => setPanel("More"),
      current: screen === "Account" || screen === "About",
    },
  ];
  function run(action: () => void) {
    setPanel(null);
    action();
  }
  function link(label: string, action: () => void, Icon?: typeof UserRound) {
    return (
      <motion.button key={label} className="phone-link" whileTap={tap} onClick={() => run(action)}>
        {Icon && <Icon size={19} />} {label}
        <ChevronRight className="ml-auto" size={16} />
      </motion.button>
    );
  }
  return (
    <>
      <a className="sr-only focus:not-sr-only" href="#store-content">
        Skip to content
      </a>
      <div className="announcement">
        Free shipping on orders of {money(brand.freeDeliveryThreshold)} and above
      </div>
      <header className="shop-header phone-header">
        <motion.button
          aria-label="Open menu"
          aria-haspopup="dialog"
          whileTap={tap}
          onClick={() => setPanel("Menu")}
        >
          <Menu />
        </motion.button>
        <motion.button
          aria-label="Search"
          aria-haspopup="dialog"
          whileTap={tap}
          onClick={() => setPanel("Search")}
        >
          <Search />
        </motion.button>
        <Wordmark onHome={() => navTo("Home")} />
        <motion.button
          aria-label={signedIn ? "Your account" : "Sign in"}
          whileTap={tap}
          onClick={account}
        >
          <UserRound />
        </motion.button>
        <motion.button
          aria-label={"Shopping bag, " + bag + " items"}
          whileTap={tap}
          onClick={openBag}
        >
          <ShoppingBag />
          {bag > 0 && <span className="phone-count">{bag}</span>}
        </motion.button>
      </header>
      {screen === "Home" && (
        <nav className="phone-collections" aria-label="Featured sarees">
          {collections.map(([label, name, image], i) => (
            <motion.button
              key={name}
              initial={reduced ? false : { opacity: 0, y: 7 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.24, delay: i * 0.045 }}
              onClick={() => showCollection(name)}
            >
              <motion.span whileTap={tap}>
                <img src={"/sumitra/" + image + ".webp"} alt="" />
              </motion.span>
              {label}
            </motion.button>
          ))}
        </nav>
      )}
      {screen !== "Product" && (
        <motion.nav layoutRoot className="phone-tabs" aria-label="Shop navigation">
          {tabs.map(({ name, Icon, open, current, count }) => {
            const active = cartOpen ? name === "Bag" : panel === "More" ? name === "More" : current;
            return (
              <motion.button
                key={name}
                onClick={open}
                whileTap={tap}
                aria-current={current ? "page" : undefined}
                aria-haspopup={name === "More" ? "dialog" : undefined}
                className={active ? "selected" : ""}
              >
                {active && (
                  <motion.span
                    className="phone-indicator"
                    layoutId="phone-tab"
                    transition={
                      reduced ? { duration: 0 } : { type: "spring", stiffness: 460, damping: 34 }
                    }
                  />
                )}
                <motion.span className="phone-icon" animate={{ y: active && !reduced ? -2 : 0 }}>
                  <Icon size={22} strokeWidth={active ? 2 : 1.65} />
                  {count ? (
                    <motion.span
                      className="phone-count"
                      key={count}
                      initial={{ scale: 0.5 }}
                      animate={{ scale: 1 }}
                    >
                      {count}
                    </motion.span>
                  ) : null}
                </motion.span>
                {name}
              </motion.button>
            );
          })}
        </motion.nav>
      )}
      <AnimatePresence>
        {panel && (
          <NavigationPanel key={panel} panel={panel} close={closePanel}>
            {panel === "Search" && (
              <form
                role="search"
                className="phone-search"
                onSubmit={(event) => {
                  event.preventDefault();
                  const term = String(new FormData(event.currentTarget).get("term") || "").trim();
                  run(() => onSearch(term));
                }}
              >
                <input
                  type="search"
                  name="term"
                  aria-label="Search sarees"
                  defaultValue={query}
                  placeholder="Weave, colour or occasion"
                />
                <button aria-label="Submit search">
                  <ArrowRight size={20} />
                </button>
              </form>
            )}
            {panel !== "More" && (
              <nav aria-label="Browse collections">
                {panel === "Menu" && (
                  <>
                    <motion.button
                      className="phone-all"
                      whileTap={tap}
                      onClick={() => run(() => showCollection("All sarees"))}
                    >
                      All sarees <ArrowRight size={20} />
                    </motion.button>
                    {collections.map(([, name]) => link(name, () => showCollection(name)))}
                  </>
                )}
                <h3>Shop by fabric</h3>
                <div className="phone-fabrics">
                  {fabrics.map((name) => (
                    <motion.button
                      key={name}
                      aria-current={
                        screen === "Collection" && category === name ? "page" : undefined
                      }
                      whileTap={tap}
                      onClick={() => run(() => showCollection(name))}
                    >
                      {name}
                    </motion.button>
                  ))}
                </div>
              </nav>
            )}
            {(panel === "More" || (panel === "Menu" && screen === "Product")) && (
              <nav aria-label="Account and support">
                {panel === "Menu" && <h3>Account</h3>}
                {link(signedIn ? "My profile" : "Sign in", account, UserRound)}
                {signedIn ? (
                  <>
                    {link("My orders", () => openSection("Orders"), Package)}
                    {link("Saved addresses", () => openSection("Addresses"), MapPin)}
                  </>
                ) : (
                  link("Create an account", () => navTo("CreateAccount"), UserRound)
                )}
                {panel === "Menu" && link("Saved sarees", () => navTo("Favorites"), Heart)}
                {admin && link("Store admin", () => navTo("Admin"), Store)}
                <h3>Sumitra Collection</h3>
                {infoLinks.map(([label, page, Icon]) => link(label, () => navTo(page), Icon))}
              </nav>
            )}
          </NavigationPanel>
        )}
      </AnimatePresence>
    </>
  );
}
