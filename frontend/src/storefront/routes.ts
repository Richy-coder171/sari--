import { allCollectionCategories, categorySlug } from "./catalog";

export const pagePaths = {
  Home: "/",
  Favorites: "/favorites",
  About: "/about",
  Login: "/login",
  Account: "/account",
  Admin: "/admin",
  Checkout: "/checkout",
  CreateAccount: "/create-account",
  ResetPassword: "/reset-password",
  privacy: "/privacy",
  terms: "/terms",
  shipping: "/shipping",
  refunds: "/refunds",
  contact: "/contact",
};
export type Page = keyof typeof pagePaths;

export function routeFromLocation(location: URL) {
  let path = "/";
  try {
    path = decodeURIComponent(location.pathname);
  } catch {
    return { screen: "Home", productId: "temple-maroon", filter: "All sarees" };
  }
  const base = { productId: "temple-maroon", filter: "All sarees" };
  const page = Object.entries(pagePaths).find(([, url]) => url === path);
  if (page) return { ...base, screen: page[0] };
  if (/^\/orders\/[0-9a-f-]+\/confirmation$/i.test(path))
    return { ...base, screen: "OrderConfirmation" };
  const productMatch = path.match(/^\/products\/([a-z0-9-]+)$/);
  if (productMatch) return { ...base, screen: "Product", productId: productMatch[1] };
  const collectionMatch = path.match(/^\/collections\/([a-z0-9-]+)$/);
  if (collectionMatch) {
    const category =
      allCollectionCategories.find((item) => categorySlug(item) === collectionMatch[1]) ??
      "All sarees";
    return { ...base, screen: "Collection", filter: category };
  }
  return { ...base, screen: "Home" };
}
