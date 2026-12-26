/**
 * Central brand and storefront configuration for Sumitra Collection.
 * Replace the placeholder contact details below with your real shop information.
 */
export const brand = {
  name: "Sumitra Collection",
  wordmark: "SUMITRA COLLECTION",
  tagline: "Traditional Sari Shop",
  shortDescription:
    "Handpicked traditional sarees, handloom weaves and bridal trousseau from India's finest weaving traditions.",
  storeAddress: "[Store Address]",
  whatsappNumber: "[WhatsApp Number]",
  supportEmail: "[Support Email]",
  instagramHandle: "[Instagram Handle]",
  careHours: "Monday to Saturday, 10:00 AM – 6:00 PM IST",
  freeDeliveryThreshold: 5000,
  deliveryFee: 99,
  promoCode: "SUMITRA10",
  promoPercent: 10,
  copyright: "© 2026 Sumitra Collection. All rights reserved.",
} as const;

const placeholderPattern = /^\[.*\]$/;

export function isPlaceholder(value: string) {
  return placeholderPattern.test(value.trim());
}

export function whatsappHref(message = "Namaste Sumitra Collection, I would like assistance choosing a saree.") {
  if (isPlaceholder(brand.whatsappNumber)) return "";
  const digits = brand.whatsappNumber.replace(/\D/g, "");
  if (!digits) return "";
  const number = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}

export function instagramHref() {
  if (isPlaceholder(brand.instagramHandle)) return "";
  const handle = brand.instagramHandle.replace(/^@/, "").trim();
  return handle ? `https://instagram.com/${handle}` : "";
}

export function supportEmailHref(subject = "Enquiry from the Sumitra Collection website") {
  if (isPlaceholder(brand.supportEmail)) return "";
  return `mailto:${brand.supportEmail}?subject=${encodeURIComponent(subject)}`;
}

export function normalizePromoCode(code: string) {
  return code.trim().toUpperCase();
}

export function isPromoCodeValid(code: string) {
  return normalizePromoCode(code) === brand.promoCode;
}

export function promoDiscountFor(amount: number) {
  return Math.round((amount * brand.promoPercent) / 100);
}
