import { useEffect, useRef } from "react";
import { Heart, Search, SlidersHorizontal, X } from "lucide-react";
import type { Product } from "../types";
import {
  allCollectionCategories,
  categoryPath,
  catalogCategories,
  latestProducts,
  matchesCollection,
  matchesPrice,
  priceRanges,
} from "./catalog";
import ProductGrid, { type ShoppingActions } from "./ProductGrid";
import { pagePaths } from "./routes";

const fields = [
  ["material", "Fabric", "All fabrics"],
  ["occasion", "Occasion", "All occasions"],
  ["color", "Colour", "All colours"],
] as const;

type CatalogProps = {
  products: Product[];
  actions: ShoppingActions;
  saved: boolean;
  filter: string;
  params: URLSearchParams;
  navigate: (path: string) => void;
  error: string;
};

export default function CatalogPage({
  products,
  actions,
  saved,
  filter,
  params,
  navigate,
  error,
}: CatalogProps) {
  const drawer = useRef<HTMLDialogElement>(null);
  const category = saved ? params.get("category") || "All sarees" : filter;
  const query = params.get("q") || "";
  const price = params.get("price") || "";
  const sort = params.get("sort") || "";
  const filtered = Boolean(
    query || price || category !== "All sarees" || fields.some(([key]) => params.has(key)),
  );
  const collection = category === "New Arrivals" ? latestProducts(products) : products;
  const results = collection.filter((product) => {
    if (saved && !actions.wishes.includes(product.id)) return false;
    if (!matchesCollection(product, category) || !matchesPrice(product.price, price)) return false;
    if (fields.some(([key]) => params.has(key) && product[key] !== params.get(key))) return false;
    const description = [
      product.name,
      product.category,
      product.note,
      product.material,
      product.occasion,
      product.color,
    ]
      .join(" ")
      .toLowerCase();
    return query
      .toLowerCase()
      .split(/\s+/)
      .every((term) => description.includes(term));
  });
  if (sort === "asc") results.sort((a, b) => a.price - b.price);
  if (sort === "desc") results.sort((a, b) => b.price - a.price);

  function change(key: string, value: string) {
    const next = new URLSearchParams(params);
    const path = saved ? pagePaths.Favorites : categoryPath(key === "category" ? value : category);
    if (value && (key !== "category" || saved)) next.set(key, value);
    else next.delete(key);
    navigate(path + (next.size ? "?" + next.toString() : ""));
  }
  function clear() {
    navigate(saved ? pagePaths.Favorites : categoryPath("All sarees"));
  }
  useEffect(() => {
    const desktop = matchMedia("(min-width: 961px)");
    function dismiss() {
      drawer.current?.close();
    }
    desktop.addEventListener("change", dismiss);
    return () => desktop.removeEventListener("change", dismiss);
  }, []);

  const controls = (
    <div className="filter-controls">
      <label className="filter-group">
        Category
        <select value={category} onChange={(e) => change("category", e.target.value)}>
          {allCollectionCategories.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
      </label>
      {fields.map(([key, title, placeholder]) => (
        <label className="filter-group" key={key}>
          {title}
          <select value={params.get(key) || ""} onChange={(e) => change(key, e.target.value)}>
            <option value="">{placeholder}</option>
            {[...new Set(products.map((item) => item[key]).filter(Boolean))].sort().map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </label>
      ))}
      <label className="filter-group">
        Price range
        <select value={price} onChange={(e) => change("price", e.target.value)}>
          {priceRanges.map((range) => (
            <option value={range.value} key={range.value}>
              {range.label}
            </option>
          ))}
        </select>
      </label>
      <button className="filter-clear" onClick={clear}>
        Clear all filters
      </button>
    </div>
  );
  const emptySaved = saved && !actions.wishes.length;
  const count = results.length + (results.length === 1 ? " saree" : " sarees");
  return (
    <section className="catalog-page">
      <div className="catalog-hero">
        <button className="under-link" onClick={() => navigate("/")}>
          Home
        </button>
        <h1>{saved ? "Saved sarees" : query ? "Search results for “" + query + "”" : category}</h1>
      </div>
      <div className="catalog-toolbar">
        <div className="filter-list" role="group" aria-label="Saree categories">
          {catalogCategories.map((name) => (
            <button
              key={name}
              aria-pressed={category === name}
              className={category === name ? "active" : ""}
              onClick={() => change("category", name)}
            >
              {name}
            </button>
          ))}
        </div>
        <div className="catalog-toolbar-right">
          <button className="filter-trigger" onClick={() => drawer.current?.showModal()}>
            <SlidersHorizontal size={16} /> Filters{filtered && <i />}
          </button>
          <label className="sort-select">
            Sort by
            <select value={sort} onChange={(e) => change("sort", e.target.value)}>
              <option value="">Featured</option>
              <option value="asc">Price: low to high</option>
              <option value="desc">Price: high to low</option>
            </select>
          </label>
        </div>
      </div>
      <div className="catalog-layout">
        <aside className="filter-sidebar" aria-label="Filter sarees">
          <h2>Filters</h2>
          {controls}
        </aside>
        <div className="catalog-results">
          <div className="results-top">
            <p role="status" className="result-count">
              {count}
            </p>
            {filtered && (
              <button className="clear-inline" onClick={clear}>
                Clear all filters
              </button>
            )}
          </div>
          {error ? (
            <div className="empty-state">
              <h2>We couldn’t load the collection.</h2>
              <button className="button-dark" onClick={() => window.location.reload()}>
                Try again
              </button>
            </div>
          ) : results.length ? (
            <ProductGrid products={results} actions={actions} catalog />
          ) : (
            <div className="empty-state">
              <span>{emptySaved ? <Heart size={32} /> : <Search size={32} />}</span>
              <h2>{emptySaved ? "Your saved list is empty" : "No matching sarees"}</h2>
              <p>
                {emptySaved
                  ? "Tap the heart on any saree to save it here."
                  : "Try another weave, colour or occasion."}
              </p>
              <button
                className="button-dark"
                onClick={() => (emptySaved ? navigate(categoryPath("All sarees")) : clear())}
              >
                {emptySaved ? "Shop all sarees" : "Clear filters"}
              </button>
            </div>
          )}
        </div>
      </div>
      <dialog
        ref={drawer}
        className="filter-dialog"
        aria-label="Filter sarees"
        onClick={(e) => {
          if (e.target === e.currentTarget) drawer.current?.close();
        }}
      >
        <div className="filter-drawer">
          <div className="drawer-header">
            <h2>Filters</h2>
            <button
              className="drawer-close"
              onClick={() => drawer.current?.close()}
              aria-label="Close filters"
            >
              <X size={19} />
            </button>
          </div>
          {controls}
          <button className="add-button" onClick={() => drawer.current?.close()}>
            Show {count}
          </button>
        </div>
      </dialog>
    </section>
  );
}
