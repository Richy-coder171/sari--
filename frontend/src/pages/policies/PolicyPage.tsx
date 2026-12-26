import { PageFrame } from "../PageFrame";
import { brand, isPlaceholder } from "../../config/brand";

export const policyCopy: Record<string, { title: string; body: string[] }> = {
  privacy: {
    title: "Privacy",
    body: [
      "Sumitra Collection uses the details you share — your name, contact information, delivery address and order history — to fulfil orders, provide customer support and protect your account.",
      "We do not sell customer data, and our team only accesses the information needed to serve your order.",
      "You can ask us to update or remove your account details by writing to our customer care team.",
    ],
  },
  terms: {
    title: "Terms of service",
    body: [
      "Product availability, prices and delivery estimates are confirmed at checkout. All listed prices are in Indian Rupees and include applicable taxes.",
      "Handwoven sarees may carry small irregularities in weave, colour or finish — these are part of their handmade character, not defects.",
      "Orders are subject to stock confirmation and delivery to serviceable Indian addresses. Our team will contact you if an item becomes unavailable.",
      `Use of this website and any promotional code is subject to these terms.${isPlaceholder(brand.supportEmail) ? "" : ` For order or account help, write to ${brand.supportEmail}.`}`,
    ],
  },
  shipping: {
    title: "Shipping and delivery",
    body: [
      "Orders ship to Indian addresses with trusted courier partners. Complimentary delivery is available on orders over ₹5,000; other orders include a ₹99 delivery charge.",
      "Each saree is carefully checked, wrapped and dispatched within 2–3 working days. You will receive tracking details as soon as your parcel is handed to the courier.",
      "Delivery usually takes 3–7 working days depending on your location. Please contact our care team if your parcel is delayed or arrives damaged.",
    ],
  },
  refunds: {
    title: "Returns and refunds",
    body: [
      "We want you to love your saree. Request a return within 7 days of delivery from your order history, provided the saree is unused, unwashed and returned with its original packaging and blouse piece.",
      "Once we receive and inspect the returned item, approved refunds are processed to the original payment method for online orders. Cash on Delivery refunds are arranged by our customer care team after inspection.",
      "Customised or stitched blouses, and sarees marked as final sale, are not eligible for return unless the item arrived damaged or incorrect.",
    ],
  },
  contact: {
    title: "Contact Sumitra Collection",
    body: [
      ...(!isPlaceholder(brand.storeAddress) ? [`Showroom: ${brand.storeAddress}`] : []),
      ...(!isPlaceholder(brand.whatsappNumber) ? [`WhatsApp: ${brand.whatsappNumber}`] : []),
      ...(!isPlaceholder(brand.supportEmail) ? [`Email: ${brand.supportEmail}`] : []),
      ...(!isPlaceholder(brand.instagramHandle) ? [`Instagram: ${brand.instagramHandle}`] : []),
      ...(!isPlaceholder(brand.careHours) ? [`Customer care hours: ${brand.careHours}.`] : []),
    ],
  },
};

export default function PolicyPage({ page, onBack }: { page: keyof typeof policyCopy; onBack: () => void }) {
  const policy = policyCopy[page];
  return (
    <PageFrame title={policy.title} eyebrow={`${brand.wordmark} · CUSTOMER CARE`} onBack={onBack}>
      <div className="mt-7 max-w-2xl surface-card p-6 text-[15px] leading-8 text-[#5B444A] sm:p-8">
        {policy.body.map((paragraph) => <p key={paragraph} className="mb-4 last:mb-0">{paragraph}</p>)}
        <div className="surface-soft mt-6 p-4 text-[13px] leading-6 text-[#6A565B]">
          <p>{brand.name} · {brand.tagline}</p>
          {(!isPlaceholder(brand.storeAddress) || !isPlaceholder(brand.careHours)) && <p>{[!isPlaceholder(brand.storeAddress) ? brand.storeAddress : "", !isPlaceholder(brand.careHours) ? brand.careHours : ""].filter(Boolean).join(" · ")}</p>}
        </div>
      </div>
    </PageFrame>
  );
}
