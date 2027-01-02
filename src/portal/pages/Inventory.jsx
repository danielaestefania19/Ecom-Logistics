import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../../lib/supabaseClient";
import { useAuth } from "../AuthContext";
import { useT } from "../i18n";
import { estimateMonth, PACKAGING } from "../lib/estimate";
import { dayRange, dayTotals } from "../lib/dayOrders";
import { fulfillmentCode, isoDay, orderCode, orderUnits, subscribeToChanges } from "../lib/orders";
import OpsOrders from "../components/OpsOrders";
import { useThreePlClients } from "../lib/useThreePlClients";
import { btnPrimary, btnSecondary, Card, ClientPicker, ErrorBanner, Field, FulfillmentBadge, inputCls, PageHeader, Spinner, StageBadge } from "../components/ui";

// At or below this many units, the warehouse sees a product as low.
const LOW_STOCK = 10;

// Clients never get the shelf location.
const CLIENT_LEVELS = "product_id, client_id, sku, name, barcode, packaging, fragile, active, on_hand, reserved";

const monthStart = () => {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), 1).toISOString();
};

function StorageCard({ client, isStaff, onSaved }) {
  const { t, fmtMoney } = useT();
  const [counts, setCounts] = useState({ bins: 0, shelves: 0, pallets: 0 });
  const [shipped, setShipped] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    setCounts({ bins: client.storage_bins ?? 0, shelves: client.storage_shelves ?? 0, pallets: client.storage_pallets ?? 0 });
    supabase
      .from("fulfillment_orders")
      .select("packaging")
      .eq("client_id", client.id)
      .eq("status", "shipped")
      .gte("shipped_at", monthStart())
      .then(({ data }) => setShipped((data ?? []).map((r) => r.packaging)));
  }, [client]);

  const est = estimateMonth({ shippedPackagings: shipped, ...counts });

  const save = async () => {
    setBusy(true);
    setError(null);
    const { error: err } = await supabase.rpc("set_client_storage", {
      p_client: client.id,
      p_bins: Number(counts.bins) || 0,
      p_shelves: Number(counts.shelves) || 0,
      p_pallets: Number(counts.pallets) || 0,
    });
    setBusy(false);
    if (err) setError(err.message);
    else onSaved();
  };

  return (
    <Card title={t("inventory.storageTitle")}>
      <div className="grid grid-cols-3 gap-3">
        {["bins", "shelves", "pallets"].map((k) => (
          <Field key={k} label={t(`inventory.storage.${k}`)}>
            {isStaff ? (
              <input
                type="number"
                min="0"
                inputMode="numeric"
                className={inputCls}
                value={counts[k]}
                onChange={(e) => setCounts((c) => ({ ...c, [k]: e.target.value }))}
              />
            ) : (
              <p className="text-lg font-bold text-primary">{counts[k]}</p>
            )}
          </Field>
        ))}
      </div>
      {isStaff && (
        <button type="button" onClick={save} disabled={busy} className={`${btnSecondary} mt-3`}>
          {busy ? t("common.saving") : t("common.save")}
        </button>
      )}
      {error && <div className="mt-3"><ErrorBanner message={error} /></div>}

      <div className="mt-5 border-t border-gray-100 pt-4 space-y-1.5 text-sm">
        <p className="text-[11px] font-bold uppercase tracking-wide text-gray-400 mb-2">{t("inventory.monthEstimate")}</p>
        {est.lines.length === 0 && <p className="text-gray-400">{t("inventory.monthEmpty")}</p>}
        {est.lines.map((l) => (
          <div key={l.key} className="flex justify-between gap-3">
            <span className="text-gray-600">
              {t(`estimate.line.${l.key}`)} <span className="text-gray-400">× {l.qty}</span>
            </span>
            <span className="font-medium text-primary">{fmtMoney(l.total)}</span>
          </div>
        ))}
        {est.lines.length > 0 && (
          <div className="flex justify-between border-t border-gray-100 pt-2 font-bold text-primary">
            <span>{t("estimate.total")}</span>
            <span>{fmtMoney(est.total)}</span>
          </div>
        )}
        <p className="text-[11px] text-gray-400 pt-1">{t("inventory.monthDisclaimer")}</p>
      </div>
    </Card>
  );
}

