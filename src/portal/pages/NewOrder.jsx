import { useEffect, useMemo, useState } from "react";
import PropTypes from "prop-types";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { supabase } from "../../lib/supabaseClient";
import { useAuth } from "../AuthContext";
import { useT } from "../i18n";
import { estimateOrder, EXTRAS, PREP_TYPES } from "../lib/estimate";
import { registerTracking, syncAsana, uploadOrderFile } from "../lib/orders";
import { btnPrimary, btnSecondary, Card, ErrorBanner, Field, inputCls, PageHeader } from "../components/ui";
import FnskuHelp from "../components/FnskuHelp";
import { asinProblem, fnskuProblem } from "../lib/amazonCodes";
import { normalizeCode } from "../lib/scan";
import CompanyProfileForm from "../components/CompanyProfileForm";

const emptyItem = () => ({ sku: "", fnsku: "", product_name: "", prep_type: "standard", expected_qty: "", custom_label: false, fnsku_file: null });

// What's wrong with each field of a prep line, as keys under newOrder.codes. Empty when it's ready.
const prepProblems = (it) => {
  const found = {
    sku: asinProblem(it.sku),
    fnsku: fnskuProblem(it.fnsku),
    product_name: it.product_name.trim() ? null : "nameMissing",
    expected_qty: Number(it.expected_qty) > 0 ? null : "unitsMissing",
  };
  return Object.fromEntries(Object.entries(found).filter(([, v]) => v));
};

// Named after its product so the warehouse knows which units it goes on.
const fnskuLabelFile = (it) => new File([it.fnsku_file], `FNSKU ${it.sku} - ${it.fnsku_file.name}`, { type: it.fnsku_file.type });

const isBlank = (it) => !it.fnsku_file && ![it.sku, it.fnsku, it.product_name, it.expected_qty].some((v) => String(v).trim());

const splitTracking = (text) =>
  [...new Set(text.split(/[\s,;]+/).map((s) => s.trim().toUpperCase()).filter(Boolean))];

