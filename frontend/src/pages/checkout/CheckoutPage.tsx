import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Check, ShieldCheck } from "lucide-react";
import { apiRequest as request } from "../../lib/api";
import { brand, promoDiscountFor } from "../../config/brand";
import { fadeUp, pressMotion, staggerContainer } from "../../lib/motion";
import { PageFrame, field, button } from "../PageFrame";
import type { Address, User } from "../../types";

type CheckoutLine = { name: string; price: number; quantity: number; option: string };
type CheckoutConfig = { paymentsEnabled: boolean; paymentMethod?: string; promoCode?: string; promoPercent?: number };
type CheckoutResult = {
  order: { id: string; orderNumber: string; status?: string; total?: number };
  checkoutKey: string;
  paymentMethod: string;
  paymentStatus?: string;
  payment?: { orderId: string; keyId: string; amount: number; currency: string };
};

const guestFields: Array<{ key: "recipientName" | "phone" | "line1" | "line2" | "city" | "state" | "postalCode"; label: string; placeholder: string; autoComplete: string; required: boolean }> = [
  { key: "recipientName", label: "Full name", placeholder: "Full name", autoComplete: "name", required: true },
  { key: "phone", label: "Mobile number", placeholder: "Mobile number (10 digits)", autoComplete: "tel", required: true },
  { key: "line1", label: "Address line 1", placeholder: "House / flat, street", autoComplete: "address-line1", required: true },
  { key: "line2", label: "Address line 2", placeholder: "Landmark / area (optional)", autoComplete: "address-line2", required: false },
  { key: "city", label: "City", placeholder: "City", autoComplete: "address-level2", required: true },
  { key: "state", label: "State", placeholder: "State", autoComplete: "address-level1", required: true },
  { key: "postalCode", label: "PIN code", placeholder: "PIN code", autoComplete: "postal-code", required: true },
];

const money = (amount: number) => `₹${amount.toLocaleString("en-IN")}`;

