import { useEffect, useState, type FormEvent } from "react";
import { motion } from "framer-motion";
import { MapPin, Star } from "lucide-react";
import { apiRequest as request } from "../../lib/api";
import { brand } from "../../config/brand";
import { fadeUp, pressMotion, staggerContainer } from "../../lib/motion";
import { PageFrame, field, button } from "../PageFrame";
import type { Address, Order, User } from "../../types";

const money = (value: number) => `₹${value.toLocaleString("en-IN")}`;
const humanize = (value: string) => value.replaceAll("_", " ");
const paymentMethodLabel = (method?: string) => method === "cod" ? "Cash on Delivery" : method === "razorpay" ? "Online payment · Razorpay" : "Online payment";
const paymentStatusLabel = (status?: string) => ({ due: "Payment due", collected: "Paid on delivery", paid: "Paid", refund_pending: "Refund in progress", refunded: "Refunded" } as Record<string, string>)[status || ""] || status || "Payment due";

const addressFields: Array<{ key: "recipientName" | "phone" | "line1" | "line2" | "city" | "state" | "postalCode"; label: string; placeholder: string; autoComplete: string; required: boolean }> = [
  { key: "recipientName", label: "Full name", placeholder: "Recipient full name", autoComplete: "name", required: true },
  { key: "phone", label: "Mobile number", placeholder: "Mobile number", autoComplete: "tel", required: true },
  { key: "line1", label: "Address line 1", placeholder: "House / flat, street", autoComplete: "address-line1", required: true },
  { key: "line2", label: "Address line 2", placeholder: "Landmark / area (optional)", autoComplete: "address-line2", required: false },
  { key: "city", label: "City", placeholder: "City", autoComplete: "address-level2", required: true },
  { key: "state", label: "State", placeholder: "State", autoComplete: "address-level1", required: true },
  { key: "postalCode", label: "PIN code", placeholder: "PIN code", autoComplete: "postal-code", required: true },
];

type AccountAction = { orderId: string; orderItemId: string; kind: "review" | "return" } | null;

