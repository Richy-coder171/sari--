import { useEffect, useState, type FormEvent } from "react";
import { motion } from "framer-motion";
import { Upload } from "lucide-react";
import { apiRequest as request } from "../../lib/api";
import { resolveProductImage } from "../../lib/images";
import { brand } from "../../config/brand";
import { fadeUp, pressMotion, staggerContainer } from "../../lib/motion";
import { PageFrame, field, button } from "../PageFrame";
import type { Order, Product } from "../../types";

type AdminReturn = {
  id: string;
  orderNumber: string;
  product: string;
  reason: string;
  status: string;
  paymentMethod?: string;
  refundMethod?: string;
  refund?: number;
  price?: number;
  createdAt?: string;
};

const money = (value: number) => `₹${value.toLocaleString("en-IN")}`;
const humanize = (value: string) => value.replaceAll("_", " ");
const paymentMethodLabel = (method?: string) => method === "cod" ? "Cash on Delivery" : method === "razorpay" ? "Online payment · Razorpay" : "Online payment";
const paymentStatusLabel = (status?: string) => ({ due: "Payment due", collected: "Paid on delivery", paid: "Paid", refund_pending: "Refund in progress", refunded: "Refunded" } as Record<string, string>)[status || ""] || status || "Payment due";
const nextOrderStatuses: Record<string, string[]> = {
  pending: ["cancelled"],
  placed: ["confirmed", "cancelled"],
  confirmed: ["processing", "shipped", "cancelled"],
  paid: ["processing"],
  processing: ["shipped"],
  shipped: ["delivered"],
  delivered: [],
  cancelled: [],
};

const blankForm = { id: "", name: "", image: "", price: "", category: "Kanjivaram", note: "", description: "", material: "", color: "", occasion: "", careInstructions: "", blouseDetails: "", stock: "1" };