// Clients choose the order type with the button they click; staff switch it in the form.
const NewOrder = ({ orderType = "prep" }) => {
  const { t, fmtMoney } = useT();
  const { role, clientProfile } = useAuth();
  const navigate = useNavigate();
  const isStaff = role === "staff" || role === "admin";

  const [type, setType] = useState(orderType);
  const [items, setItems] = useState([emptyItem()]);
  const [form, setForm] = useState({
    client_id: "",
    eta: "",
    tracking: "",
    inbound_shipments: "single",
    total_cases: "",
    pallets: "",
    ship_method: "spd",
    shipment_creator: "customer",
    storage_requested: "none",
    extras: [],
    client_notes: "",
    declaration_accepted: false,
    signer_name: clientProfile?.full_name ?? "",
  });
  const [labelFiles, setLabelFiles] = useState([]);
  const [clients, setClients] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [fnskuHelp, setFnskuHelp] = useState(null);
  // Fields the person already left ("0.sku"); errors wait until then, or until they submit.
  const [touched, setTouched] = useState({});
  const [tried, setTried] = useState(false);

  useEffect(() => {
    if (!isStaff) return;
    supabase
      .from("clients")
      .select("id, company, full_name, email, services")
      .eq("role", "client")
      .order("company")
      .then(({ data }) => setClients(data ?? []));
  }, [isStaff]);

  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));
  const services = isStaff
    ? clients.find((c) => c.id === form.client_id)?.services ?? ["prep"]
    : clientProfile?.services ?? ["prep"];
  const canDo3pl = services.includes("3pl");
  const is3pl = type === "3pl" && canDo3pl;
  const setItem = (idx, key, value) =>
    setItems((list) => list.map((it, i) => (i === idx ? { ...it, [key]: value } : it)));
  const toggleExtra = (x) =>
    set("extras", form.extras.includes(x) ? form.extras.filter((e) => e !== x) : [...form.extras, x]);

  const fieldError = (it, idx, key) => {
    if (is3pl || !(touched[`${idx}.${key}`] || tried)) return null;
    if (isBlank(it) && items.some((i) => !isBlank(i))) return null;
    const problem = prepProblems(it)[key];
    return problem ? t(`newOrder.codes.${problem}`) : null;
  };
  const touch = (idx, key) => setTouched((x) => ({ ...x, [`${idx}.${key}`]: true }));
  const removeItem = (idx) => {
    setItems((l) => l.filter((_, i) => i !== idx));
    setTouched({});
    setFnskuHelp(null);
  };

  // A SKU gets a custom label only while that extra is ticked.
  const wantsLabels = form.extras.includes("custom_label");
  const itemsToSend = useMemo(
    () => items.map((i) => ({ ...i, custom_label: wantsLabels && i.custom_label })),
    [items, wantsLabels]
  );

  const estimate = useMemo(
    () =>
      estimateOrder({
        items: is3pl ? [] : itemsToSend,
        totalCases: Number(form.total_cases) || 0,
        pallets: Number(form.pallets) || 0,
        extras: form.extras,
      }),
    [is3pl, itemsToSend, form.total_cases, form.pallets, form.extras]
  );

  const submit = async (e) => {
    e.preventDefault();
    setError(null);

    setTried(true);
    const lines = itemsToSend
      .filter((i) => (is3pl ? i.sku.trim() || i.expected_qty : !isBlank(i)))
      .map((i) => (is3pl ? i : { ...i, sku: normalizeCode(i.sku), fnsku: normalizeCode(i.fnsku) }));
    if (!lines.length) return setError(t(is3pl ? "newOrder.errors.noItems" : "newOrder.errors.noAsins"));
    if (lines.some((i) => (is3pl ? !i.sku.trim() || !(Number(i.expected_qty) > 0) : Object.keys(prepProblems(i)).length))) return setError(t(is3pl ? "newOrder.errors.badItem" : "newOrder.errors.badAsin"));
    if (!is3pl && wantsLabels && !lines.some((i) => i.custom_label)) return setError(t("newOrder.errors.customLabel"));
    if (isStaff && !form.client_id) return setError(t("newOrder.errors.noClient"));
    if (!form.declaration_accepted || !form.signer_name.trim()) return setError(t("newOrder.errors.declaration"));

    setSubmitting(true);
    const tracking = splitTracking(form.tracking);
    const { data: orderId, error: rpcError } = await supabase.rpc("create_order", {
      p_order: {
        type: is3pl ? "3pl" : "prep",
        client_id: isStaff ? form.client_id : null,
        shipment_creator: form.shipment_creator,
        ship_method: form.ship_method,
        total_cases: Number(form.total_cases) || 0,
        pallets: Number(form.pallets) || 0,
        extras: form.extras,
        storage_requested: form.storage_requested,
        eta: form.eta || null,
        client_notes: form.client_notes,
        estimated_cost: estimate.total || null,
        declaration_accepted: form.declaration_accepted,
        signer_name: form.signer_name,
        inbound_shipments: form.inbound_shipments,
      },
      p_items: lines.map(({ sku, fnsku, product_name, prep_type, expected_qty, custom_label }) => ({
        sku, fnsku, product_name, prep_type, expected_qty: Number(expected_qty), custom_label,
      })),
      p_tracking: tracking,
    });

    if (rpcError) {
      setSubmitting(false);
      return setError(rpcError.message);
    }

    // The order exists from here on; label upload problems are reported on the order page instead.
    let uploadFailed = false;
    for (const file of is3pl ? [] : [...lines.filter((i) => i.fnsku_file).map(fnskuLabelFile), ...labelFiles]) {
      try {
        await uploadOrderFile(orderId, file, "labels");
      } catch {
        uploadFailed = true;
      }
    }
    if (tracking.length) registerTracking(orderId);
    syncAsana(orderId);

    navigate(`/portal/orders/${orderId}?created=1${uploadFailed ? "&uploadFailed=1" : ""}`, { replace: true });
  };

  if (!isStaff && orderType === "3pl" && !canDo3pl) return <Navigate to="/portal/fulfillment/new" replace />;

  // Clients complete their company profile once before the first order.
  if (!isStaff && clientProfile && !clientProfile.profile_completed_at) {
    return (
      <div>
        <PageHeader title={t("profile.firstTitle")} subtitle={t("profile.firstSubtitle")} />
        <CompanyProfileForm intro={t("profile.firstIntro")} />
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="max-w-5xl">
      <PageHeader
        title={is3pl ? t("newOrder.title3pl") : t("newOrder.title")}
        subtitle={is3pl ? t("newOrder.subtitle3pl") : t("newOrder.subtitle")}
        action={<Link to={!isStaff && is3pl ? "/portal/inventory" : "/portal/orders"} className={btnSecondary}>{t("common.cancel")}</Link>}
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-2 space-y-6">
          {isStaff && (
            <Card title={t("newOrder.clientSection")}>
              <Field label={t("newOrder.client")} required>
                <select className={inputCls} value={form.client_id} onChange={(e) => set("client_id", e.target.value)}>
                  <option value="">{t("newOrder.selectClient")}</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.company || c.full_name || c.email}
                    </option>
                  ))}
                </select>
              </Field>
            </Card>
          )}

          {isStaff && canDo3pl && (
            <Card title={t("newOrder.typeSection")}>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {["prep", "3pl"].map((k) => (
                  <label key={k} className={`cursor-pointer px-4 py-3 rounded-xl border text-sm ${type === k ? "border-third bg-third/5 text-third font-semibold" : "border-gray-200 text-gray-600"}`}>
                    <input type="radio" className="sr-only" name="order_type" checked={type === k} onChange={() => setType(k)} />
                    <span className="block">{t(`newOrder.type.${k}`)}</span>
                    <span className="block text-xs font-normal text-gray-400 mt-0.5">{t(`newOrder.typeHint.${k}`)}</span>
                  </label>
                ))}
              </div>
            </Card>
          )}

          <Card
            title={t("newOrder.products")}
            action={
              <button type="button" className="text-xs font-semibold text-third" onClick={() => setItems((l) => [...l, emptyItem()])}>
                + {t(is3pl ? "newOrder.addSku" : "newOrder.addAsin")}
              </button>
            }
          >
            <div className="space-y-4">
              {items.map((it, idx) => (
                <div key={idx} className="grid grid-cols-2 sm:grid-cols-12 gap-3 items-start border-b border-gray-100 pb-4 last:border-0 last:pb-0">
                  <div className="col-span-2 sm:col-span-3">
                    <Field label={t(is3pl ? "item.sku" : "item.asin")} required error={fieldError(it, idx, "sku")}>
                      <input className={inputCls} value={it.sku} onChange={(e) => setItem(idx, "sku", e.target.value)} onBlur={() => touch(idx, "sku")} placeholder={is3pl ? undefined : "B0…"} />
                    </Field>
                  </div>
                  {is3pl ? (
                    <div className="col-span-2 sm:col-span-6">
                      <Field label={t("item.productName")}>
                        <input className={inputCls} value={it.product_name} onChange={(e) => setItem(idx, "product_name", e.target.value)} />
                      </Field>
                    </div>
                  ) : (
                    <>
                      <div className="sm:col-span-3">
                        <Field
                          label={t("item.fnsku")}
                          required
                          error={fieldError(it, idx, "fnsku")}
                          action={
                            <button
                              type="button"
                              onClick={(e) => {
                                e.preventDefault();
                                setFnskuHelp(fnskuHelp === idx ? null : idx);
                              }}
                              aria-label={t("fnskuHelp.button")}
                              aria-expanded={fnskuHelp === idx}
                              title={t("fnskuHelp.button")}
                              className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-third text-white text-[10px] leading-none font-bold align-middle hover:bg-primary"
                            >
                              ?
                            </button>
                          }
                        >
                          <input className={inputCls} value={it.fnsku} onChange={(e) => setItem(idx, "fnsku", e.target.value)} onBlur={() => touch(idx, "fnsku")} placeholder="X00…" />
                        </Field>
                      </div>
                      <div className="sm:col-span-3">
                        <Field label={t("item.prepType")}>
                          <select className={inputCls} value={it.prep_type} onChange={(e) => setItem(idx, "prep_type", e.target.value)}>
                            {PREP_TYPES.map((p) => (
                              <option key={p} value={p}>{t(`prepType.${p}`)}</option>
                            ))}
                          </select>
                        </Field>
                      </div>
                    </>
                  )}
                  <div className="sm:col-span-2">
                    <Field label={!is3pl && it.prep_type === "bundle" ? t("item.bundles") : t("item.units")} required error={fieldError(it, idx, "expected_qty")}>
                      <input
                        className={inputCls}
                        type="number"
                        min="1"
                        inputMode="numeric"
                        value={it.expected_qty}
                        onChange={(e) => setItem(idx, "expected_qty", e.target.value)}
                        onBlur={() => touch(idx, "expected_qty")}
                      />
                    </Field>
                  </div>
                  <div className="col-span-2 sm:col-span-1 flex sm:justify-end sm:pt-5">
                    {items.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeItem(idx)}
                        className="text-xs text-gray-400 hover:text-red-500 py-2.5"
                        aria-label={t(is3pl ? "newOrder.removeSku" : "newOrder.removeAsin")}
                      >
                        ✕
                      </button>
                    )}
                  </div>
                  {!is3pl && (
                    <>
                      {fnskuHelp === idx && <FnskuHelp onClose={() => setFnskuHelp(null)} />}
                      <div className="col-span-2 sm:col-span-12">
                        <Field label={t("item.productName")} required error={fieldError(it, idx, "product_name")}>
                          <input
                            className={inputCls}
                            value={it.product_name}
                            onChange={(e) => setItem(idx, "product_name", e.target.value)}
                            onBlur={() => touch(idx, "product_name")}
                          />
                        </Field>
                      </div>
                      <div className="col-span-2 sm:col-span-12 flex flex-wrap items-center gap-x-3 gap-y-1">
                        <label className="cursor-pointer text-xs font-semibold px-3 py-2 rounded-lg border border-gray-200 text-gray-700 hover:border-third hover:text-third focus-within:border-third transition">
                          {t("newOrder.attachFnsku")}
                          <input
                            type="file"
                            className="sr-only"
                            accept="application/pdf,image/*"
                            onChange={(e) => {
                              const file = e.target.files[0];
                              e.target.value = "";
                              if (file) setItem(idx, "fnsku_file", file);
                            }}
                          />
                        </label>
                        {it.fnsku_file ? (
                          <span className="flex items-center gap-2 min-w-0 text-xs text-gray-600">
                            <span className="truncate max-w-[14rem]">{it.fnsku_file.name}</span>
                            <button type="button" onClick={() => setItem(idx, "fnsku_file", null)} className="text-gray-400 hover:text-red-500" aria-label={t("newOrder.removeFile")}>
                              ✕
                            </button>
                          </span>
                        ) : (
                          <span className="text-[11px] text-gray-400">{t("newOrder.attachFnskuHint")}</span>
                        )}
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>
          </Card>

          <Card title={t("newOrder.inbound")}>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Field label={t("order.eta")}>
                <input className={inputCls} type="date" value={form.eta} onChange={(e) => set("eta", e.target.value)} />
              </Field>
              <Field label={t("order.cases")}>
                <input className={inputCls} type="number" min="0" inputMode="numeric" value={form.total_cases} onChange={(e) => set("total_cases", e.target.value)} />
              </Field>
              <Field label={t("order.pallets")}>
                <input className={inputCls} type="number" min="0" inputMode="numeric" value={form.pallets} onChange={(e) => set("pallets", e.target.value)} />
              </Field>
              <div className="sm:col-span-3">
                <Field label={t("newOrder.inboundShipments")}>
                  <div className="flex flex-wrap gap-2">
                    {["single", "multiple"].map((m) => (
                      <label key={m} className={`cursor-pointer px-4 py-2 rounded-xl border text-sm font-medium ${form.inbound_shipments === m ? "border-third bg-third/5 text-third" : "border-gray-200 text-gray-600"}`}>
                        <input type="radio" className="sr-only" name="inbound_shipments" checked={form.inbound_shipments === m} onChange={() => set("inbound_shipments", m)} />
                        {t(`inboundShipments.${m}`)}
                      </label>
                    ))}
                  </div>
                </Field>
              </div>
              <div className="sm:col-span-3">
                <Field
                  label={t("newOrder.tracking")}
                  hint={t(form.inbound_shipments === "multiple" ? "newOrder.trackingHintMultiple" : "newOrder.trackingHint")}
                >
                  <textarea className={inputCls} rows={2} value={form.tracking} onChange={(e) => set("tracking", e.target.value)} placeholder="1Z999AA10123456784, 9400…" />
                </Field>
              </div>
              {is3pl && (
                <div className="sm:col-span-3">
                  <Field label={t("order.notes")}>
                    <textarea className={inputCls} rows={3} value={form.client_notes} onChange={(e) => set("client_notes", e.target.value)} />
                  </Field>
                </div>
              )}
            </div>
          </Card>

          {!is3pl && (
          <>
          <Card title={t("newOrder.outbound")}>
            <div className="space-y-5">
              <fieldset>
                <legend className="text-xs font-semibold text-gray-500 mb-2">{t("order.shipMethod")}</legend>
                <div className="flex flex-wrap gap-2">
                  {["spd", "ltl"].map((m) => (
                    <label key={m} className={`cursor-pointer px-4 py-2 rounded-xl border text-sm font-medium ${form.ship_method === m ? "border-third bg-third/5 text-third" : "border-gray-200 text-gray-600"}`}>
                      <input type="radio" className="sr-only" name="ship_method" checked={form.ship_method === m} onChange={() => set("ship_method", m)} />
                      {t(`shipMethod.${m}`)}
                    </label>
                  ))}
                </div>
              </fieldset>
              <fieldset>
                <legend className="text-xs font-semibold text-gray-500 mb-2">{t("order.shipmentCreator")}</legend>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {["customer", "ecom_seller_central"].map((c) => (
                    <label key={c} className={`cursor-pointer px-4 py-3 rounded-xl border text-sm ${form.shipment_creator === c ? "border-third bg-third/5 text-third font-semibold" : "border-gray-200 text-gray-600"}`}>
                      <input type="radio" className="sr-only" name="shipment_creator" checked={form.shipment_creator === c} onChange={() => set("shipment_creator", c)} />
                      {t(`shipmentCreator.${c}`)}
                    </label>
                  ))}
                </div>
              </fieldset>
              {form.shipment_creator === "customer" && (
                <Field label={t("newOrder.labels")} hint={t("newOrder.labelsHint")}>
                  <input
                    type="file"
                    multiple
                    accept="application/pdf,image/*"
                    onChange={(e) => setLabelFiles([...e.target.files])}
                    className="block w-full text-sm text-gray-500 file:mr-3 file:rounded-lg file:border-0 file:bg-third/10 file:px-3 file:py-2 file:text-third file:font-semibold"
                  />
                </Field>
              )}
            </div>
          </Card>

          <Card title={t("newOrder.services")}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-5">
              {EXTRAS.map((x) => (
                <label key={x} className="flex items-center gap-3 text-sm text-gray-700 cursor-pointer">
                  <input type="checkbox" className="w-4 h-4 accent-third" checked={form.extras.includes(x)} onChange={() => toggleExtra(x)} />
                  {t(`extras.${x}`)}
                </label>
              ))}
            </div>
            {wantsLabels && (
              <div className="mb-5 p-4 bg-gray-50 rounded-xl">
                <p className="text-sm font-semibold text-primary">{t("newOrder.customLabelWhich")}</p>
                <p className="text-xs text-gray-500 mb-3">{t("newOrder.customLabelHint")}</p>
                {items.some((i) => i.sku.trim()) ? (
                  <div className="space-y-2">
                    {items.map((it, idx) =>
                      it.sku.trim() ? (
                        <label key={idx} className="flex items-center gap-3 text-sm text-gray-700 cursor-pointer">
                          <input
                            type="checkbox"
                            className="w-4 h-4 accent-third"
                            checked={it.custom_label}
                            onChange={(e) => setItem(idx, "custom_label", e.target.checked)}
                          />
                          <span className="font-semibold">{it.sku}</span>
                          {Number(it.expected_qty) > 0 && <span className="text-gray-400">{t("orders.units", { n: Number(it.expected_qty) })}</span>}
                        </label>
                      ) : null
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-amber-700">{t("newOrder.customLabelNoSkus")}</p>
                )}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field label={t("order.storage")}>
                <select className={inputCls} value={form.storage_requested} onChange={(e) => set("storage_requested", e.target.value)}>
                  {["none", "1m", "2m", "3m_plus"].map((s) => (
                    <option key={s} value={s}>{t(`storage.${s}`)}</option>
                  ))}
                </select>
              </Field>
            </div>
            <div className="mt-4">
              <Field label={t("order.notes")}>
                <textarea className={inputCls} rows={3} value={form.client_notes} onChange={(e) => set("client_notes", e.target.value)} />
              </Field>
            </div>
          </Card>
          </>
          )}
        </div>

        <div className="space-y-6 lg:sticky lg:top-6">
          <Card title={t("estimate.title")}>
            {estimate.lines.length === 0 ? (
              <p className="text-sm text-gray-400">{t("estimate.empty")}</p>
            ) : (
              <div className="space-y-2 text-sm">
                {estimate.lines.map((l) => (
                  <div key={l.key} className="flex justify-between gap-3">
                    <span className="text-gray-600">
                      {t(`estimate.line.${l.key}`)}
                      <span className="block text-xs text-gray-400">{l.qty} × {fmtMoney(l.rate)} {t("estimate.each")}</span>
                    </span>
                    <span className="font-medium text-primary">{fmtMoney(l.total)}</span>
                  </div>
                ))}
                {estimate.discount > 0 && (
                  <p className="text-xs text-third">{t("estimate.discount", { pct: Math.round(estimate.discount * 100) })}</p>
                )}
                <div className="flex justify-between border-t border-gray-100 pt-2 font-bold text-primary">
                  <span>{t("estimate.total")}</span>
                  <span>{fmtMoney(estimate.total)}</span>
                </div>
                {estimate.units > 0 && (
                  <div className="flex justify-between text-xs text-gray-500">
                    <span>{t("estimate.perUnit")}</span>
                    <span>{fmtMoney(estimate.total / estimate.units)}</span>
                  </div>
                )}
              </div>
            )}
            <p className="text-[11px] text-gray-400 mt-3">{t("estimate.disclaimer")}</p>
          </Card>

          <Card title={t("newOrder.declarationTitle")}>
            <label className="flex items-start gap-3 text-sm text-gray-600 cursor-pointer">
              <input
                type="checkbox"
                className="w-4 h-4 mt-0.5 accent-third flex-shrink-0"
                checked={form.declaration_accepted}
                onChange={(e) => set("declaration_accepted", e.target.checked)}
              />
              {is3pl ? t("newOrder.declaration3pl") : t("newOrder.declaration")}
            </label>
            <div className="mt-4">
              <Field label={t("newOrder.signer")} required>
                <input className={inputCls} value={form.signer_name} onChange={(e) => set("signer_name", e.target.value)} />
              </Field>
            </div>
          </Card>

          {error && <ErrorBanner message={error} />}

          <button type="submit" disabled={submitting} className={`${btnPrimary} w-full py-3`}>
            {submitting ? t("newOrder.submitting") : t("newOrder.submit")}
          </button>
        </div>
      </div>
    </form>
  );
};

NewOrder.propTypes = { orderType: PropTypes.oneOf(["prep", "3pl"]) };

export const SendInventory = () => <NewOrder orderType="3pl" />;

export default NewOrder;