export default function AccountPage({ user, onBack, onLogout, onAdmin, onPhoneVerified }: { user: User; onBack: () => void; onLogout: () => void; onAdmin?: () => void; onPhoneVerified?: (phone: string) => void }) {
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [form, setForm] = useState({ recipientName: user.fullName, phone: user.phone || "", line1: "", line2: "", city: "", state: "", postalCode: "" });
  const [action, setAction] = useState<AccountAction>(null);
  const [reviewRating, setReviewRating] = useState("5");
  const [reviewBody, setReviewBody] = useState("");
  const [returnReason, setReturnReason] = useState("");
  const [busy, setBusy] = useState(false);

  async function loadAddresses() {
    setAddresses((await request<{ addresses: Address[] }>("/addresses")).addresses);
  }
  async function loadOrders() {
    setOrders((await request<{ orders: Order[] }>("/orders")).orders);
  }
  useEffect(() => {
    Promise.all([request<{ addresses: Address[] }>("/addresses"), request<{ orders: Order[] }>("/orders")])
      .then(([addressResult, orderResult]) => { setAddresses(addressResult.addresses); setOrders(orderResult.orders); })
      .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : "We could not load your account details."));
  }, []);

  async function saveAddress(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await request("/addresses", { method: "POST", body: JSON.stringify(form) });
      await loadAddresses();
      setForm({ ...form, line1: "", line2: "", city: "", state: "", postalCode: "" });
      setNotice("Address saved to your account.");
    } catch (caught) { setError((caught as Error).message); } finally { setBusy(false); }
  }

  async function submitReview(orderId: string, orderItemId: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await request("/reviews", { method: "POST", body: JSON.stringify({ orderId, orderItemId, rating: Number(reviewRating), body: reviewBody }) });
      await loadOrders();
      setAction(null);
      setReviewBody("");
      setNotice("Thank you. Your verified review is published.");
    } catch (caught) { setError((caught as Error).message); } finally { setBusy(false); }
  }

  async function submitReturn(orderId: string, orderItemId: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await request("/returns", { method: "POST", body: JSON.stringify({ orderId, orderItemId, reason: returnReason }) });
      await loadOrders();
      setAction(null);
      setReturnReason("");
      setNotice("Your return request has been sent. Our care team will review it shortly.");
    } catch (caught) { setError((caught as Error).message); } finally { setBusy(false); }
  }

  return <PageFrame title={`Welcome, ${user.fullName || `to ${brand.name}`}`} eyebrow={`${brand.wordmark} · YOUR ACCOUNT`} onBack={onBack}>
    <motion.div variants={staggerContainer} initial="hidden" animate="show" className="mt-5">
      <motion.div variants={fadeUp} className="flex flex-wrap items-center justify-between gap-3 surface-card p-5">
        <div>
          <p className="text-sm font-medium text-[#27151A]">{user.email}</p>
          <p className="mt-1 text-[13px] text-[#6A565B]">{user.phone || "Add a mobile number for delivery updates"}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {user.role === "admin" && <button className="min-h-10 rounded-xl border border-[#E6D7DA] px-3 text-[13px] font-medium text-[#4E0D1B] transition hover:bg-[#FAF6F4]" onClick={onAdmin}>Store admin</button>}
          <motion.button {...pressMotion} className="min-h-10 rounded-xl border border-[#E6D7DA] px-3 text-[13px] font-medium text-[#4E0D1B] transition hover:bg-[#FAF6F4]" onClick={onLogout}>Sign out</motion.button>
        </div>
      </motion.div>

      {!user.phone && <motion.div variants={fadeUp}><PhoneVerification onVerified={onPhoneVerified || (() => {})} /></motion.div>}

      <motion.div variants={fadeUp} className="mt-6 grid items-start gap-6 lg:grid-cols-[.86fr_1.14fr]">
        <section className="surface-card p-5 sm:p-6">
          <span className="text-[13px] font-semibold tracking-[.08em] text-[#6A565B]">DELIVERY DETAILS</span>
          <h2 className="mt-1.5 font-['Playfair_Display',Georgia,serif] text-2xl font-normal text-[#4E0D1B]">Saved addresses</h2>
          {addresses.length ? addresses.map((address) => <article className="surface-soft mt-4 p-4 text-[13px] leading-6 text-[#5B444A]" key={address.id}>
            <div className="mb-1 flex items-center justify-between gap-2"><strong className="text-sm font-semibold text-[#27151A]">{address.recipientName}</strong>{address.isDefault && <span className="rounded-lg bg-[#F3E4E7] px-2 py-0.5 text-[13px] font-semibold tracking-[.1em] text-[#4E0D1B]">DEFAULT</span>}</div>
            <p className="flex items-start gap-1.5"><MapPin size={14} className="mt-1 shrink-0 text-[#4E0D1B]" /><span>{address.line1}{address.line2 ? `, ${address.line2}` : ""}<br />{address.city}, {address.state} {address.postalCode}</span></p>
            <p className="mt-1 text-[#6A565B]">{address.phone}</p>
          </article>) : <p className="mt-3 text-[13px] leading-6 text-[#6A565B]">Add an address to prepare checkout.</p>}
          <form onSubmit={saveAddress} className="surface-soft mt-5 grid gap-3 p-4">
            <p className="text-[13px] font-semibold text-[#4E0D1B]">Add a new address</p>
            <div className="grid gap-3 sm:grid-cols-2">
              {addressFields.map((item) => <label key={item.key} className={`grid gap-1.5 text-[13px] font-medium text-[#5B444A] ${["line1", "line2"].includes(item.key) ? "sm:col-span-2" : ""}`}>{item.label}<input className={field} placeholder={item.placeholder} autoComplete={item.autoComplete} value={form[item.key]} onChange={(event) => setForm({ ...form, [item.key]: event.target.value })} required={item.required} /></label>)}
            </div>
            <motion.button {...pressMotion} disabled={busy} className={`${button} mt-1`}>{busy ? "Saving…" : "Save address"}</motion.button>
          </form>
        </section>

        <section className="surface-card p-5 sm:p-6">
          <span className="text-[13px] font-semibold tracking-[.08em] text-[#6A565B]">YOUR PURCHASES</span>
          <h2 className="mt-1.5 font-['Playfair_Display',Georgia,serif] text-2xl font-normal text-[#4E0D1B]">Order history</h2>
          {orders.length ? orders.map((order) => <article key={order.id} className="surface-soft mt-4 p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div><strong className="order-number font-['Playfair_Display',Georgia,serif] text-lg font-medium text-[#4E0D1B]">{order.orderNumber}</strong><p className="mt-0.5 text-[13px] text-[#6A565B]">{paymentMethodLabel(order.paymentMethod)} · {paymentStatusLabel(order.paymentStatus)}</p></div>
              <div className="text-right"><strong className="numeric text-sm font-semibold text-[#27151A]">{money(order.total)}</strong><span className="mt-0.5 block text-[13px] font-semibold uppercase tracking-[.1em] text-[#4E0D1B]">{humanize(order.status)}</span></div>
            </div>
            {order.tracking && <p className="mt-2 rounded-lg bg-white px-3 py-2 text-[13px] text-[#5B444A]">{order.courier || "Courier"} · Tracking <span className="numeric">{order.tracking}</span></p>}
            {order.items?.map((item) => {
              const isReview = action?.orderItemId === item.id && action.kind === "review";
              const isReturn = action?.orderItemId === item.id && action.kind === "return";
              return <div key={item.id} className="mt-3 rounded-xl bg-white p-3.5 text-[13px]">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div><strong className="text-[13px] font-medium text-[#27151A]">{item.productName}</strong><span className="mt-0.5 block text-[#6A565B]">{item.blouseOption} · qty {item.quantity}</span></div>
                  {item.returnStatus && <span className="rounded-lg bg-[#F3E4E7] px-2 py-1 text-[13px] font-medium capitalize text-[#4E0D1B]">Return: {humanize(item.returnStatus)}</span>}
                </div>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {!item.reviewed && <button type="button" className="min-h-9 rounded-lg border border-[#E6D7DA] bg-white px-3 text-[13px] font-medium text-[#4E0D1B] transition hover:border-[#C5A059]" onClick={() => { setAction({ orderId: order.id, orderItemId: item.id, kind: "review" }); setReviewRating("5"); setReviewBody(""); }}>Write a review</button>}
                  {order.status === "delivered" && !item.returnStatus && <button type="button" className="min-h-9 rounded-lg border border-[#E6D7DA] bg-white px-3 text-[13px] font-medium text-[#4E0D1B] transition hover:border-[#C5A059]" onClick={() => { setAction({ orderId: order.id, orderItemId: item.id, kind: "return" }); setReturnReason(""); }}>Request a return</button>}
                </div>
                {isReview && <form className="mt-3 grid gap-2.5 rounded-xl bg-[#FAF6F4] p-3.5" onSubmit={(event) => { event.preventDefault(); void submitReview(order.id, item.id); }}>
                  <label className="grid gap-1.5 text-[13px] font-medium text-[#5B444A]">Your rating
                    <span className="flex items-center gap-2"><Star size={15} className="text-[#C5A059]" /><select className="field-control !min-h-10 !w-auto px-3 text-[13px]" value={reviewRating} onChange={(event) => setReviewRating(event.target.value)} required>{["5", "4", "3", "2", "1"].map((value) => <option key={value} value={value}>{value} star{value === "1" ? "" : "s"}</option>)}</select></span>
                  </label>
                  <label className="grid gap-1.5 text-[13px] font-medium text-[#5B444A]">Share a short review (optional)<textarea className={`${field} min-h-20 py-3`} value={reviewBody} onChange={(event) => setReviewBody(event.target.value)} placeholder="Tell us about the weave, colour and drape…" /></label>
                  <div className="flex flex-wrap gap-2"><button type="submit" disabled={busy} className="btn-primary min-h-10 px-4 text-[13px] disabled:opacity-50">{busy ? "Publishing…" : "Publish review"}</button><button type="button" className="min-h-10 rounded-xl border border-[#E6D7DA] bg-white px-4 text-[13px] font-medium text-[#6A565B]" onClick={() => setAction(null)}>Cancel</button></div>
                </form>}
                {isReturn && <form className="mt-3 grid gap-2.5 rounded-xl bg-[#FAF6F4] p-3.5" onSubmit={(event) => { event.preventDefault(); void submitReturn(order.id, item.id); }}>
                  <label className="grid gap-1.5 text-[13px] font-medium text-[#5B444A]">Why are you returning this saree?<input className={field} value={returnReason} onChange={(event) => setReturnReason(event.target.value)} placeholder="Share a short reason" minLength={8} required /></label>
                  <div className="flex flex-wrap gap-2"><button type="submit" disabled={busy} className="btn-primary min-h-10 px-4 text-[13px] disabled:opacity-50">{busy ? "Sending…" : "Send return request"}</button><button type="button" className="min-h-10 rounded-xl border border-[#E6D7DA] bg-white px-4 text-[13px] font-medium text-[#6A565B]" onClick={() => setAction(null)}>Cancel</button></div>
                </form>}
              </div>;
            })}
          </article>) : <p className="mt-3 text-[13px] leading-6 text-[#6A565B]">Your orders will appear here once you place one.</p>}
        </section>
      </motion.div>

      {notice && <motion.p variants={fadeUp} role="status" className="mt-4 rounded-xl bg-[#F3E4E7] px-4 py-3 text-[13px] leading-6 text-[#4E0D1B]">{notice}</motion.p>}
      {error && <motion.p variants={fadeUp} role="alert" className="mt-4 rounded-xl bg-[#4E0D1B]/5 px-4 py-3 text-[13px] leading-6 text-[#8C1D2F]">{error}</motion.p>}
    </motion.div>
  </PageFrame>;
}