export default function CheckoutPage({ cartId, onBack, user, lines, promoCode = "" }: { cartId: string; onBack: () => void; user: User | null; lines: CheckoutLine[]; promoCode?: string }) {
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [selected, setSelected] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [phoneVerified, setPhoneVerified] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [checkoutKey, setCheckoutKey] = useState(() => {
    let key = sessionStorage.getItem("sumitra-checkout-key");
    if (!key) { key = crypto.randomUUID(); sessionStorage.setItem("sumitra-checkout-key", key); }
    return key;
  });
  const [guest, setGuest] = useState({ recipientName: "", phone: "", line1: "", line2: "", city: "", state: "", postalCode: "" });
  const [config, setConfig] = useState<CheckoutConfig>({ paymentsEnabled: false });

  const estimate = lines.reduce((sum, line) => sum + line.price * line.quantity, 0);
  const discount = promoCode ? promoDiscountFor(estimate) : 0;
  const delivery = estimate === 0 || estimate >= brand.freeDeliveryThreshold ? 0 : brand.deliveryFee;
  const total = Math.max(0, estimate - discount + delivery);
  const selectedAddress = addresses.find((address) => address.id === selected);
  const verifiedAccountPhone = user?.phone?.replace(/[^+0-9]/g, "") || "";
  const selectedPhone = selectedAddress?.phone.replace(/[^+0-9]/g, "") || "";
  const accountPhoneMatches = Boolean(verifiedAccountPhone && selectedPhone && (verifiedAccountPhone === selectedPhone || verifiedAccountPhone.replace(/^\+91/, "") === selectedPhone.replace(/^\+91/, "")));
  const paymentsEnabled = config.paymentsEnabled;
  const guestAddressComplete = Boolean(guest.recipientName.trim() && guest.phone.trim() && guest.line1.trim() && guest.city.trim() && guest.state.trim() && guest.postalCode.trim());
  const canPlace = lines.length > 0 && !busy && (user ? Boolean(selected && accountPhoneMatches) : Boolean(guestAddressComplete && email.trim() && (paymentsEnabled || phoneVerified)));

  useEffect(() => {
    let cancelled = false;
    request<CheckoutConfig>("/checkout/config").then((result) => { if (!cancelled) setConfig(result); }).catch(() => {});
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!user) return;
    request<{ addresses: Address[] }>("/addresses").then(({ addresses: saved }) => {
      setAddresses(saved);
      setSelected(saved[0]?.id || "");
    }).catch((caught) => setError(caught.message));
  }, [user]);

  function normalizedGuestPhone() {
    const digits = guest.phone.replace(/\D/g, "");
    return digits.length === 10 ? `+91${digits}` : digits.length === 12 && digits.startsWith("91") ? `+${digits}` : guest.phone.trim();
  }

  async function verifyGuestPhone() {
    setError("");
    setStatus("");
    const phone = normalizedGuestPhone();
    try {
      if (!otpSent) {
        await request("/auth/otp/request", { method: "POST", body: JSON.stringify({ phone }) });
        setOtpSent(true);
        setStatus("A six-digit code was sent to your phone.");
      } else {
        await request("/auth/otp/verify", { method: "POST", body: JSON.stringify({ phone, code: otpCode, purpose: "guest_checkout" }) });
        setPhoneVerified(true);
        setStatus("Phone verified. You can place your order.");
      }
    } catch (caught) { setError((caught as Error).message); }
  }

  async function placeOrder() {
    setBusy(true);
    setError("");
    setStatus("");
    try {
      if (!user && !/^\S+@\S+\.\S+$/.test(email.trim())) throw new Error("Enter a valid email for your order confirmation.");
      const result = await request<CheckoutResult>("/checkout", {
        method: "POST",
        headers: { "X-Cart-Id": cartId },
        body: JSON.stringify({ addressId: selected || undefined, address: user ? undefined : guest, email, checkoutKey, promoCode: promoCode || undefined }),
      });
      setCheckoutKey(result.checkoutKey);
      sessionStorage.setItem("sumitra-checkout-key", result.checkoutKey);
      if (result.paymentMethod === "razorpay" && result.payment) {
        const RazorpayWindow = window as typeof window & { Razorpay?: new (options: Record<string, unknown>) => { open: () => void } };
        if (!RazorpayWindow.Razorpay) {
          await new Promise<void>((resolve, reject) => {
            const script = document.createElement("script");
            script.src = "https://checkout.razorpay.com/v1/checkout.js";
            script.onload = () => resolve();
            script.onerror = () => reject(new Error("Payment window could not load."));
            document.body.append(script);
          });
        }
        const gateway = new RazorpayWindow.Razorpay!({
          key: result.payment.keyId,
          order_id: result.payment.orderId,
          amount: result.payment.amount,
          currency: result.payment.currency,
          name: brand.name,
          description: `Order ${result.order.orderNumber}`,
          theme: { color: "#4E0D1B" },
          handler: async (response: Record<string, string>) => {
            try {
              await request("/payments/verify", { method: "POST", body: JSON.stringify({ ...response, orderId: result.order.id }) });
              sessionStorage.removeItem("sumitra-checkout-key");
              sessionStorage.setItem(`sumitra-order-number:${result.order.id}`, result.order.orderNumber);
              window.location.assign(`/orders/${result.order.id}/confirmation`);
            } catch (caught) {
              setError(caught instanceof Error ? caught.message : "We could not verify your payment. Please contact customer care.");
              setBusy(false);
            }
          },
          modal: { ondismiss: () => setBusy(false) },
        });
        gateway.open();
        return;
      }
      sessionStorage.removeItem("sumitra-checkout-key");
      setCheckoutKey(crypto.randomUUID());
      sessionStorage.setItem(`sumitra-order-number:${result.order.id}`, result.order.orderNumber);
      window.location.assign(`/orders/${result.order.id}/confirmation`);
    } catch (caught) {
      setError((caught as Error).message);
      if (!user && phoneVerified) {
        setPhoneVerified(false);
        setOtpSent(false);
        setOtpCode("");
        setStatus("Verify your mobile number again before retrying your order.");
      }
      setBusy(false);
    }
  }

  return <PageFrame title="Delivery and payment" eyebrow={`${brand.wordmark} · SECURE CHECKOUT`} onBack={onBack}>
    <p className="mt-3 max-w-2xl text-sm leading-6 text-[#6A565B]">Your sarees are reserved for 30 minutes while you complete checkout. Every order is packed by hand and dispatched in 2–3 working days.</p>
    <motion.div variants={staggerContainer} initial="hidden" animate="show" className="mt-6 grid items-start gap-6 md:grid-cols-[1.2fr_.8fr]">
      <motion.section variants={fadeUp} className="surface-card p-5 sm:p-6">
        <h2 className="font-['Playfair_Display',Georgia,serif] text-2xl font-normal text-[#4E0D1B]">Delivery address</h2>
        {user ? <>
          {addresses.map((address) => <label key={address.id} className={`mt-3 flex cursor-pointer gap-3 rounded-xl border p-4 transition ${selected === address.id ? "border-[#4E0D1B] bg-[#FAF6F4]" : "border-[#E6D7DA]"}`}>
            <input type="radio" name="address" className="mt-1 accent-[#4E0D1B]" checked={selected === address.id} onChange={() => setSelected(address.id)} />
            <span className="text-sm text-[#27151A]"><strong className="font-semibold">{address.recipientName}</strong><span className="mt-0.5 block text-[#5B444A]">{address.line1}{address.line2 ? `, ${address.line2}` : ""}, {address.city}, {address.state} {address.postalCode}</span><span className="mt-0.5 block text-[13px] text-[#6A565B]">{address.phone}</span></span>
          </label>)}
          {!addresses.length && <p className="surface-soft mt-3 p-4 text-sm leading-6 text-[#6A565B]">Add a saved address in your account before checkout. You can return to your account and come back to your bag afterwards.</p>}
        </> : <div className="mt-4 grid gap-3">
          {guestFields.map((item) => <label key={item.key} className="grid gap-1.5 text-[13px] font-medium text-[#5B444A]">{item.label}<input className={field} placeholder={item.placeholder} autoComplete={item.autoComplete} value={guest[item.key]} onChange={(event) => { setGuest({ ...guest, [item.key]: event.target.value }); if (item.key === "phone") { setOtpSent(false); setPhoneVerified(false); setOtpCode(""); setStatus(""); setError(""); } }} required={item.required} /></label>)}
        </div>}

        {!user && <div className="surface-soft mt-4 grid gap-3 p-4">
          <p className="text-[13px] leading-6 text-[#6A565B]">{paymentsEnabled ? "Online payment is available for guest checkout. We will send your order confirmation and tracking updates by email." : "Verify your mobile number to place a Cash on Delivery order. We use this only for delivery updates."}</p>
          {!paymentsEnabled && <>
            {otpSent && !phoneVerified && <input className={field} aria-label="Six-digit verification code" inputMode="numeric" autoComplete="one-time-code" placeholder="6-digit code" value={otpCode} onChange={(event) => setOtpCode(event.target.value.replace(/\D/g, "").slice(0, 6))} />}
            <button type="button" disabled={phoneVerified || busy} className="min-h-11 justify-self-start rounded-xl border border-[#4E0D1B] px-4 text-[13px] font-semibold text-[#4E0D1B] transition hover:bg-[#4E0D1B] hover:text-white disabled:cursor-default disabled:opacity-60 disabled:hover:bg-transparent disabled:hover:text-[#4E0D1B]" onClick={() => void verifyGuestPhone()}>{phoneVerified ? "Phone verified" : otpSent ? "Verify phone" : "Send verification code"}</button>
          </>}
        </div>}
        {user && !user.phone && <p className="mt-3 text-[13px] leading-5 text-[#8C1D2F]">Verify a phone number in your account before checkout.</p>}
        {user && user.phone && !accountPhoneMatches && selectedAddress && <p className="mt-3 text-[13px] leading-5 text-[#8C1D2F]">Choose an address with your verified account phone number.</p>}

        <label className="mt-5 grid gap-1.5 text-[13px] font-medium text-[#5B444A]">Email for your order confirmation
          <input className={field} type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder={user?.email || "you@example.com"} required={!user} />
        </label>
        <p className="urgency-note mt-4 flex items-start gap-2 text-[13px] leading-6"><ShieldCheck size={16} className="mt-0.5 shrink-0 text-[#4E0D1B]" /> <span>Complimentary delivery over <span className="numeric">{money(brand.freeDeliveryThreshold)}</span>. Blouse options are saved with each item in your bag.</span></p>
      </motion.section>

      <motion.aside variants={fadeUp} className="h-fit surface-card p-5 sm:p-6">
        <h2 className="font-['Playfair_Display',Georgia,serif] text-2xl font-normal text-[#4E0D1B]">Order summary</h2>
        {lines.map((line) => <div key={`${line.name}-${line.option}`} className="surface-soft mt-3 flex justify-between gap-3 px-3 py-2.5 text-sm">
          <span className="text-[#27151A]">{line.name}<small className="mt-0.5 block text-[13px] text-[#6A565B]">{line.option} · qty {line.quantity}</small></span>
          <strong className="numeric font-semibold text-[#4E0D1B]">{money(line.price * line.quantity)}</strong>
        </div>)}
        <div className="mt-4 grid gap-2 text-sm">
          <div className="flex justify-between gap-3 text-[#6A565B]"><span>Subtotal</span><strong className="numeric font-medium text-[#27151A]">{money(estimate)}</strong></div>
          {discount > 0 && <div className="flex justify-between gap-3 text-[#6B521F]"><span>Promo ({promoCode})</span><strong className="numeric font-medium">−{money(discount)}</strong></div>}
          <div className="flex justify-between gap-3 text-[#6A565B]"><span>Delivery</span><strong className="numeric font-medium text-[#27151A]">{delivery ? money(delivery) : "Complimentary"}</strong></div>
        </div>
        <div className="mt-4 flex items-center justify-between gap-3 rounded-xl bg-[#4E0D1B]/5 px-4 py-3"><span className="text-[13px] font-semibold text-[#27151A]">Total</span><strong className="numeric font-['Playfair_Display',Georgia,serif] text-2xl font-medium text-[#4E0D1B]">{money(total)}</strong></div>
        <div className="surface-soft mt-4 p-4">
          <p className="text-sm font-semibold text-[#4E0D1B]">{paymentsEnabled ? "Secure online payment" : "Cash on Delivery"}</p>
          <p className="mt-1 text-[13px] leading-6 text-[#6A565B]">{paymentsEnabled ? `Complete payment securely through Razorpay. Your order is confirmed once payment is verified.` : "Payment will be due when your order arrives. Please keep exact change ready if possible."}</p>
        </div>
        <motion.button {...pressMotion} disabled={!canPlace} className={`${button} mt-5 w-full whitespace-nowrap`} onClick={() => void placeOrder()}>{busy ? "Placing your order…" : paymentsEnabled ? `Pay securely · ${money(total)}` : "Place order (Cash on Delivery)"}</motion.button>
        {promoCode && discount > 0 && <p className="mt-3 flex items-center justify-center gap-1.5 text-[13px] text-[#6B521F]"><Check size={13} /> Promo <span className="numeric">{promoCode}</span> applied</p>}
      </motion.aside>
    </motion.div>
    {status && <p role="status" className="mt-4 text-sm text-[#6B521F]">{status}</p>}
    {error && <p role="alert" className="mt-4 rounded-xl bg-[#4E0D1B]/5 px-4 py-3 text-sm text-[#8C1D2F]">{error}</p>}
  </PageFrame>;
}
