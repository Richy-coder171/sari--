import { useEffect, useState, type FormEvent } from "react";
import { motion } from "framer-motion";
import { MapPin, Star, UserRound, Heart, Package, LogOut, ArrowRight } from "lucide-react";
import { apiRequest as request } from "../../lib/api";
import { resolveProductImage } from "../../lib/images";
import { pressMotion } from "../../lib/motion";
import { field, button } from "../PageFrame";
import type { Address, Order, User } from "../../types";

const money = (value: number) => `₹${value.toLocaleString("en-IN")}`;
const humanize = (value: string) => value.replaceAll("_", " ");
const paymentMethodLabel = (method?: string) =>
  method === "cod"
    ? "Cash on Delivery"
    : method === "razorpay"
      ? "Online payment · Razorpay"
      : "Online payment";
const paymentStatusLabel = (status?: string) =>
  (
    {
      due: "Payment due",
      collected: "Paid on delivery",
      paid: "Paid",
      refund_pending: "Refund in progress",
      refunded: "Refunded",
    } as Record<string, string>
  )[status || ""] ||
  status ||
  "Payment due";

const addressFields: Array<{
  key: "recipientName" | "phone" | "line1" | "line2" | "city" | "state" | "postalCode";
  label: string;
  placeholder: string;
  autoComplete: string;
  required: boolean;
}> = [
  {
    key: "recipientName",
    label: "Full name",
    placeholder: "Recipient full name",
    autoComplete: "name",
    required: true,
  },
  {
    key: "phone",
    label: "Mobile number",
    placeholder: "Mobile number",
    autoComplete: "tel",
    required: true,
  },
  {
    key: "line1",
    label: "Address line 1",
    placeholder: "House / flat, street",
    autoComplete: "address-line1",
    required: true,
  },
  {
    key: "line2",
    label: "Address line 2",
    placeholder: "Landmark / area (optional)",
    autoComplete: "address-line2",
    required: false,
  },
  {
    key: "city",
    label: "City",
    placeholder: "City",
    autoComplete: "address-level2",
    required: true,
  },
  {
    key: "state",
    label: "State",
    placeholder: "State",
    autoComplete: "address-level1",
    required: true,
  },
  {
    key: "postalCode",
    label: "PIN code",
    placeholder: "PIN code",
    autoComplete: "postal-code",
    required: true,
  },
];

type AccountAction = { orderId: string; orderItemId: string; kind: "review" | "return" } | null;

