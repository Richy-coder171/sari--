/**
 * Resolve seeded image names, uploaded paths, root-relative paths, and external URLs.
 */
export function resolveProductImage(image?: string | null): string {
  const value = (image ?? "").trim();
  if (!value) return "/sumitra/hero.webp";
  if (/^(https?:)?\/\//i.test(value) || value.startsWith("data:") || value.startsWith("blob:")) return value;
  if (value.startsWith("/")) return value;
  if (value.startsWith("uploads/")) return `/sumitra/${value}`;
  if (/^[a-z0-9-]+$/i.test(value)) return `/sumitra/${value}.webp`;
  return `/${value.replace(/^\/+/, "")}`;
}