function PhoneVerification({ onVerified }: { onVerified: (phone: string) => void }) {
  const [number, setNumber] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const phone = `+91${number}`;
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      if (!sent) {
        await request("/auth/otp/request", { method: "POST", body: JSON.stringify({ phone }) });
        setSent(true);
        setMessage("A verification code was sent to your phone.");
      } else {
        const result = await request<{ user: User }>("/auth/otp/verify", { method: "POST", body: JSON.stringify({ phone, code, attachToAccount: true }) });
        onVerified(result.user.phone || phone);
        setMessage("Phone number verified and saved.");
      }
    } catch (caught) { setMessage((caught as Error).message); } finally { setBusy(false); }
  }
  return <form onSubmit={submit} className="surface-card mt-4 grid gap-3 p-5 sm:grid-cols-[1fr_auto]">
    <label className="grid gap-2 text-[13px] font-medium text-[#5B444A]">Verify a mobile number for delivery updates
      <input className={field} type="tel" inputMode="numeric" autoComplete="tel-national" placeholder="10-digit Indian number" value={number} onChange={(event) => setNumber(event.target.value.replace(/\D/g, "").slice(0, 10))} pattern="[6-9][0-9]{9}" required disabled={sent} />
      {sent && <input className={field} aria-label="Six-digit verification code" inputMode="numeric" autoComplete="one-time-code" placeholder="6-digit code" value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} pattern="[0-9]{6}" required />}
    </label>
    <button disabled={busy} className={`${button} self-start sm:self-end`}>{busy ? "Please wait…" : sent ? "Verify number" : "Send code"}</button>
    {message && <p role="status" className="text-[13px] text-[#6A565B] sm:col-span-2">{message}</p>}
  </form>;
}