function Movements({ productId }) {
  const { t, fmtDateTime } = useT();
  const [rows, setRows] = useState(null);

  useEffect(() => {
    supabase
      .from("inventory_movements")
      .select("id, qty, kind, note, created_at, orders(order_number), fulfillment_orders(number)")
      .eq("product_id", productId)
      .order("created_at", { ascending: false })
      .limit(25)
      .then(({ data }) => setRows(data ?? []));
  }, [productId]);

  if (!rows) return <p className="text-xs text-gray-400 py-2">…</p>;
  if (!rows.length) return <p className="text-xs text-gray-400 py-2">{t("inventory.noMovements")}</p>;
  return (
    <ul className="py-2 space-y-1">
      {rows.map((m) => (
        <li key={m.id} className="text-xs text-gray-600 flex flex-wrap gap-x-2">
          <span className={`font-bold w-12 text-right ${m.qty > 0 ? "text-green-700" : "text-red-600"}`}>{m.qty > 0 ? `+${m.qty}` : m.qty}</span>
          <span>{t(`inventory.kind.${m.kind}`)}</span>
          {m.orders && <span className="text-gray-400">#{m.orders.order_number}</span>}
          {m.fulfillment_orders && <span className="text-gray-400">#{m.fulfillment_orders.number}</span>}
          {m.note && <span className="text-gray-500">— {m.note}</span>}
          <span className="text-gray-400 ml-auto">{fmtDateTime(m.created_at)}</span>
        </li>
      ))}
    </ul>
  );
}

function StaffTools({ product, onDone }) {
  const { t } = useT();
  const [mode, setMode] = useState(null);
  const [adj, setAdj] = useState({ qty: "", kind: "adjustment", note: "" });
  const [edit, setEdit] = useState({
    name: product.name ?? "",
    barcode: product.barcode ?? "",
    location: product.location ?? "",
    packaging: product.packaging,
    fragile: product.fragile,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const run = async (fn) => {
    setBusy(true);
    setError(null);
    const { error: err } = await fn();
    setBusy(false);
    if (err) return setError(err.message);
    setMode(null);
    onDone();
  };

  const saveAdjust = (e) => {
    e.preventDefault();
    run(() =>
      supabase.rpc("adjust_inventory", { p_product: product.product_id, p_qty: Number(adj.qty), p_kind: adj.kind, p_note: adj.note })
    );
  };

  const saveEdit = (e) => {
    e.preventDefault();
    run(() =>
      supabase
        .from("products")
        .update({
          name: edit.name.trim() || null,
          barcode: edit.barcode.trim() || null,
          location: edit.location.trim() || null,
          packaging: edit.packaging,
          fragile: edit.fragile,
        })
        .eq("id", product.product_id)
    );
  };

  return (
    <div className="py-2">
      <div className="flex gap-2">
        <button type="button" className="text-xs font-semibold text-third" onClick={() => setMode(mode === "adjust" ? null : "adjust")}>
          {t("inventory.adjust")}
        </button>
        <span className="text-gray-300">·</span>
        <button type="button" className="text-xs font-semibold text-third" onClick={() => setMode(mode === "edit" ? null : "edit")}>
          {t("inventory.editProduct")}
        </button>
      </div>

      {mode === "adjust" && (
        <form onSubmit={saveAdjust} className="grid grid-cols-1 sm:grid-cols-4 gap-2 mt-3 items-end">
          <Field label={t("inventory.adjustQty")} hint={t("inventory.adjustQtyHint")}>
            <input className={inputCls} type="number" required value={adj.qty} onChange={(e) => setAdj((a) => ({ ...a, qty: e.target.value }))} />
          </Field>
          <Field label={t("inventory.adjustKind")}>
            <select className={inputCls} value={adj.kind} onChange={(e) => setAdj((a) => ({ ...a, kind: e.target.value }))}>
              {["adjustment", "damage", "return"].map((k) => (
                <option key={k} value={k}>{t(`inventory.kind.${k}`)}</option>
              ))}
            </select>
          </Field>
          <Field label={t("inventory.adjustReason")}>
            <input className={inputCls} required value={adj.note} onChange={(e) => setAdj((a) => ({ ...a, note: e.target.value }))} />
          </Field>
          <button type="submit" disabled={busy || !Number(adj.qty)} className={btnPrimary}>{t("common.save")}</button>
        </form>
      )}

      {mode === "edit" && (
        <form onSubmit={saveEdit} className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-3 items-end">
          <Field label={t("item.productName")}>
            <input className={inputCls} value={edit.name} onChange={(e) => setEdit((x) => ({ ...x, name: e.target.value }))} />
          </Field>
          <Field label={t("inventory.barcode")}>
            <input className={inputCls} value={edit.barcode} onChange={(e) => setEdit((x) => ({ ...x, barcode: e.target.value }))} />
          </Field>
          <Field label={t("inventory.location")}>
            <input className={inputCls} value={edit.location} onChange={(e) => setEdit((x) => ({ ...x, location: e.target.value }))} placeholder="A-03-2" />
          </Field>
          <Field label={t("fulfillment.packaging")}>
            <select className={inputCls} value={edit.packaging} onChange={(e) => setEdit((x) => ({ ...x, packaging: e.target.value }))}>
              {PACKAGING.map((p) => <option key={p} value={p}>{t(`packaging.${p}`)}</option>)}
            </select>
          </Field>
          <label className="flex items-center gap-2 text-sm text-gray-600 py-2.5">
            <input type="checkbox" className="accent-third" checked={edit.fragile} onChange={(e) => setEdit((x) => ({ ...x, fragile: e.target.checked }))} />
            {t("inventory.fragile")}
          </label>
          <button type="submit" disabled={busy} className={btnPrimary}>{t("common.save")}</button>
        </form>
      )}
      {error && <div className="mt-2"><ErrorBanner message={error} /></div>}
    </div>
  );
}

// The day's orders with what each one takes, so the owner sees what is selling.
function DayOrders({ orders }) {
  const { t } = useT();
  if (!orders.length) return <p className="text-sm text-gray-400">{t("inventory.noDayOrders")}</p>;
  return (
    <ul className="divide-y divide-gray-100">
      {orders.map((o) => (
        <li key={o.id}>
          <Link to={`/portal/fulfillment/${o.id}`} className="flex flex-wrap items-center justify-between gap-3 py-3 hover:bg-gray-50 -mx-2 px-2 rounded-lg">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-primary">
                {fulfillmentCode(o)}
                <span className="font-normal text-gray-500">
                  {` · ${t(`channel.${o.channel}`)}${o.external_ref ? ` ${o.external_ref}` : ""}`}
                </span>
              </p>
              <p className="text-xs text-gray-500 mt-0.5">
                {o.fulfillment_lines.map((l) => `${l.qty} × ${l.products?.name || l.products?.sku}`).join(", ")}
              </p>
            </div>
            <FulfillmentBadge status={o.status} />
          </Link>
        </li>
      ))}
    </ul>
  );
}

// What the client has sent us for stock, newest first, with how far along each shipment is.
function SentInventory({ orders }) {
  const { t, fmtDate } = useT();
  if (!orders.length) return <p className="text-sm text-gray-400">{t("inventory.sentEmpty")}</p>;
  return (
    <ul className="divide-y divide-gray-100">
      {orders.map((o) => (
        <li key={o.id}>
          <Link to={`/portal/orders/${o.id}`} className="flex flex-wrap items-center justify-between gap-3 py-3 hover:bg-gray-50 -mx-2 px-2 rounded-lg">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-primary">{orderCode(o)}</p>
              <p className="text-xs text-gray-500 mt-0.5">{t("orders.units", { n: orderUnits(o) })} · {t("orders.createdOn", { date: fmtDate(o.created_at) })}</p>
            </div>
            <StageBadge stage={o.stage} type="3pl" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

// The warehouse's main screen: what each product is, where it is and how many there are. Units on
// orders are already taken off, so the number drops as soon as an order comes in.
function LiveStock({ levels, companies, query, onQuery, onChanged }) {
  const { t } = useT();
  const [open, setOpen] = useState(null);
  return (
    <Card
      title={t("inventory.stockTitle", { n: levels.length })}
      action={<input className={`${inputCls} max-w-[14rem] py-1.5`} value={query} onChange={(e) => onQuery(e.target.value)} placeholder={t("inventory.search")} />}
    >
      {levels.length === 0 ? (
        <p className="text-sm text-gray-400">{t("inventory.empty")}</p>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-[11px] uppercase tracking-wide text-gray-400">
              <th className="py-2 pr-3 font-semibold">{t("item.asin")}</th>
              <th className="py-2 pr-3 font-semibold">{t("inventory.location")}</th>
              <th className="py-2 font-semibold text-right">{t("inventory.onHand")}</th>
            </tr>
          </thead>
          <tbody>
            {levels.map((l) => {
              const left = l.on_hand - l.reserved;
              const low = left <= LOW_STOCK;
              return (
                <Fragment key={l.product_id}>
                  <tr onClick={() => setOpen(open === l.product_id ? null : l.product_id)} className="border-t border-gray-100 cursor-pointer hover:bg-gray-50">
                    <td className="py-4 pr-3">
                      <p className="font-semibold text-primary break-all">{l.sku}</p>
                      <p className="text-xs text-gray-500">{[companies[l.client_id], l.name].filter(Boolean).join(" · ")}</p>
                    </td>
                    <td className="py-4 pr-3 font-mono text-primary">{l.location || "—"}</td>
                    <td className={`py-4 text-right text-xl font-bold ${low ? "text-red-600" : "text-primary"}`}>
                      {left}
                      {low && <span className="block text-xs font-semibold">{t(left <= 0 ? "inventory.ops.out" : "inventory.ops.low")}</span>}
                    </td>
                  </tr>
                  {open === l.product_id && (
                    <tr className="bg-gray-50/60">
                      <td colSpan={3} className="px-3 py-2">
                        <p className="text-sm text-gray-700 pt-1">{t("inventory.ops.breakdown", { shelf: l.on_hand, orders: l.reserved, left })}</p>
                        <StaffTools product={l} onDone={onChanged} />
                        <Movements productId={l.product_id} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      )}
      <p className="text-xs text-gray-500 mt-3">{t("inventory.ops.howItWorks")}</p>
    </Card>
  );
}

const Inventory = () => {
  const { t } = useT();
  const { user, role } = useAuth();
  const isStaff = role === "staff" || role === "admin";
  const staffClients = useThreePlClients(isStaff);

  const [clientId, setClientId] = useState("");
  const [client, setClient] = useState(null);
  const [levels, setLevels] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(null);
  const [tab, setTab] = useState("stock");
  const [day, setDay] = useState(() => isoDay(new Date()));
  const [dayOrders, setDayOrders] = useState([]);
  const [sent, setSent] = useState([]);

  // Staff see every client together until they choose one.
  const activeClientId = isStaff ? clientId : user?.id;
  const everyone = isStaff && !clientId;
  const isToday = day === isoDay(new Date());
  const companies = Object.fromEntries(staffClients.map((c) => [c.id, c.company || c.full_name || c.email]));

  const load = useCallback(async () => {
    if (!activeClientId && !isStaff) return;
    setError(null);
    const [from, to] = dayRange(day).map((d) => d.toISOString());
    const mine = (q) => (activeClientId ? q.eq("client_id", activeClientId) : q);
    const [lv, fo, cl, inb] = await Promise.all([
      mine(supabase.from("inventory_levels").select(isStaff ? "*" : CLIENT_LEVELS)).order("sku"),
      mine(
        supabase
          .from("fulfillment_orders")
          .select(`id, number, status, channel, external_ref, created_at, shipped_at, ship_by, clients(company), fulfillment_lines(qty, product_id, products(sku, name${isStaff ? ", location" : ""}))`)
          .or(`and(created_at.gte.${from},created_at.lt.${to}),and(shipped_at.gte.${from},shipped_at.lt.${to})${isStaff ? ",status.in.(pending,on_hold,picking,packed)" : ""}`)
          .neq("status", "cancelled")
      ).order("created_at", { ascending: false }),
      activeClientId
        ? supabase.from("clients").select("id, company, storage_bins, storage_shelves, storage_pallets").eq("id", activeClientId).single()
        : { data: null },
      isStaff
        ? { data: [] }
        : mine(supabase.from("orders").select("id, order_number, stage, created_at, order_items(expected_qty)")).eq("type", "3pl").order("created_at", { ascending: false }).limit(50),
    ]);
    const err = lv.error ?? fo.error ?? inb.error;
    if (err) setError(err.message);
    else {
      setLevels(lv.data ?? []);
      setDayOrders(fo.data ?? []);
      setSent(inb.data ?? []);
    }
    setClient(cl.data ?? null);
    setLoading(false);
  }, [activeClientId, isStaff, day]);

  useEffect(() => {
    load();
    return subscribeToChanges(`inventory-${activeClientId}`, [{ table: "inventory_movements" }, { table: "fulfillment_orders" }, { table: "orders" }], load);
  }, [load, activeClientId]);

  const today = useMemo(() => dayTotals(dayOrders, day), [dayOrders, day]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = levels.filter((l) => l.active);
    if (!q) return list;
    return list.filter((l) => [l.sku, l.name, l.barcode, l.location].some((v) => (v ?? "").toLowerCase().includes(q)));
  }, [levels, query]);

  const totals = shown.reduce((a, l) => ({ on: a.on + l.on_hand, res: a.res + l.reserved }), { on: 0, res: 0 });

  return (
    <div className="max-w-6xl">
      <PageHeader
        title={t("inventory.title")}
        subtitle={t(isStaff ? "inventory.ops.subtitle" : "inventory.subtitle")}
        action={
          isStaff ? (
            <ClientPicker clients={staffClients} value={clientId} onChange={setClientId} allowAll />
          ) : (
            <Link to="/portal/inventory/send" className={btnPrimary}>+ {t("fulfillment.client.sendInventory")}</Link>
          )
        }
      />

      {loading && <Spinner />}
      {error && <ErrorBanner message={error} onRetry={load} />}

      {!loading && isStaff && (
        <div className="space-y-6">
          <div className="flex gap-2">
            {["stock", "orders"].map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={tab === k}
                onClick={() => setTab(k)}
                className={`text-sm font-semibold px-4 py-1.5 rounded-full transition ${tab === k ? "bg-primary text-white" : "bg-white border border-gray-200 text-gray-600"}`}
              >
                {t(`inventory.ops.tab.${k}`)}
              </button>
            ))}
          </div>
          {tab === "orders" ? (
            <OpsOrders orders={dayOrders} day={day} onDay={setDay} showClient={everyone} />
          ) : (
            <>
              <LiveStock levels={shown} companies={everyone ? companies : {}} query={query} onQuery={setQuery} onChanged={load} />
              {client && <StorageCard client={client} isStaff onSaved={load} />}
            </>
          )}
        </div>
      )}

      {!loading && !isStaff && (
        <div className="space-y-6">
          <label className="flex flex-wrap items-center gap-3 text-sm font-semibold text-primary">
            {t("inventory.day")}
            <input type="date" className={`${inputCls} !w-auto`} value={day} max={isoDay(new Date())} onChange={(e) => e.target.value && setDay(e.target.value)} />
          </label>
            <Card
              title={t("inventory.stockTitle", { n: shown.length })}
              action={<input className={`${inputCls} max-w-[14rem] py-1.5`} value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("inventory.searchClient")} />}
            >
              {shown.length === 0 ? (
                <p className="text-sm text-gray-400">{t("inventory.empty")}</p>
              ) : (
                <div className="overflow-x-auto -mx-5 px-5">
                  <table className="w-full text-sm min-w-[600px]">
                    <thead>
                      <tr className="text-left text-[11px] uppercase tracking-wide text-gray-400">
                        <th className="py-2 pr-3 font-semibold">{t("item.asin")}</th>
                        <th className="py-2 pr-3 font-semibold text-right">{t(isToday ? "inventory.todayOrdersCol" : "inventory.dayOrdersCol")}</th>
                        <th className="py-2 pr-3 font-semibold text-right">{t(isToday ? "inventory.todayShippedCol" : "inventory.dayShippedCol")}</th>
                        <th className="py-2 pr-3 font-semibold text-right">{t("inventory.onHand")}</th>
                        <th className="py-2 pr-3 font-semibold text-right">{t("inventory.reserved")}</th>
                        <th className="py-2 font-semibold text-right">{t("inventory.available")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {shown.map((l) => {
                        const available = l.on_hand - l.reserved;
                        return [
                          <tr key={l.product_id} onClick={() => setOpen(open === l.product_id ? null : l.product_id)} className="border-t border-gray-100 cursor-pointer hover:bg-gray-50">
                            <td className="py-3 pr-3">
                              <p className="font-semibold text-primary">{l.sku}</p>
                              <p className="text-xs text-gray-400">{[l.name, l.fragile && t("inventory.fragile")].filter(Boolean).join(" · ")}</p>
                            </td>
                            <td className="py-3 pr-3 text-right whitespace-nowrap">
                              {today[l.product_id]?.orders
                                ? t(today[l.product_id].orders === 1 ? "inventory.dayOrder" : "inventory.dayOrders", { n: today[l.product_id].orders, units: today[l.product_id].ordered === 1 ? t("inventory.unit") : t("orders.units", { n: today[l.product_id].ordered }) })
                                : "—"}
                            </td>
                            <td className="py-3 pr-3 text-right">{today[l.product_id]?.shipped || "—"}</td>
                            <td className="py-3 pr-3 text-right font-medium">{l.on_hand}</td>
                            <td className="py-3 pr-3 text-right text-gray-500">{l.reserved || "—"}</td>
                            <td className={`py-3 text-right text-base font-bold ${available <= 0 ? "text-red-600" : "text-primary"}`}>
                              {available}
                            </td>
                          </tr>,
                          open === l.product_id && (
                            <tr key={`${l.product_id}-detail`} className="bg-gray-50/60">
                              <td colSpan={6} className="px-3">
                                <Movements productId={l.product_id} />
                              </td>
                            </tr>
                          ),
                        ];
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="border-t border-gray-200 font-bold text-primary">
                        <td className="py-3">{t("item.total")}</td>
                        <td className="py-3 pr-3 text-right">{shown.reduce((n, l) => n + (today[l.product_id]?.ordered ?? 0), 0) || "—"}</td>
                        <td className="py-3 pr-3 text-right">{shown.reduce((n, l) => n + (today[l.product_id]?.shipped ?? 0), 0) || "—"}</td>
                        <td className="py-3 pr-3 text-right">{totals.on}</td>
                        <td className="py-3 pr-3 text-right">{totals.res || "—"}</td>
                        <td className="py-3 text-right">{totals.on - totals.res}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
              <p className="text-[11px] text-gray-400 mt-3">{t("inventory.howItWorks")}</p>
            </Card>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
              <div className="lg:col-span-2 space-y-6">
                <Card title={t("inventory.dayOrdersTitle", { n: dayOrders.length })}>
                  <DayOrders orders={dayOrders} />
                </Card>
                <Card title={t("inventory.sentTitle")}>
                  <SentInventory orders={sent} />
                </Card>
              </div>
              {client && <StorageCard client={client} isStaff={false} onSaved={load} />}
            </div>
        </div>
      )}
    </div>
  );
};

export default Inventory;