export default function AdminPage({ onBack }: { onBack: () => void }) {
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [returns, setReturns] = useState<AdminReturn[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [form, setForm] = useState(blankForm);
  const [busy, setBusy] = useState(false);

  async function loadAll() {
    const [productResult, orderResult, returnResult] = await Promise.all([
      request<{ products: Product[] }>("/admin/products"),
      request<{ orders: Order[] }>("/admin/orders"),
      request<{ returns: AdminReturn[] }>("/admin/returns"),
    ]);
    setProducts(productResult.products);
    setOrders(orderResult.orders);
    setReturns(returnResult.returns);
  }
  useEffect(() => {
    loadAll().catch((caught: unknown) => setError(caught instanceof Error ? caught.message : "Could not load the store dashboard."));
  }, []);

  function setField(key: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await request("/admin/products", { method: "POST", body: JSON.stringify({ ...form, price: Number(form.price), stock: Number(form.stock) }) });
      setProducts((await request<{ products: Product[] }>("/admin/products")).products);
      setNotice(`Saved ${form.name || "product"} to the catalog.`);
    } catch (caught) { setError((caught as Error).message); } finally { setBusy(false); }
  }

  async function upload(file?: File) {
    if (!file) return;
    const data = new FormData();
    data.append("image", file);
    setError("");
    try {
      const result = await request<{ url: string }>("/admin/uploads", { method: "POST", body: data });
      setForm((current) => ({ ...current, image: result.url }));
      setNotice("Product image uploaded.");
    } catch (caught) { setError((caught as Error).message); }
  }

  async function updateOrder(order: Order, status: string) {
    if (status === order.status) return;
    let courier = order.courier || "";
    let tracking = order.tracking || "";
    if (status === "shipped") {
      const enteredCourier = window.prompt("Courier name", courier);
      if (enteredCourier === null) return;
      courier = enteredCourier.trim();
      const enteredTracking = window.prompt("Tracking number", tracking);
      if (enteredTracking === null) return;
      tracking = enteredTracking.trim();
    }
    setError("");
    setNotice("");
    try {
      await request(`/admin/orders/${order.id}`, { method: "PATCH", body: JSON.stringify({ status, courier, tracking }) });
      setOrders((await request<{ orders: Order[] }>("/admin/orders")).orders);
      setNotice(`${order.orderNumber} is now ${humanize(status)}.`);
    } catch (caught) { setError((caught as Error).message); }
  }

  async function collectPayment(order: Order) {
    setError("");
    setNotice("");
    try {
      await request(`/admin/orders/${order.id}`, { method: "PATCH", body: JSON.stringify({ paymentStatus: "collected" }) });
      setOrders((await request<{ orders: Order[] }>("/admin/orders")).orders);
      setNotice(`Cash on Delivery payment marked collected for ${order.orderNumber}.`);
    } catch (caught) { setError((caught as Error).message); }
  }

  async function refuseDelivery(order: Order) {
    if (!window.confirm(`Confirm that the refused parcel for ${order.orderNumber} has returned to the shop? Stock will be restored.`)) return;
    setError("");
    setNotice("");
    try {
      await request(`/admin/orders/${order.id}`, { method: "PATCH", body: JSON.stringify({ action: "delivery_refused", confirmed: true }) });
      setOrders((await request<{ orders: Order[] }>("/admin/orders")).orders);
      setNotice(`Returned parcel confirmed for ${order.orderNumber}. Stock has been restored.`);
    } catch (caught) { setError((caught as Error).message); }
  }

  async function returnAction(id: string, action: string) {
    setError("");
    setNotice("");
    try {
      await request(`/admin/returns/${id}`, { method: "PATCH", body: JSON.stringify({ action }) });
      setReturns((await request<{ returns: AdminReturn[] }>("/admin/returns")).returns);
      setNotice(action === "refund" ? "Refund recorded." : `Return marked ${humanize(action)}.`);
    } catch (caught) { setError((caught as Error).message); }
  }

  function editProduct(product: Product) {
    setForm({
      id: product.id,
      name: product.name,
      image: product.image,
      price: String(product.price),
      category: product.category,
      note: product.note,
      description: product.description || "",
      material: product.material || "",
      color: product.color || "",
      occasion: product.occasion || "",
      careInstructions: product.careInstructions || "",
      blouseDetails: product.blouseDetails || "",
      stock: String(product.stock ?? 0),
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const summary = [
    ["Products listed", products.length],
    ["Orders", orders.length],
    ["Open returns", returns.filter((item) => !["refunded", "rejected"].includes(item.status)).length],
  ] as const;

  return <PageFrame title="Store operations" eyebrow={`${brand.wordmark} · STORE ADMIN`} onBack={onBack}>
    <p className="mt-3 max-w-2xl text-sm leading-6 text-[#6A565B]">Manage the Sumitra Collection catalog, product details, order dispatch and customer returns. Changes appear on the storefront immediately.</p>
    <motion.div variants={staggerContainer} initial="hidden" animate="show" className="mt-6">
      <motion.div variants={fadeUp} className="grid gap-3 sm:grid-cols-3">
        {summary.map(([label, value]) => <div key={label} className="surface-card px-5 py-4"><span className="text-[13px] font-semibold uppercase tracking-[.07em] text-[#6A565B]">{label}</span><strong className="numeric mt-1 block font-['Playfair_Display',Georgia,serif] text-3xl font-normal text-[#4E0D1B]">{value}</strong></div>)}
      </motion.div>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1.04fr)_minmax(0,.96fr)]">
        <motion.form variants={fadeUp} onSubmit={save} className="grid gap-3 surface-card p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div><span className="text-[13px] font-semibold tracking-[.08em] text-[#6A565B]">CATALOG</span><h2 className="mt-1 font-['Playfair_Display',Georgia,serif] text-2xl font-normal text-[#4E0D1B]">{form.id ? "Edit a saree" : "Add a new saree"}</h2></div>
            {form.id && <button type="button" onClick={() => setForm(blankForm)} className="min-h-9 rounded-xl border border-[#E6D7DA] px-3 text-[13px] text-[#6A565B] transition hover:border-[#C5A059]">New product</button>}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1.5 text-[13px] font-medium text-[#5B444A]">Product ID<input className={field} value={form.id} onChange={(event) => setField("id", event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))} placeholder="e.g. kanjivaram-royal-blue" required /></label>
            <label className="grid gap-1.5 text-[13px] font-medium text-[#5B444A]">Saree name<input className={field} value={form.name} onChange={(event) => setField("name", event.target.value)} placeholder="e.g. Royal Blue Kanjivaram" required /></label>
            <label className="grid gap-1.5 text-[13px] font-medium text-[#5B444A]">Category<input className={field} value={form.category} onChange={(event) => setField("category", event.target.value)} placeholder="Kanjivaram, Banarasi…" required /></label>
            <label className="grid gap-1.5 text-[13px] font-medium text-[#5B444A]">Price (₹)<input className={field} type="number" min="1" step="1" value={form.price} onChange={(event) => setField("price", event.target.value)} placeholder="18500" required /></label>
            <label className="grid gap-1.5 text-[13px] font-medium text-[#5B444A]">Stock available<input className={field} type="number" min="0" step="1" value={form.stock} onChange={(event) => setField("stock", event.target.value)} required /></label>
            <label className="grid gap-1.5 text-[13px] font-medium text-[#5B444A]">Occasion<input className={field} value={form.occasion} onChange={(event) => setField("occasion", event.target.value)} placeholder="Wedding & Bridal, Festive Wear…" /></label>
            <label className="grid gap-1.5 text-[13px] font-medium text-[#5B444A]">Fabric / material<input className={field} value={form.material} onChange={(event) => setField("material", event.target.value)} placeholder="Pure Kanjivaram silk" /></label>
            <label className="grid gap-1.5 text-[13px] font-medium text-[#5B444A]">Colour<input className={field} value={form.color} onChange={(event) => setField("color", event.target.value)} placeholder="Deep maroon" /></label>
          </div>
          <label className="grid gap-1.5 text-[13px] font-medium text-[#5B444A]">Short note<input className={field} value={form.note} onChange={(event) => setField("note", event.target.value)} placeholder="Pure silk · Handwoven zari" /></label>
          <label className="grid gap-1.5 text-[13px] font-medium text-[#5B444A]">Description<textarea className={`${field} min-h-24 py-3`} value={form.description} onChange={(event) => setField("description", event.target.value)} placeholder="Tell the story of this weave…" /></label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1.5 text-[13px] font-medium text-[#5B444A]">Blouse piece details<textarea className={`${field} min-h-24 py-3`} value={form.blouseDetails} onChange={(event) => setField("blouseDetails", event.target.value)} placeholder="Unstitched blouse piece included…" /></label>
            <label className="grid gap-1.5 text-[13px] font-medium text-[#5B444A]">Care instructions<textarea className={`${field} min-h-24 py-3`} value={form.careInstructions} onChange={(event) => setField("careInstructions", event.target.value)} placeholder="Dry clean only…" /></label>
          </div>

          <div className="grid gap-2.5 surface-soft p-4">
            <label className="grid gap-1.5 text-[13px] font-medium text-[#5B444A]">Product photo
              <span className="flex flex-wrap items-center gap-2">
                <span className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border border-[#E6D7DA] bg-white px-3 text-[13px] font-medium text-[#4E0D1B] transition hover:border-[#C5A059]"><Upload size={15} /> Upload image<input className="sr-only" type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={(event) => void upload(event.target.files?.[0])} /></span>
                <span className="text-[13px] text-[#6A565B]">JPEG, PNG, WebP or AVIF</span>
              </span>
            </label>
            <label className="grid gap-1.5 text-[13px] font-medium text-[#5B444A]">Or paste an image path or URL<input className={field} value={form.image} onChange={(event) => setField("image", event.target.value)} placeholder="/sumitra/maroon.webp or https://…" required /></label>
            {form.image && <img className="h-44 w-33 rounded-xl object-cover" src={resolveProductImage(form.image)} alt="Saree preview" />}
          </div>

          <motion.button {...pressMotion} disabled={busy} className={button}>{busy ? "Saving…" : "Save product and stock"}</motion.button>

          <div className="mt-4">
            <h3 className="text-[13px] font-semibold uppercase tracking-[.06em] text-[#6A565B]">Current catalog</h3>
            <div className="mt-2 grid gap-2">
              {products.map((product) => <div key={product.id} className={`flex items-center gap-3 rounded-xl p-2.5 text-[13px] transition ${form.id === product.id ? "bg-[#F3E4E7]" : "bg-[#FAF6F4]"}`}>
                <img className="h-14 w-11 shrink-0 rounded-lg object-cover" src={resolveProductImage(product.image)} alt="" />
                <button type="button" className="min-w-0 flex-1 text-left" onClick={() => editProduct(product)}>
                  <span className="block truncate font-medium text-[#27151A]">{product.name}</span>
                  <span className="mt-0.5 block text-[13px] text-[#6A565B]">{money(product.price)} · {product.category} · stock {product.stock ?? 0}{product.visible === false ? " · Hidden" : ""}</span>
                </button>
                <button type="button" className="min-h-9 shrink-0 rounded-lg border border-[#E6D7DA] bg-white px-2.5 text-[13px] font-medium text-[#4E0D1B] transition hover:border-[#C5A059]" onClick={async () => { try { await request(`/admin/products/${product.id}`, { method: "PATCH", body: JSON.stringify({ visible: !product.visible }) }); setProducts((await request<{ products: Product[] }>("/admin/products")).products); } catch (caught) { setError((caught as Error).message); } }}>{product.visible ? "Hide" : "Show"}</button>
              </div>)}
            </div>
          </div>
        </motion.form>

        <div className="grid gap-6">
          <motion.section variants={fadeUp} className="surface-card p-5 sm:p-6">
            <span className="text-[13px] font-semibold tracking-[.08em] text-[#6A565B]">FULFILMENT</span>
            <h2 className="mt-1 font-['Playfair_Display',Georgia,serif] text-2xl font-normal text-[#4E0D1B]">Orders</h2>
            {orders.length ? orders.map((order) => {
              const allowed = nextOrderStatuses[order.status] || [];
              const address = order.address;
              const fullAddress = [address?.line1, address?.line2, address?.city, address?.state, address?.postalCode].filter(Boolean).join(", ");
              return <article key={order.id} className="surface-soft mt-3 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div><strong className="order-number font-['Playfair_Display',Georgia,serif] text-base font-medium text-[#4E0D1B]">{order.orderNumber}</strong><p className="mt-0.5 text-[13px] font-medium text-[#27151A]">{order.customerName || "Customer"}</p><p className="text-[13px] text-[#6A565B]">{[order.phone, order.email].filter(Boolean).join(" · ")}</p></div>
                  <strong className="numeric text-sm font-semibold text-[#27151A]">{money(order.total)}</strong>
                </div>
                {fullAddress && <p className="mt-2 text-[13px] leading-5 text-[#5B444A]">Delivery address: {fullAddress}</p>}
                {order.items?.length ? <div className="mt-3 grid gap-2">{order.items.map((item) => <div key={item.id} className="flex items-center gap-3 rounded-lg bg-white p-2.5">
                  <img className="h-14 w-11 shrink-0 rounded-md object-cover" src={resolveProductImage(item.image)} alt="" />
                  <p className="min-w-0 flex-1 text-[13px] text-[#27151A]"><strong className="block font-medium">{item.productName}</strong><span className="text-[#6A565B]">Qty {item.quantity} · {item.blouseOption}</span></p>
                </div>)}</div> : null}
                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-[#6A565B]">
                  <span>Delivery: <strong className="numeric font-medium text-[#27151A]">{money(order.deliveryFee || 0)}</strong></span>
                  <span>Discount: <strong className="numeric font-medium text-[#27151A]">{money(order.discount || 0)}</strong></span>
                  <span>Total: <strong className="numeric font-semibold text-[#27151A]">{money(order.total)}</strong></span>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <select className="field-control !min-h-9 !w-auto px-2.5 text-[13px] font-medium text-[#27151A]" value={order.status} onChange={(event) => void updateOrder(order, event.target.value)} aria-label={`Status for ${order.orderNumber}`}>
                    {[order.status, ...allowed].map((status) => <option key={status} value={status}>{humanize(status).replace(/^\w/, (letter) => letter.toUpperCase())}</option>)}
                  </select>
                  <span className={`rounded-lg px-2 py-1 text-[13px] font-medium ${order.paymentStatus === "paid" || order.paymentStatus === "collected" ? "bg-[#F3E9D7] text-[#6B521F]" : "bg-[#F3E4E7] text-[#4E0D1B]"}`}>{paymentMethodLabel(order.paymentMethod)} · {paymentStatusLabel(order.paymentStatus)}</span>
                  {order.paymentMethod === "cod" && order.status === "delivered" && order.paymentStatus === "due" && <button type="button" className="min-h-9 rounded-lg border border-[#E6D7DA] bg-white px-3 text-[13px] font-medium text-[#4E0D1B] transition hover:border-[#C5A059]" onClick={() => void collectPayment(order)}>Mark collected</button>}
                  {order.paymentMethod === "cod" && order.status === "shipped" && !order.deliveryRefusedAt && <button type="button" className="min-h-9 rounded-lg border border-[#E6D7DA] bg-white px-3 text-[13px] font-medium text-[#4E0D1B] transition hover:border-[#C5A059]" onClick={() => void refuseDelivery(order)}>Delivery refused</button>}
                </div>
                {order.tracking && <p className="mt-2 rounded-lg bg-white px-3 py-2 text-[13px] text-[#5B444A]">{order.courier || "Courier"} · Tracking <span className="numeric">{order.tracking}</span></p>}
              </article>;
            }) : <p className="mt-3 text-[13px] leading-6 text-[#6A565B]">No orders yet.</p>}
          </motion.section>

          <motion.section variants={fadeUp} className="surface-card p-5 sm:p-6">
            <span className="text-[13px] font-semibold tracking-[.08em] text-[#6A565B]">AFTERCARE</span>
            <h2 className="mt-1 font-['Playfair_Display',Georgia,serif] text-2xl font-normal text-[#4E0D1B]">Returns and refunds</h2>
            {returns.length ? returns.map((item) => <article key={item.id} className="surface-soft mt-3 p-4">
              <div className="flex flex-wrap items-start justify-between gap-2"><strong className="text-[13px] font-semibold text-[#27151A]">{item.orderNumber} · {item.product}</strong><span className="rounded-lg bg-[#F3E4E7] px-2 py-1 text-[13px] font-medium text-[#4E0D1B]">{humanize(item.status)}</span></div>
              <p className="mt-1.5 text-[13px] leading-5 text-[#6A565B]">{item.reason}</p>
              <p className="mt-1 text-[13px] text-[#6A565B]">{paymentMethodLabel(item.paymentMethod)}{item.refund ? ` · Refund ${money(item.refund)}` : ""}{item.price ? ` · Item ${money(item.price)}` : ""}</p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {item.status === "requested" && <><button type="button" className="min-h-9 rounded-lg border border-[#E6D7DA] bg-white px-3 text-[13px] font-medium text-[#4E0D1B] transition hover:border-[#C5A059]" onClick={() => void returnAction(item.id, "approved")}>Approve</button><button type="button" className="min-h-9 rounded-lg border border-[#E6D7DA] bg-white px-3 text-[13px] font-medium text-[#6A565B] transition hover:border-[#C5A059]" onClick={() => void returnAction(item.id, "rejected")}>Reject</button></>}
                {item.status === "approved" && <>
                  <button type="button" className="min-h-9 rounded-lg border border-[#E6D7DA] bg-white px-3 text-[13px] font-medium text-[#4E0D1B] transition hover:border-[#C5A059]" onClick={() => void returnAction(item.id, "received")}>Mark received</button>
                  {item.paymentMethod !== "cod" && <button type="button" className="min-h-9 rounded-lg bg-[#4E0D1B] px-3 text-[13px] font-medium text-white transition hover:bg-[#3A0914]" onClick={() => void returnAction(item.id, "refund")}>Issue refund</button>}
                </>}
                {item.status === "received" && <button type="button" className="min-h-9 rounded-lg bg-[#4E0D1B] px-3 text-[13px] font-medium text-white transition hover:bg-[#3A0914]" onClick={() => void returnAction(item.id, "refund")}>{item.paymentMethod === "cod" ? "Record manual refund" : "Issue refund"}</button>}
                {item.status === "refund_pending" && <span className="text-[13px] text-[#6A565B]">Refund is being processed by the payment partner.</span>}
              </div>
            </article>) : <p className="mt-3 text-[13px] leading-6 text-[#6A565B]">No return requests yet.</p>}
          </motion.section>
        </div>
      </div>

      {notice && <motion.p variants={fadeUp} role="status" className="mt-4 rounded-xl bg-[#F3E4E7] px-4 py-3 text-[13px] leading-6 text-[#4E0D1B]">{notice}</motion.p>}
      {error && <motion.p variants={fadeUp} role="alert" className="mt-4 rounded-xl bg-[#4E0D1B]/5 px-4 py-3 text-[13px] leading-6 text-[#8C1D2F]">{error}</motion.p>}
      <p className="sr-only">{products.length} products listed</p>
    </motion.div>
  </PageFrame>;
}