export default function AccountPage({
  user,
  onSaved,
  onShop,
  showOrders,
  mobileSections,
  onLogout,
  onAdmin,
  onPhoneVerified,
}: {
  user: User;
  onSaved: () => void;
  onShop: () => void;
  showOrders: boolean;
  mobileSections?: {
    current: string;
    select: (name: string) => void;
  };
  onLogout: () => void;
  onAdmin?: () => void;
  onPhoneVerified?: (phone: string) => void;
}) {
  const [desktopTab, setDesktopTab] = useState(showOrders ? "Orders" : "Profile");
  const tab = mobileSections?.current ?? desktopTab;
  const setTab = mobileSections?.select ?? setDesktopTab;
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [form, setForm] = useState({
    recipientName: user.fullName || "",
    phone: user.phone || "",
    line1: "",
    line2: "",
    city: "",
    state: "",
    postalCode: "",
  });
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
    Promise.all([
      request<{ addresses: Address[] }>("/addresses"),
      request<{ orders: Order[] }>("/orders"),
    ])
      .then(([addressResult, orderResult]) => {
        setAddresses(addressResult.addresses);
        setOrders(orderResult.orders);
      })
      .catch((caught: unknown) =>
        setError(
          caught instanceof Error ? caught.message : "We could not load your account details.",
        ),
      )
      .finally(() => setLoading(false));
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
      setAdding(false);
      setNotice("Address saved to your account.");
    } catch (caught) {
      setError((caught as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function submitReview(orderId: string, orderItemId: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await request("/reviews", {
        method: "POST",
        body: JSON.stringify({
          orderId,
          orderItemId,
          rating: Number(reviewRating),
          body: reviewBody,
        }),
      });
      await loadOrders();
      setAction(null);
      setReviewBody("");
      setNotice("Thank you. Your verified review is published.");
    } catch (caught) {
      setError((caught as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function submitReturn(orderId: string, orderItemId: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await request("/returns", {
        method: "POST",
        body: JSON.stringify({ orderId, orderItemId, reason: returnReason }),
      });
      await loadOrders();
      setAction(null);
      setReturnReason("");
      setNotice("Your return request has been sent. Our care team will review it shortly.");
    } catch (caught) {
      setError((caught as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="account-page">
      <div className="account-banner">
        <div className="account-monogram">
          {user.fullName?.trim().charAt(0).toUpperCase() || <UserRound />}
        </div>
        <div className="min-w-0">
          <p>My account</p>
          <h1>{user.fullName || "My profile"}</h1>
        </div>
      </div>
      <div className="account-layout">
        <nav aria-label="Account sections" className="account-nav">
          {(
            [
              ["Profile", UserRound],
              ["Orders", Package],
              ["Addresses", MapPin],
            ] as const
          ).map(([name, Icon]) => (
            <button
              key={name}
              aria-current={tab === name ? "page" : undefined}
              onClick={() => setTab(name)}
            >
              {mobileSections && tab === name && (
                <motion.span
                  className="phone-section-indicator"
                  layoutId="account-section"
                  transition={{ type: "spring", stiffness: 420, damping: 33 }}
                />
              )}
              <Icon />
              {name}
            </button>
          ))}
          <button onClick={onSaved}>
            <Heart />
            Saved sarees
          </button>
        </nav>
        <div className="min-w-0">
          {error && (
            <p role="alert" className="mb-4 text-sm text-[var(--danger)]">
              {error}
            </p>
          )}
          {notice && (
            <p role="status" className="mb-4 text-sm text-[var(--primary)]">
              {notice}
            </p>
          )}
          {tab === "Profile" && (
            <section>
              <h2>Personal details</h2>
              <dl className="profile-data">
                <div>
                  <dt>Full name</dt>
                  <dd>{user.fullName || "Not provided"}</dd>
                </div>
                <div>
                  <dt>Email address</dt>
                  <dd>
                    {user.email && !user.email.endsWith("@accounts.sumitra.local")
                      ? user.email
                      : "Not provided"}
                  </dd>
                </div>
                <div>
                  <dt>Mobile number</dt>
                  <dd>{user.phone || "Not linked"}</dd>
                </div>
              </dl>
              {!user.phone && (
                <PhoneVerification
                  onVerified={(phone) => {
                    setForm((current) => ({ ...current, phone: current.phone || phone }));
                    onPhoneVerified?.(phone);
                  }}
                />
              )}
              <div className="flex flex-wrap items-center gap-6 mt-7">
                <button
                  className="under-link"
                  onClick={async () => {
                    try {
                      await onLogout();
                    } catch {
                      setError("We couldn’t sign you out. Please try again.");
                    }
                  }}
                >
                  <LogOut size={16} /> Sign out
                </button>
                {user.role === "admin" && (
                  <button className="under-link" onClick={onAdmin}>
                    Store admin <ArrowRight size={16} />
                  </button>
                )}
              </div>
            </section>
          )}
          {tab === "Addresses" && (
            <section>
              <h2>Saved addresses</h2>
              {loading ? (
                <p role="status">Loading addresses…</p>
              ) : addresses.length ? (
                addresses.map((address) => (
                  <article
                    className="surface-soft mt-4 p-4 text-[13px] leading-6 text-[#5B444A]"
                    key={address.id}
                  >
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <strong className="text-sm font-semibold text-[#27151A]">
                        {address.recipientName}
                      </strong>
                      {address.isDefault && (
                        <span className="rounded-lg bg-[#F3E4E7] px-2 py-0.5 text-[13px] font-semibold tracking-[.1em] text-[#4E0D1B]">
                          DEFAULT
                        </span>
                      )}
                    </div>
                    <p className="flex items-start gap-1.5">
                      <MapPin size={14} className="mt-1 shrink-0 text-[#4E0D1B]" />
                      <span>
                        {address.line1}
                        {address.line2 ? `, ${address.line2}` : ""}
                        <br />
                        {address.city}, {address.state} {address.postalCode}
                      </span>
                    </p>
                    <p className="mt-1 text-[#6A565B]">{address.phone}</p>
                  </article>
                ))
              ) : (
                <p className="mt-3 text-[13px] leading-6 text-[#6A565B]">
                  Add an address to prepare checkout.
                </p>
              )}
              <button
                className="under-link mt-5"
                aria-expanded={adding}
                onClick={() => setAdding(!adding)}
              >
                {adding ? "Cancel" : "+ Add address"}
              </button>
              {adding && (
                <form onSubmit={saveAddress} className="surface-soft mt-5 grid gap-3 p-4">
                  <p className="text-[13px] font-semibold text-[#4E0D1B]">Add a new address</p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {addressFields.map((item) => (
                      <label
                        key={item.key}
                        className={`grid gap-1.5 text-[13px] font-medium text-[#5B444A] ${["line1", "line2"].includes(item.key) ? "sm:col-span-2" : ""}`}
                      >
                        {item.label}
                        <input
                          className={field}
                          placeholder={item.placeholder}
                          autoComplete={item.autoComplete}
                          value={form[item.key]}
                          onChange={(event) => setForm({ ...form, [item.key]: event.target.value })}
                          required={item.required}
                        />
                      </label>
                    ))}
                  </div>
                  <motion.button {...pressMotion} disabled={busy} className={`${button} mt-1`}>
                    {busy ? "Saving…" : "Save address"}
                  </motion.button>
                </form>
              )}
            </section>
          )}
          {tab === "Orders" && (
            <section>
              <h2>Order history</h2>
              {loading ? (
                <p role="status">Loading orders…</p>
              ) : orders.length ? (
                orders.map((order) => (
                  <article key={order.id} className="surface-soft mt-4 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <strong className="order-number font-['Playfair_Display',Georgia,serif] text-lg font-medium text-[#4E0D1B]">
                          {order.orderNumber}
                        </strong>
                        <p className="mt-0.5 text-[13px] text-[#6A565B]">
                          {paymentMethodLabel(order.paymentMethod)} ·{" "}
                          {paymentStatusLabel(order.paymentStatus)}
                        </p>
                      </div>
                      <div className="text-right">
                        <strong className="numeric text-sm font-semibold text-[#27151A]">
                          {money(order.total)}
                        </strong>
                        <span className="mt-0.5 block text-[13px] font-semibold uppercase tracking-[.1em] text-[#4E0D1B]">
                          {humanize(order.status)}
                        </span>
                      </div>
                    </div>
                    {order.tracking && (
                      <p className="mt-2 rounded-lg bg-white px-3 py-2 text-[13px] text-[#5B444A]">
                        {order.courier || "Courier"} · Tracking{" "}
                        <span className="numeric">{order.tracking}</span>
                      </p>
                    )}
                    {order.items?.map((item) => {
                      const isReview = action?.orderItemId === item.id && action.kind === "review";
                      const isReturn = action?.orderItemId === item.id && action.kind === "return";
                      return (
                        <div key={item.id} className="mt-3 rounded-xl bg-white p-3.5 text-[13px]">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="flex gap-3">
                              {item.image && (
                                <img
                                  className="w-14 h-18 object-cover"
                                  src={resolveProductImage(item.image)}
                                  alt=""
                                />
                              )}
                              <div>
                                <strong className="text-[13px] font-medium text-[#27151A]">
                                  {item.productName}
                                </strong>
                                <span className="mt-0.5 block text-[#6A565B]">
                                  {item.blouseOption} · qty {item.quantity}
                                </span>
                              </div>
                            </div>
                            {item.returnStatus && (
                              <span className="rounded-lg bg-[#F3E4E7] px-2 py-1 text-[13px] font-medium capitalize text-[#4E0D1B]">
                                Return: {humanize(item.returnStatus)}
                              </span>
                            )}
                          </div>
                          <div className="mt-2.5 flex flex-wrap gap-2">
                            {!item.reviewed && (
                              <button
                                type="button"
                                className="min-h-9 rounded-lg border border-[#E6D7DA] bg-white px-3 text-[13px] font-medium text-[#4E0D1B] transition hover:border-[#C5A059]"
                                onClick={() => {
                                  setAction({
                                    orderId: order.id,
                                    orderItemId: item.id,
                                    kind: "review",
                                  });
                                  setReviewRating("5");
                                  setReviewBody("");
                                }}
                              >
                                Write a review
                              </button>
                            )}
                            {order.status === "delivered" && !item.returnStatus && (
                              <button
                                type="button"
                                className="min-h-9 rounded-lg border border-[#E6D7DA] bg-white px-3 text-[13px] font-medium text-[#4E0D1B] transition hover:border-[#C5A059]"
                                onClick={() => {
                                  setAction({
                                    orderId: order.id,
                                    orderItemId: item.id,
                                    kind: "return",
                                  });
                                  setReturnReason("");
                                }}
                              >
                                Request a return
                              </button>
                            )}
                          </div>
                          {isReview && (
                            <form
                              className="mt-3 grid gap-2.5 rounded-xl bg-[#FAF6F4] p-3.5"
                              onSubmit={(event) => {
                                event.preventDefault();
                                void submitReview(order.id, item.id);
                              }}
                            >
                              <label className="grid gap-1.5 text-[13px] font-medium text-[#5B444A]">
                                Your rating
                                <span className="flex items-center gap-2">
                                  <Star size={15} className="text-[#C5A059]" />
                                  <select
                                    className="field-control !min-h-10 !w-auto px-3 text-[13px]"
                                    value={reviewRating}
                                    onChange={(event) => setReviewRating(event.target.value)}
                                    required
                                  >
                                    {["5", "4", "3", "2", "1"].map((value) => (
                                      <option key={value} value={value}>
                                        {value} star{value === "1" ? "" : "s"}
                                      </option>
                                    ))}
                                  </select>
                                </span>
                              </label>
                              <label className="grid gap-1.5 text-[13px] font-medium text-[#5B444A]">
                                Share a short review (optional)
                                <textarea
                                  className={`${field} min-h-20 py-3`}
                                  value={reviewBody}
                                  onChange={(event) => setReviewBody(event.target.value)}
                                  placeholder="Tell us about the weave, colour and drape…"
                                />
                              </label>
                              <div className="flex flex-wrap gap-2">
                                <button
                                  type="submit"
                                  disabled={busy}
                                  className="btn-primary min-h-10 px-4 text-[13px] disabled:opacity-50"
                                >
                                  {busy ? "Publishing…" : "Publish review"}
                                </button>
                                <button
                                  type="button"
                                  className="min-h-10 rounded-xl border border-[#E6D7DA] bg-white px-4 text-[13px] font-medium text-[#6A565B]"
                                  onClick={() => setAction(null)}
                                >
                                  Cancel
                                </button>
                              </div>
                            </form>
                          )}
                          {isReturn && (
                            <form
                              className="mt-3 grid gap-2.5 rounded-xl bg-[#FAF6F4] p-3.5"
                              onSubmit={(event) => {
                                event.preventDefault();
                                void submitReturn(order.id, item.id);
                              }}
                            >
                              <label className="grid gap-1.5 text-[13px] font-medium text-[#5B444A]">
                                Why are you returning this saree?
                                <input
                                  className={field}
                                  value={returnReason}
                                  onChange={(event) => setReturnReason(event.target.value)}
                                  placeholder="Share a short reason"
                                  minLength={8}
                                  required
                                />
                              </label>
                              <div className="flex flex-wrap gap-2">
                                <button
                                  type="submit"
                                  disabled={busy}
                                  className="btn-primary min-h-10 px-4 text-[13px] disabled:opacity-50"
                                >
                                  {busy ? "Sending…" : "Send return request"}
                                </button>
                                <button
                                  type="button"
                                  className="min-h-10 rounded-xl border border-[#E6D7DA] bg-white px-4 text-[13px] font-medium text-[#6A565B]"
                                  onClick={() => setAction(null)}
                                >
                                  Cancel
                                </button>
                              </div>
                            </form>
                          )}
                        </div>
                      );
                    })}
                  </article>
                ))
              ) : (
                <div className="py-10 text-center bg-[var(--soft)]">
                  <Package className="mx-auto" size={32} strokeWidth={1.3} />
                  <p className="my-4 text-sm">You haven’t placed an order yet.</p>
                  <button className="under-link" onClick={onShop}>
                    Explore sarees <ArrowRight size={16} />
                  </button>
                </div>
              )}
            </section>
          )}
        </div>
      </div>
    </section>
  );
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
        const result = await request<{ user: User }>("/auth/otp/verify", {
          method: "POST",
          body: JSON.stringify({ phone, code, attachToAccount: true }),
        });
        onVerified(result.user.phone || phone);
        setMessage("Phone number verified and saved.");
      }
    } catch (caught) {
      setMessage((caught as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="mt-5 grid gap-3 sm:grid-cols-[1fr_auto]">
      <label className="grid gap-2 text-[13px] font-medium text-[#5B444A]">
        Verify a mobile number for delivery updates
        <input
          className={field}
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          placeholder="10-digit Indian number"
          value={number}
          onChange={(event) => setNumber(event.target.value.replace(/\D/g, "").slice(0, 10))}
          pattern="[6-9][0-9]{9}"
          required
          disabled={sent}
        />
        {sent && (
          <input
            className={field}
            aria-label="Six-digit verification code"
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="6-digit code"
            value={code}
            onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
            pattern="[0-9]{6}"
            required
          />
        )}
      </label>
      <button disabled={busy} className={`${button} self-start sm:self-end`}>
        {busy ? "Please wait…" : sent ? "Verify number" : "Send code"}
      </button>
      {message && (
        <p role="status" className="text-[13px] text-[#6A565B] sm:col-span-2">
          {message}
        </p>
      )}
    </form>
  );
}
