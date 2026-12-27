import type { Product } from "../types";
import { resolveProductImage } from "../lib/images";

export const money = (amount: number) => `₹${amount.toLocaleString("en-IN")}`;
export const catalogCategories = [
  "All sarees",
  "Kanjivaram",
  "Banarasi",
  "Organza",
  "Chiffon",
  "Bridal",
  "Handloom",
];
const specialCollections = [
  "New Arrivals",
  "Silk Sarees",
  "Bridal & Shaadi",
  "Festive",
  "Handloom Cotton",
  "Daily Elegance",
];
export const allCollectionCategories = [...new Set([...catalogCategories, ...specialCollections])];
export const priceRanges = [
  { value: "", label: "All prices" },
  { value: "under-15000", label: "Under ₹15,000" },
  { value: "15000-25000", label: "₹15,000 – ₹25,000" },
  { value: "above-25000", label: "Above ₹25,000" },
];

export function categorySlug(category: string) {
  return category === "All sarees" ? "all" : category.toLowerCase().replace(/[^a-z0-9]+/g, "-");
}
export function categoryPath(category: string) {
  return `/collections/${categorySlug(category)}`;
}
export function matchesCollection(product: Product, category: string) {
  const haystack =
    `${product.name} ${product.category} ${product.note} ${product.material || ""} ${product.occasion || ""}`.toLowerCase();
  switch (category) {
    case "All sarees":
    case "New Arrivals":
      return true;
    case "Silk Sarees":
      return /silk|kanjivaram|banarasi/.test(haystack);
    case "Bridal & Shaadi":
      return product.category === "Bridal" || /wedding|bridal|shaadi/.test(haystack);
    case "Festive":
      return (
        /festive/.test(product.occasion?.toLowerCase() || "") ||
        ["Organza", "Chiffon", "Banarasi"].includes(product.category)
      );
    case "Handloom Cotton":
      return /cotton/.test(haystack);
    case "Daily Elegance":
      return (
        /daily|everyday/.test(product.occasion?.toLowerCase() || "") ||
        ["Chiffon", "Handloom"].includes(product.category)
      );
    default:
      return product.category === category;
  }
}
export const fabricLabel = (product: Product) =>
  product.material || product.note.split("·")[0].trim() || product.category;
export const productImage = (product: Product, fallback = "hero") =>
  resolveProductImage(product.image || fallback);

export function matchesPrice(price: number, range: string) {
  if (range === "under-15000") return price < 15000;
  if (range === "15000-25000") return price >= 15000 && price <= 25000;
  if (range === "above-25000") return price > 25000;
  return true;
}

export function latestProducts(products: Product[]) {
  // The products API returns the oldest entries first.
  return [...products].reverse();
}
