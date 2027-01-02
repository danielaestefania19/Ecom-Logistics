import { useState } from "react";
import { Link } from "react-router-dom";
import { useT } from "../i18n";
import { placedOn, shippedOn } from "../lib/dayOrders";
import { fulfillmentCode, isoDay } from "../lib/orders";
import { FulfillmentBadge, inputCls, ShipByBadge } from "./ui";

const TO_SHIP = new Set(["pending", "picking", "packed"]);
const unitsOf = (orders) => orders.reduce((n, o) => n + o.fulfillment_lines.reduce((m, l) => m + l.qty, 0), 0);

// The day at a glance, for the warehouse and for the owner of the products: four counters, and the orders behind the one that's selected.
const OpsOrders = ({ orders, day, onDay, showClient = false, showLocation = false }) => {
  const { t, fmtDate } = useT();
  const [view, setView] = useState("placed");
  const today = isoDay(new Date());
  const isToday = day === today;
  const date = fmtDate(`${day}T12:00:00`, { month: "short", day: "numeric" });

  const views = {
    placed: orders.filter((o) => placedOn(o, day)),
    // Most urgent first, undated ones after.
    toShip: orders.filter((o) => TO_SHIP.has(o.status)).sort((a, b) => (a.ship_by ?? "9999").localeCompare(b.ship_by ?? "9999")),
    onHold: orders.filter((o) => o.status === "on_hold"),
    shipped: orders.filter((o) => shippedOn(o, day)),
  };
  const label = (k) => (isToday || k === "toShip" || k === "onHold" ? t(`inventory.ops.${k}`) : t(`inventory.ops.${k}On`, { date }));
  const list = views[view];

  return (
    <section className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {Object.entries(views).map(([k, rows]) => {
          const alert = k === "onHold" && rows.length > 0;
          return (
            <button
              key={k}
              type="button"
              aria-pressed={view === k}
              onClick={() => setView(k)}
              className={`text-left bg-white rounded-2xl border-2 px-4 py-4 transition ${view === k ? "border-third" : "border-gray-200 hover:border-third/40"}`}
            >
              <span className="block text-sm font-semibold text-gray-600">{label(k)}</span>
              <span className={`block text-3xl font-bold mt-1 ${alert ? "text-red-600" : "text-primary"}`}>{rows.length}</span>
              <span className="block text-xs text-gray-500 mt-1">{unitsOf(rows) === 1 ? t("inventory.unit") : t("orders.units", { n: unitsOf(rows) })}</span>
            </button>
          );
        })}
      </div>

      <div className="bg-white border border-gray-200 rounded-2xl">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-gray-100">
          <h2 className="text-sm font-bold text-primary">{label(view)}</h2>
          <div className="flex items-center gap-3">
            {!isToday && (
              <button type="button" onClick={() => onDay(today)} className="text-sm font-semibold text-third hover:underline">
                {t("inventory.ops.backToday")}
              </button>
            )}
            <input
              type="date"
              aria-label={t("inventory.day")}
              className={`${inputCls} !w-auto py-1.5`}
              value={day}
              max={today}
              onChange={(e) => e.target.value && onDay(e.target.value)}
            />
          </div>
        </div>
        {list.length === 0 ? (
          <p className="px-5 py-8 text-sm text-gray-500 text-center">{t(`inventory.ops.empty.${view}`)}</p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {list.map((o) => (
              <li key={o.id}>
                <Link to={`/portal/fulfillment/${o.id}`} className="flex flex-wrap items-start justify-between gap-3 px-5 py-4 hover:bg-gray-50">
                  <div className="min-w-0">
                    <ul className="space-y-1">
                      {o.fulfillment_lines.map((l) => (
                        <li key={l.product_id} className="text-sm text-primary">
                          <span className="font-bold">{l.qty} ×</span> <span className="font-semibold">{l.products?.name || l.products?.sku}</span>
                          {showLocation && l.products?.location && (
                            <span className="ml-2 font-mono text-xs text-third bg-third/10 px-1.5 py-0.5 rounded">{l.products.location}</span>
                          )}
                        </li>
                      ))}
                    </ul>
                    <p className="text-xs text-gray-500 mt-1.5 break-words">
                      {[fulfillmentCode(o), showClient && o.clients?.company, [t(`channel.${o.channel}`), o.external_ref].filter(Boolean).join(" "), o.tracking_number && `${t("fulfillment.tracking")}: ${o.tracking_number}`]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {o.status !== "shipped" && <ShipByBadge date={o.ship_by} />}
                    <FulfillmentBadge status={o.status} />
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
};

export default OpsOrders;
