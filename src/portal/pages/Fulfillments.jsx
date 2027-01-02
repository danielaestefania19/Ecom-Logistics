import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../../lib/supabaseClient";
import { useAuth } from "../AuthContext";
import { useT } from "../i18n";
import { dayRange } from "../lib/dayOrders";
import { fulfillmentCode, isoDay, setFulfillmentStatus, subscribeToChanges } from "../lib/orders";
import { useThreePlClients } from "../lib/useThreePlClients";
import { btnPrimary, btnSecondary, ClientPicker, ErrorBanner, FulfillmentBadge, inputCls, PageHeader, Spinner } from "../components/ui";

// What each tab holds and the date it goes by. A cancelled order isn't touched again, so its last
// change is when it was cancelled. `steps` are the statuses a tap on the row's button goes through.
const TABS = {
  toPick: { statuses: ["pending", "picking", "on_hold"], date: "created_at", oldestFirst: true, action: "markPacked", steps: { pending: ["picking", "packed"], picking: ["packed"] } },
  packed: { statuses: ["packed"], date: "created_at", oldestFirst: true, action: "markShipped", steps: { packed: ["shipped"] } },
  shipped: { statuses: ["shipped"], date: "shipped_at", when: "shippedOn" },
  cancelled: { statuses: ["cancelled"], date: "updated_at", when: "cancelledOn" },
};
// Work in progress is internal: clients only see how an order ended.
const STAFF_TABS = ["toPick", "packed", "shipped", "cancelled"];
const CLIENT_TABS = ["shipped", "cancelled"];

