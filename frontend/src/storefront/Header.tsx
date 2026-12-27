import { useEffect, useRef, useState } from "react";
import { ChevronDown, Heart, Menu, Search, ShoppingBag, User, X } from "lucide-react";
import { brand } from "../config/brand";
import { money } from "./catalog";
import type { Page } from "./routes";
import Wordmark from "./Wordmark";
import "./header.css";

const menus = {
  Sarees: [
    "All sarees",
    "Silk Sarees",
    "Kanjivaram",
    "Banarasi",
    "Organza",
    "Chiffon",
    "Handloom",
    "Handloom Cotton",
  ],
  Occasions: ["Bridal & Shaadi", "Festive", "Daily Elegance"],
};

type HeaderProps = {
  screen: string;
  category: string;
  signedIn: boolean;
  saved: number;
  bag: number;
  navTo: (page: Page) => void;
  showCollection: (category: string) => void;
  onSearch: (term: string) => void;
  openBag: () => void;
};

export default function Header({
  screen,
  category,
  signedIn,
  saved,
  bag,
  navTo,
  showCollection,
  onSearch,
  openBag,
}: HeaderProps) {
  const [mobile, setMobile] = useState(false);
  const [panel, setPanel] = useState<keyof typeof menus | "Search" | null>(null);
  const header = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  function close() {
    setPanel(null);
    setMobile(false);
  }

  useEffect(() => {
    if (!mobile && !panel) return;
    function outside(event: Event) {
      if (!header.current?.contains(event.target as Node)) close();
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        close();
        trigger.current?.focus();
      }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [mobile, panel]);

  function shop(name: string) {
    close();
    showCollection(name);
  }
  function go(page: Page) {
    close();
    navTo(page);
  }
  function menu(name: keyof typeof menus) {
    const expanded = panel === name;
    return (
      <div className="store-menu">
        <button
          aria-expanded={expanded}
          onClick={(event) => {
            if (!mobile) trigger.current = event.currentTarget;
            setPanel(expanded ? null : name);
          }}
        >
          {name}
          <ChevronDown size={15} />
        </button>
        {expanded && (
          <div className="store-options">
            {menus[name].map((item) => (
              <button
                key={item}
                aria-current={screen === "Collection" && category === item ? "page" : undefined}
                onClick={() => shop(item)}
              >
                {item}
              </button>
            ))}
          </div>
        )}
      </div>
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
      <header className="shop-header" ref={header}>
        <div className="header-inner">
          <button
            className="menu-toggle"
            aria-label={mobile ? "Close menu" : "Open menu"}
            aria-expanded={mobile}
            aria-controls="main-navigation"
            onClick={(event) => {
              trigger.current = event.currentTarget;
              setPanel(null);
              setMobile(!mobile);
            }}
          >
            {mobile ? <X /> : <Menu />}
          </button>
          <Wordmark onHome={() => go("Home")} />
          <nav
            id="main-navigation"
            aria-label="Main navigation"
            className={mobile ? "shop-nav open" : "shop-nav"}
          >
            <button
              aria-current={screen === "Home" ? "page" : undefined}
              onClick={() => go("Home")}
            >
              Home
            </button>
            {menu("Sarees")}
            <button
              aria-current={
                screen === "Collection" && category === "New Arrivals" ? "page" : undefined
              }
              onClick={() => shop("New Arrivals")}
            >
              New Arrivals
            </button>
            {menu("Occasions")}
            <button
              aria-current={
                screen === "Collection" && category === "Bridal & Shaadi" ? "page" : undefined
              }
              onClick={() => shop("Bridal & Shaadi")}
            >
              Bridal
            </button>
            <button
              aria-current={screen === "About" ? "page" : undefined}
              onClick={() => go("About")}
            >
              Our Story
            </button>
          </nav>
          <div className="header-tools">
            <button
              aria-label="Search"
              aria-expanded={panel === "Search"}
              onClick={(event) => {
                trigger.current = event.currentTarget;
                setMobile(false);
                setPanel(panel === "Search" ? null : "Search");
              }}
            >
              <Search />
            </button>
            <button
              className="profile-tool"
              aria-label={signedIn ? "Your account" : "Sign in"}
              onClick={() => go(signedIn ? "Account" : "Login")}
            >
              <User />
              <span>{signedIn ? "Profile" : "Sign in"}</span>
            </button>
            <button
              className="saved-tool"
              aria-label={"Favorites, " + saved + " saved"}
              onClick={() => go("Favorites")}
            >
              <Heart />
              {saved > 0 && <i>{saved}</i>}
            </button>
            <button
              aria-label={"Shopping bag, " + bag + " items"}
              onClick={() => {
                close();
                openBag();
              }}
            >
              <ShoppingBag />
              <i>{bag}</i>
            </button>
          </div>
        </div>
        {panel === "Search" && (
          <form
            className="search-panel"
            role="search"
            onSubmit={(event) => {
              event.preventDefault();
              const term = new FormData(event.currentTarget).get("term");
              close();
              onSearch(String(term).trim());
            }}
          >
            <Search size={18} />
            <input
              autoFocus
              name="term"
              type="search"
              aria-label="Search sarees"
              placeholder="Search by weave, colour or occasion"
            />
            <button type="submit">Search</button>
            <button
              type="button"
              aria-label="Close search"
              onClick={() => {
                close();
                trigger.current?.focus();
              }}
            >
              <X size={20} />
            </button>
          </form>
        )}
      </header>
    </>
  );
}
