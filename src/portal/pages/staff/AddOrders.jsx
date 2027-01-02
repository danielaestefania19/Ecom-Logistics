import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { supabase } from "../../../lib/supabaseClient";
import { useT } from "../../i18n";
import { buildOrders, tidyOrderNumber } from "../../lib/bulkOrders";
import { PACKAGING } from "../../lib/estimate";
import { uploadFulfillmentFile } from "../../lib/orders";
import { useThreePlClients } from "../../lib/useThreePlClients";
import { btnPrimary, btnSecondary, CarrierSelect, ClientPicker, ErrorBanner, inputCls, PageHeader, Spinner } from "../../components/ui";

const DUPLICATE = /fulfillment_orders_external_ref_key/;

// The team types in the day's Amazon orders, one line each, after buying the labels in Seller Central.
const AddOrders = () => {
  const { t } = useT();
  const [params, setParams] = useSearchParams();
  const clients = useThreePlClients(true);
  // With a single Pick & Pack client there is nothing to choose.
  const clientId = params.get("client") || (clients.length === 1 ? clients[0].id : "");

  const nextId = useRef(1);
  const [products, setProducts] = useState(null);
  const [rows, setRows] = useState([]);
  const [problems, setProblems] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [added, setAdded] = useState([]);

  const blank = useCallback(
    (list) => ({ id: nextId.current++, ref: "", product_id: list?.length === 1 ? list[0].product_id : "", qty: "1", tracking: "", carrier: "", packaging: "", label: null }),
    []
  );

  const loadProducts = useCallback(async () => {
    const { data, error: err } = await supabase.from("inventory_levels").select("*").eq("client_id", clientId).eq("active", true).order("sku");
    if (err) {
      setError(err.message);
      return null;
    }
    setProducts(data);
    return data;
  }, [clientId]);

  useEffect(() => {
    setProducts(null);
    setRows([]);
    setProblems({});
    setAdded([]);
    setError(null);
    if (clientId) loadProducts().then((list) => list && setRows([blank(list)]));
  }, [clientId, loadProducts, blank]);

  // Typed orders aren't saved until the button is pressed, so warn before the page is closed.
  const dirty = rows.some((r) => r.ref.trim() || r.tracking.trim() || r.label);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const setRow = (id, k, v) => {
    setProblems((p) => ({ ...p, [id]: undefined }));
    setRows((list) => list.map((r) => (r.id === id ? { ...r, [k]: v } : r)));
  };

  const { orders } = buildOrders(rows);
  const wanted = {};
  for (const o of orders) for (const l of o.lines) wanted[l.product_id] = (wanted[l.product_id] ?? 0) + l.qty;
  const short = (products ?? []).filter((p) => (wanted[p.product_id] ?? 0) > p.on_hand - p.reserved);

  const save = async (e) => {
    e.preventDefault();
    const built = buildOrders(rows);
    setError(null);
    setAdded([]);
    setProblems(built.problems);
    if (Object.keys(built.problems).length) return;
    if (!built.orders.length) return setError(t("addOrders.nothing"));
    setBusy(true);
    const done = [];
    const failed = {};
    for (const o of built.orders) {
      const { data: id, error: err } = await supabase.rpc("create_fulfillment_order", {
        p_order: {
          client_id: clientId,
          channel: "amazon",
          external_ref: o.ref,
          recipient_name: t("fulfillment.amazon.buyer"),
          tracking_number: o.tracking,
          carrier: o.carrier,
          packaging: o.packaging || products.find((p) => p.product_id === o.lines[0].product_id)?.packaging,
          label_source: o.labels.length || o.tracking ? "client" : "warehouse",
        },
        p_lines: o.lines,
      });
      if (err) {
        for (const rowId of o.rowIds) failed[rowId] = DUPLICATE.test(err.message) ? t("dbErrors.duplicateOrder") : err.message;
        continue;
      }
      let labelFailed = false;
      for (const file of o.labels) {
        try {
          await uploadFulfillmentFile(id, file, "label");
        } catch {
          labelFailed = true;
        }
      }
      done.push({ id, ref: o.ref, labelFailed, rowIds: o.rowIds });
    }
    // Saved orders leave the form; the ones that failed stay with their reason.
    const saved = new Set(done.flatMap((d) => d.rowIds));
    const list = await loadProducts();
    setRows((current) => {
      const left = current.filter((r) => !saved.has(r.id));
      return left.length ? left : [blank(list ?? products)];
    });
    setProblems(failed);
    setAdded(done);
    setBusy(false);
  };

  const removeButton = (r) =>
    rows.length > 1 && (
      <button type="button" onClick={() => setRows((list) => list.filter((x) => x.id !== r.id))} className="text-sm font-semibold text-gray-500 hover:text-red-600">
        {t("addOrders.remove")}
      </button>
    );

  const label = "block text-xs font-semibold text-gray-500 mb-1";

  return (
    <div className="max-w-6xl">
      <PageHeader
        title={t("addOrders.title")}
        subtitle={t("addOrders.subtitle")}
        action={<Link to="/portal/inventory" className={btnSecondary}>{t("common.back")}</Link>}
      />
      <div className="mb-5">
        <ClientPicker clients={clients} value={clientId} onChange={(id) => (!dirty || window.confirm(t("addOrders.switchConfirm"))) && setParams(id ? { client: id } : {}, { replace: true })} />
      </div>

      {error && <div className="mb-5"><ErrorBanner message={error} /></div>}
      {added.length > 0 && (
        <div className="mb-5 bg-green-50 border border-green-200 text-green-800 text-sm px-4 py-3 rounded-xl" role="status">
          <p className="font-semibold">✓ {t(added.length === 1 ? "addOrders.addedOne" : "addOrders.added", { n: added.length })}</p>
          {added.filter((a) => a.labelFailed).map((a) => (
            <p key={a.id} className="text-red-700 mt-1">
              {t("addOrders.labelFailed", { ref: a.ref })}{" "}
              <Link to={`/portal/fulfillment/${a.id}`} className="font-semibold underline">{t("addOrders.openOrder")}</Link>
            </p>
          ))}
        </div>
      )}

      {!clientId ? (
        <p className="text-sm text-gray-500">{t("addOrders.pickClient")}</p>
      ) : !products ? (
        !error && <Spinner />
      ) : products.length === 0 ? (
        <p className="text-sm text-gray-500">{t("fulfillment.noProducts")}</p>
      ) : (
        <form onSubmit={save} className="space-y-3">
          {rows.map((r, i) => {
            const problem = problems[r.id];
            return (
              <div key={r.id} className={`bg-white border rounded-2xl p-4 ${problem ? "border-red-300" : "border-gray-200"}`}>
                <div className="grid grid-cols-2 lg:grid-cols-12 gap-3 items-start">
                  <label className="col-span-2 lg:col-span-3">
                    <span className={label}>{t("fulfillment.amazon.orderNumber")}</span>
                    <input
                      className={`${inputCls} font-mono`}
                      value={r.ref}
                      autoFocus={i === rows.length - 1}
                      autoComplete="off"
                      placeholder="111-1234567-1234567"
                      onChange={(e) => setRow(r.id, "ref", e.target.value)}
                      onBlur={(e) => setRow(r.id, "ref", tidyOrderNumber(e.target.value))}
                    />
                  </label>
                  <label className="col-span-2 lg:col-span-4">
                    <span className={label}>{t("addOrders.product")}</span>
                    <select className={inputCls} value={r.product_id} onChange={(e) => setRow(r.id, "product_id", e.target.value)}>
                      <option value="">{t("fulfillment.pickProduct")}</option>
                      {products.map((p) => (
                        <option key={p.product_id} value={p.product_id}>{[p.sku, p.name].filter(Boolean).join(" · ")}</option>
                      ))}
                    </select>
                  </label>
                  <label className="lg:col-span-1">
                    <span className={label}>{t("item.units")}</span>
                    <input className={`${inputCls} text-center !px-2`} inputMode="numeric" value={r.qty} onChange={(e) => setRow(r.id, "qty", e.target.value)} />
                  </label>
                  <label className="lg:col-span-3">
                    <span className={label}>{t("fulfillment.packaging")}</span>
                    {/* Starts on the product's usual packaging; changing it is for this order only. */}
                    <select
                      className={inputCls}
                      value={r.packaging || products.find((p) => p.product_id === r.product_id)?.packaging || PACKAGING[0]}
                      onChange={(e) => setRow(r.id, "packaging", e.target.value)}
                    >
                      {PACKAGING.map((p) => <option key={p} value={p}>{t(`packaging.${p}`)}</option>)}
                    </select>
                  </label>
                  <div className="hidden lg:block lg:col-span-1 lg:pt-8 text-right">{removeButton(r)}</div>
                  <label className="col-span-2 lg:col-span-3">
                    <span className={label}>{t("fulfillment.carrier")}</span>
                    <CarrierSelect value={r.carrier} onChange={(v) => setRow(r.id, "carrier", v)} />
                  </label>
                  <label className="col-span-2 lg:col-span-4">
                    <span className={label}>{t("fulfillment.tracking")}</span>
                    <input className={`${inputCls} font-mono`} autoComplete="off" value={r.tracking} onChange={(e) => setRow(r.id, "tracking", e.target.value)} />
                  </label>
                  <div className="col-span-2 lg:col-span-4 min-w-0">
                    <span className={label}>{t("fulfillment.label")}</span>
                    <label className={`block truncate text-center cursor-pointer rounded-xl border px-3 py-2.5 text-sm font-semibold focus-within:ring-2 focus-within:ring-third/40 ${r.label ? "border-green-300 bg-green-50 text-green-800" : "border-third/40 text-third hover:bg-third/5"}`}>
                      {r.label ? `✓ ${r.label.name}` : `+ ${t("addOrders.addLabel")}`}
                      <input
                        type="file"
                        accept="application/pdf,image/*"
                        className="sr-only"
                        onChange={(e) => {
                          const file = e.target.files[0];
                          e.target.value = "";
                          if (file) setRow(r.id, "label", file);
                        }}
                      />
                    </label>
                  </div>
                  <div className="col-span-2 lg:hidden text-right">{removeButton(r)}</div>
                </div>
                {problem && (
                  <p className="text-sm text-red-600 mt-2" role="alert">
                    {problem === "badAmazonOrder" ? t("fulfillment.errors.badAmazonOrder") : ["noProduct", "noQty"].includes(problem) ? t(`addOrders.${problem}`) : problem}
                  </p>
                )}
              </div>
            );
          })}

          <button type="button" onClick={() => setRows((list) => [...list, blank(products)])} className="w-full border-2 border-dashed border-third/40 text-third font-semibold text-sm rounded-2xl py-3 hover:bg-third/5">
            + {t("addOrders.another")}
          </button>
          <p className="text-xs text-gray-500">{t("addOrders.sameOrder")}</p>

          {short.map((p) => (
            <p key={p.product_id} className="text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">
              {t("addOrders.short", { product: p.name || p.sku, left: Math.max(p.on_hand - p.reserved, 0), n: wanted[p.product_id] })}
            </p>
          ))}

          <button type="submit" disabled={busy} className={`${btnPrimary} w-full sm:w-auto py-3 px-8`}>
            {busy ? t("common.saving") : orders.length > 1 ? t("addOrders.save", { n: orders.length }) : t("addOrders.saveOne")}
          </button>
        </form>
      )}
    </div>
  );
};

export default AddOrders;