const Fulfillments = () => {
  const { t, fmtDate, locale } = useT();
  const { user, role } = useAuth();
  const isStaff = role === "staff" || role === "admin";
  const clients = useThreePlClients(isStaff);
  const [pickedClient, setPickedClient] = useState("");
  const clientId = isStaff ? pickedClient : user?.id;

  const [tab, setTab] = useState(isStaff ? "toPick" : "shipped");
  const [day, setDay] = useState("");
  const [query, setQuery] = useState("");
  const [rows, setRows] = useState([]);
  const [counts, setCounts] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [moving, setMoving] = useState(null);
  const [rowError, setRowError] = useState(null);
  const view = TABS[tab];

  const load = useCallback(async () => {
    if (!isStaff && !clientId) return;
    const mine = (q) => (clientId ? q.eq("client_id", clientId) : q);
    const count = () => mine(supabase.from("fulfillment_orders").select("id", { count: "exact", head: true }));

    let q = mine(
      supabase
        .from("fulfillment_orders")
        .select(`id, number, status, channel, external_ref, created_at, shipped_at, updated_at, carrier, tracking_number, packaging, clients(company, email), fulfillment_lines(qty, products(sku, name${isStaff ? ", location" : ""}))`)
    )
      .in("status", view.statuses)
      .order(view.date, { ascending: !!view.oldestFirst })
      .limit(300);
    if (day) {
      const [from, to] = dayRange(day);
      q = q.gte(view.date, from.toISOString()).lt(view.date, to.toISOString());
    }

    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
    const [list, ...totals] = await Promise.all([
      q,
      ...(isStaff
        ? [count().in("status", TABS.toPick.statuses), count().in("status", TABS.packed.statuses)]
        : [count().eq("status", "shipped").gte("shipped_at", monthStart)]),
    ]);
    setError(list.error?.message ?? null);
    if (!list.error) setRows(list.data ?? []);
    setCounts(isStaff ? { toPick: totals[0].count, packed: totals[1].count } : { month: totals[0].count });
    setLoading(false);
  }, [isStaff, clientId, view, day]);

  useEffect(() => {
    setLoading(true);
    setRowError(null);
    load();
    return subscribeToChanges("fulfillment-list", [{ table: "fulfillment_orders" }], load);
  }, [load]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((o) =>
      [String(o.number), o.external_ref, o.tracking_number, o.clients?.company, ...o.fulfillment_lines.flatMap((l) => [l.products?.sku, l.products?.name])].some((v) => (v ?? "").toLowerCase().includes(q))
    );
  }, [rows, query]);

  const advance = async (order) => {
    setMoving(order.id);
    setRowError(null);
    try {
      for (const status of view.steps[order.status]) await setFulfillmentStatus(order.id, status);
    } catch (err) {
      setRowError({ id: order.id, message: err.message });
    }
    await load();
    setMoving(null);
  };

  return (
    <div className="max-w-5xl">
      <PageHeader
        title={t("fulfillment.title")}
        subtitle={t(isStaff ? "fulfillment.subtitleStaff" : "fulfillment.history.subtitle")}
        action={
          isStaff ? (
            <div className="flex flex-wrap gap-2">
              <Link to="/portal/fulfillment/new" className={btnSecondary}>+ {t("fulfillment.new")}</Link>
              <Link to="/portal/fulfillment/add" className={btnPrimary}>+ {t("addOrders.title")}</Link>
            </div>
          ) : (
            <Link to="/portal/fulfillment/new" className={btnPrimary}>+ {t("nav.newPickPack")}</Link>
          )
        }
      />

      {counts.month != null && (
        <div className="bg-white border border-gray-200 rounded-2xl px-5 py-4 mb-5">
          <p className="text-sm font-semibold text-gray-600">
            {t("fulfillment.history.month", { month: new Date().toLocaleDateString(locale, { month: "long", year: "numeric" }) })}
          </p>
          <p className="text-3xl font-bold text-primary mt-1">{counts.month}</p>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 mb-4">
        {(isStaff ? STAFF_TABS : CLIENT_TABS).map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={tab === k}
            onClick={() => setTab(k)}
            className={`text-sm font-semibold px-4 py-1.5 rounded-full transition ${tab === k ? "bg-primary text-white" : "bg-white border border-gray-200 text-gray-600"}`}
          >
            {t(`fulfillment.tab.${k}`)}{counts[k] != null && ` (${counts[k]})`}
          </button>
        ))}
        <div className="flex-1" />
        {day && (
          <button type="button" onClick={() => setDay("")} className="text-sm font-semibold text-third hover:underline px-2">
            {t("fulfillment.history.allDates")}
          </button>
        )}
        <label className="flex items-center gap-2 text-sm font-semibold text-gray-600">
          {t("fulfillment.history.date")}
          <input type="date" className={`${inputCls} !w-auto`} value={day} max={isoDay(new Date())} onChange={(e) => setDay(e.target.value)} />
        </label>
      </div>
      {isStaff && (
        <div className="flex flex-wrap items-center gap-2 mb-4">
          <ClientPicker clients={clients} value={pickedClient} onChange={setPickedClient} allowAll />
          <input className={`${inputCls} max-w-xs`} value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("fulfillment.search")} />
        </div>
      )}

      {loading && <Spinner />}
      {error && <ErrorBanner message={error} onRetry={load} />}
      {!loading && !error && shown.length === 0 && (
        <p className="bg-white border border-dashed border-gray-300 rounded-2xl px-6 py-14 text-center text-sm text-gray-500">
          {t(query.trim() ? "fulfillment.history.noMatch" : day ? "fulfillment.history.emptyDay" : `fulfillment.history.empty.${tab}`)}
        </p>
      )}
      {!loading && !error && shown.length > 0 && (
        <ul className="space-y-2">
          {shown.map((r) => (
            <li key={r.id} className="bg-white border border-gray-200 rounded-xl hover:border-third/50 transition">
              <div className="flex flex-wrap items-center gap-3 px-5 py-4">
                <Link to={`/portal/fulfillment/${r.id}`} className="flex-1 min-w-[14rem]">
                  {r.fulfillment_lines.map((l, i) => (
                    <p key={i} className="text-sm font-semibold text-primary">
                      {l.qty} × {l.products?.name || l.products?.sku}
                      {view.steps && l.products?.location && (
                        <span className="ml-2 font-mono text-xs text-third bg-third/10 px-1.5 py-0.5 rounded">{l.products.location}</span>
                      )}
                    </p>
                  ))}
                  <p className="text-xs text-gray-500 mt-1 break-words">
                    {[
                      fulfillmentCode(r),
                      isStaff && (r.clients?.company || r.clients?.email),
                      [t(`channel.${r.channel}`), r.external_ref].filter(Boolean).join(" "),
                      view.steps && t(`packaging.${r.packaging}`),
                    ].filter(Boolean).join(" · ")}
                  </p>
                  {r.tracking_number && (
                    <p className="text-xs text-gray-700 mt-1 break-all">
                      {[r.carrier, `${t("fulfillment.tracking")}: ${r.tracking_number}`].filter(Boolean).join(" · ")}
                    </p>
                  )}
                </Link>
                {view.when && (
                  <span className="text-xs font-semibold text-gray-600 whitespace-nowrap">{t(`fulfillment.history.${view.when}`, { date: fmtDate(r[view.date]) })}</span>
                )}
                {r.status === "on_hold" && <FulfillmentBadge status={r.status} />}
                {view.steps?.[r.status] && (
                  <button type="button" onClick={() => advance(r)} disabled={!!moving} className={btnPrimary}>
                    {moving === r.id ? t("common.saving") : `✓ ${t(`fulfillment.${view.action}`)}`}
                  </button>
                )}
              </div>
              {rowError?.id === r.id && <div className="px-5 pb-4"><ErrorBanner message={rowError.message} /></div>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default Fulfillments;
