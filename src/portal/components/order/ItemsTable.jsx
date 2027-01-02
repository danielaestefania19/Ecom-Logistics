import { Fragment, useCallback, useEffect, useState } from "react";
import { supabase } from "../../../lib/supabaseClient";
import { useT } from "../../i18n";
import { asinProblem, upcProblem } from "../../lib/amazonCodes";
import { normalizeCode } from "../../lib/scan";
import { btnPrimary, btnSecondary, ErrorBanner } from "../ui";

const PREP_TYPES = ["standard", "oversize", "polybag", "bubble", "bundle"];
const cellInput = "w-full border border-gray-200 rounded-lg px-2 py-1.5 text-sm";

// Staff fix what the client got wrong: SKU, name, FNSKU, UPC and prep type (it often turns out
// polybag rather than standard). UPCs live per client in sku_barcodes so the scanner knows them too.
function ItemEditor({ item, upc, clientId, showPrep, onDone }) {
  const inbound = !showPrep;
  const { t } = useT();
  const [form, setForm] = useState({
    sku: item.sku,
    product_name: item.product_name ?? "",
    fnsku: item.fnsku ?? "",
    upc: upc ?? "",
    prep_type: item.prep_type,
    custom_label: item.custom_label,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const save = async () => {
    const sku = form.sku.trim();
    if (!sku) return setError(t("newOrder.codes.asinMissing"));
    // Pick & Pack lines are tied to the client's inventory, so the database fixes both together.
    if (inbound) {
      const problem =
        (normalizeCode(sku) !== normalizeCode(item.sku) && asinProblem(sku)) ||
        (!form.product_name.trim() && "nameMissing") ||
        (normalizeCode(form.upc) !== normalizeCode(upc) && upcProblem(form.upc));
      if (problem) return setError(t(`newOrder.codes.${problem}`));
      setBusy(true);
      setError(null);
      const { error: err } = await supabase.rpc("correct_inbound_item", {
        p_item: item.id,
        p_sku: sku,
        p_name: form.product_name.trim(),
        p_upc: form.upc,
        p_old_upc: upc ?? null,
      });
      setBusy(false);
      return err ? setError(err.message) : onDone(true);
    }
    setBusy(true);
    setError(null);
    const { error: err } = await supabase
      .from("order_items")
      .update({
        sku,
        product_name: form.product_name.trim() || null,
        fnsku: form.fnsku.trim().toUpperCase() || null,
        prep_type: form.prep_type,
        custom_label: showPrep && form.custom_label,
      })
      .eq("id", item.id);
    if (err) {
      setBusy(false);
      return setError(err.message);
    }

    const code = form.upc.trim().toUpperCase().replace(/\s+/g, "");
    const old = (upc ?? "").toUpperCase();
    if (old && (old !== code || sku !== item.sku)) {
      await supabase.from("sku_barcodes").delete().eq("client_id", clientId).eq("code", old);
    }
    if (code) {
      const { error: upcErr } = await supabase
        .from("sku_barcodes")
        .upsert({ client_id: clientId, code, sku, kind: "upc" }, { onConflict: "client_id,code" });
      if (upcErr) {
        setBusy(false);
        return setError(upcErr.message);
      }
    }
    setBusy(false);
    onDone(true);
  };

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-gray-50 rounded-xl">
      <label className="text-[11px] font-semibold text-gray-400">{t("item.asin")}
        <input className={cellInput} value={form.sku} onChange={(e) => set("sku", e.target.value)} />
      </label>
      <label className="text-[11px] font-semibold text-gray-400">{t("item.productName")}
        <input className={cellInput} value={form.product_name} onChange={(e) => set("product_name", e.target.value)} />
      </label>
      {!inbound && (
        <label className="text-[11px] font-semibold text-gray-400">{t("item.fnsku")}
          <input className={`${cellInput} font-mono`} value={form.fnsku} onChange={(e) => set("fnsku", e.target.value)} placeholder="X00…" />
        </label>
      )}
      <label className="text-[11px] font-semibold text-gray-400">{t("item.upc")}
        <input className={`${cellInput} font-mono`} value={form.upc} onChange={(e) => set("upc", e.target.value)} inputMode="numeric" />
      </label>
      {showPrep && (
        <label className="text-[11px] font-semibold text-gray-400 sm:col-span-2">{t("item.prepType")}
          <select className={cellInput} value={form.prep_type} onChange={(e) => set("prep_type", e.target.value)}>
            {PREP_TYPES.map((p) => <option key={p} value={p}>{t(`prepType.${p}`)}</option>)}
          </select>
        </label>
      )}
      {showPrep && (
        <label className="sm:col-span-2 flex items-center gap-2 text-sm text-gray-700">
          <input type="checkbox" className="accent-third" checked={form.custom_label} onChange={(e) => set("custom_label", e.target.checked)} />
          {t("extras.custom_label")}
        </label>
      )}
      <div className="sm:col-span-2 flex items-center gap-2">
        <button type="button" onClick={save} disabled={busy} className={btnPrimary}>{busy ? t("common.saving") : t("common.save")}</button>
        <button type="button" onClick={() => onDone(false)} className={btnSecondary}>{t("common.cancel")}</button>
      </div>
      {error && <div className="sm:col-span-2"><ErrorBanner message={error} /></div>}
    </div>
  );
}

// Shelf where a Pick & Pack product is kept. It's saved on the client's product, so Inventory and the
// Pick List show it too.
function LocationButton({ item, location, onSaved }) {
  const { t } = useT();
  const [value, setValue] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error: err } = await supabase
      .from("products")
      .update({ location: value.trim().toUpperCase() || null })
      .eq("id", item.product_id);
    setBusy(false);
    if (err) return setError(err.message);
    setValue(null);
    onSaved();
  };

  if (value === null) {
    return (
      <button
        type="button"
        onClick={() => setValue(location ?? "")}
        className="mt-2 px-3 py-1.5 rounded-lg border border-third/30 text-xs font-semibold text-third hover:bg-third/5"
      >
        {location ? `${t("item.location")}: ${location}` : `+ ${t("item.addLocation")}`}
      </button>
    );
  }
  return (
    <form onSubmit={save} className="mt-2 flex flex-wrap items-center gap-2">
      <input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        autoFocus
        autoComplete="off"
        autoCapitalize="characters"
        placeholder="A-03-2"
        aria-label={t("item.location")}
        className="w-28 border border-gray-200 rounded-lg px-2 py-1.5 text-base sm:text-sm font-mono"
      />
      <button type="submit" disabled={busy} className="px-3 py-1.5 rounded-lg bg-primary text-white text-xs font-semibold disabled:opacity-50">
        {busy ? t("common.saving") : t("common.save")}
      </button>
      <button type="button" onClick={() => setValue(null)} className="px-1.5 py-1.5 text-xs font-semibold text-gray-500 hover:underline">
        {t("common.cancel")}
      </button>
      {error && <span className="basis-full text-xs text-red-600">{error}</span>}
    </form>
  );
}

// Correcting the FNSKU check count after an over-scan: admins save it directly, other staff send it
// to an admin with a reason.
function PreppedFix({ item, isAdmin, onDone }) {
  const { t } = useT();
  const [qty, setQty] = useState(String(item.prepped_qty));
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const save = async () => {
    if (!/^\d+$/.test(qty.trim())) return setError(t("prepFix.badQty"));
    if (Number(qty) === item.prepped_qty) return onDone(false);
    if (!isAdmin && !reason.trim()) return setError(t("prepFix.reasonMissing"));
    setBusy(true);
    setError(null);
    const { error: err } = isAdmin
      ? await supabase.rpc("set_prepped_qty", { p_item: item.id, p_qty: Number(qty), p_reason: reason.trim() || null })
      : await supabase.rpc("request_prepped_fix", { p_item: item.id, p_qty: Number(qty), p_reason: reason.trim() });
    setBusy(false);
    if (err) return setError(err.message);
    onDone(true);
  };

  return (
    <div className="space-y-3 p-3 bg-amber-50 rounded-xl">
      <p className="text-xs text-amber-900">{isAdmin ? t("prepFix.adminHelp", { sku: item.sku }) : t("prepFix.staffHelp", { sku: item.sku })}</p>
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-[11px] font-semibold text-gray-500">{t("item.prepped")}
          <input type="number" min="0" inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value)} className={`${cellInput} w-28 text-right`} />
        </label>
        <label className="flex-1 min-w-[12rem] text-[11px] font-semibold text-gray-500">{isAdmin ? t("prepFix.reasonOptional") : t("prepFix.reason")}
          <input value={reason} onChange={(e) => setReason(e.target.value)} className={cellInput} />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={save} disabled={busy} className={btnPrimary}>
          {busy ? t("common.saving") : isAdmin ? t("common.save") : t("prepFix.send")}
        </button>
        <button type="button" onClick={() => onDone(false)} className={btnSecondary}>{t("common.cancel")}</button>
        {error && <span className="text-xs text-red-600">{error}</span>}
      </div>
    </div>
  );
}

const toState = (items) =>
  Object.fromEntries(items.map((i) => [i.id, { received: i.received_qty ?? "", damaged: i.damaged_qty ?? 0 }]));

const ItemsTable = ({ items, editable, onSaved, showPrep = true, showPrepped = false, canEditItems = false, canFixPrepped = false, canSetLocation = false, isAdmin = false, clientId }) => {
  const { t } = useT();
  const [fixingId, setFixingId] = useState(null);
  const [fixSent, setFixSent] = useState(false);
  const [upcs, setUpcs] = useState({});
  const [editingId, setEditingId] = useState(null);

  // Known UPCs per SKU (staff only; RLS returns nothing to clients).
  const loadUpcs = useCallback(async () => {
    if (!clientId) return;
    const { data } = await supabase.from("sku_barcodes").select("code, sku").eq("client_id", clientId).eq("kind", "upc");
    setUpcs(Object.fromEntries((data ?? []).map((b) => [b.sku, b.code])));
  }, [clientId]);

  useEffect(() => {
    loadUpcs();
  }, [loadUpcs, items]);

  const [locations, setLocations] = useState({});
  const loadLocations = useCallback(async () => {
    const ids = items.map((i) => i.product_id).filter(Boolean);
    if (!canSetLocation || !ids.length) return;
    const { data } = await supabase.from("products").select("id, location").in("id", ids);
    setLocations(Object.fromEntries((data ?? []).map((p) => [p.id, p.location])));
  }, [items, canSetLocation]);

  useEffect(() => {
    loadLocations();
  }, [loadLocations]);

  const [counts, setCounts] = useState(() => toState(items));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => setCounts(toState(items)), [items]);

  const setCount = (id, key, value) => {
    setSaved(false);
    setCounts((c) => ({ ...c, [id]: { ...c[id], [key]: value } }));
  };

  const changed = items.filter((i) => {
    const c = counts[i.id];
    return c && (String(c.received) !== String(i.received_qty ?? "") || Number(c.damaged) !== (i.damaged_qty ?? 0));
  });

  const save = async () => {
    setSaving(true);
    setError(null);
    for (const i of changed) {
      const c = counts[i.id];
      const { error: err } = await supabase
        .from("order_items")
        .update({ received_qty: c.received === "" ? null : Number(c.received), damaged_qty: Number(c.damaged) || 0 })
        .eq("id", i.id);
      if (err) {
        setError(err.message);
        setSaving(false);
        return;
      }
    }
    setSaving(false);
    setSaved(true);
    onSaved?.();
  };

  const totals = items.reduce(
    (acc, i) => ({
      expected: acc.expected + i.expected_qty,
      received: acc.received + (i.received_qty ?? 0),
      damaged: acc.damaged + (i.damaged_qty ?? 0),
    }),
    { expected: 0, received: 0, damaged: 0 }
  );
  const counted = items.some((i) => i.received_qty != null);

  // Pieces shared by the phone cards and the table.
  const skuInfo = (i) => (
    <>
      <p className="font-semibold text-primary">
        {i.sku}
        {canEditItems && editingId !== i.id && (
          <button type="button" onClick={() => setEditingId(i.id)} className="ml-1 px-1.5 py-1 text-xs font-semibold text-third hover:underline">
            {t("item.edit")}
          </button>
        )}
      </p>
      <p className="text-xs text-gray-400">
        {[i.product_name, i.fnsku && `FNSKU ${i.fnsku}`, upcs[i.sku] && `UPC ${upcs[i.sku]}`, i.custom_label && t("extras.custom_label")]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {canSetLocation && i.product_id && <LocationButton item={i} location={locations[i.product_id]} onSaved={loadLocations} />}
    </>
  );
  const countField = (i, key, cls) => {
    const c = counts[i.id] ?? { received: "", damaged: 0 };
    if (editable) {
      return (
        <input
          type="number"
          min="0"
          inputMode="numeric"
          value={c[key]}
          onChange={(e) => setCount(i.id, key, e.target.value)}
          className={`${cls} border border-gray-200 rounded-lg px-2 py-2 text-right text-base`}
        />
      );
    }
    if (key === "received") {
      const mismatch = i.received_qty != null && i.received_qty !== i.expected_qty;
      return <span className={mismatch ? "text-red-600 font-semibold" : ""}>{i.received_qty ?? "—"}</span>;
    }
    return <span className={i.damaged_qty ? "text-red-600 font-semibold" : ""}>{i.damaged_qty || "—"}</span>;
  };
  const preppedCls = (i) =>
    `font-semibold ${i.prepped_qty > i.expected_qty ? "text-red-600" : i.prepped_qty === i.expected_qty ? "text-green-700" : "text-amber-700"}`;
  const preppedValue = (i) => (
    <span className="inline-flex items-center gap-1">
      <span className={preppedCls(i)}>{i.prepped_qty}/{i.expected_qty}</span>
      {canFixPrepped && fixingId !== i.id && (
        <button
          type="button"
          onClick={() => {
            setFixSent(false);
            setFixingId(i.id);
          }}
          className="px-1.5 py-1 text-xs font-semibold text-third hover:underline"
          aria-label={t("prepFix.open", { sku: i.sku })}
          title={t("prepFix.open", { sku: i.sku })}
        >
          ✎
        </button>
      )}
    </span>
  );
  const fixer = (i) => (
    <PreppedFix
      item={i}
      isAdmin={isAdmin}
      onDone={(changed) => {
        setFixingId(null);
        if (changed) {
          setFixSent(!isAdmin);
          onSaved?.();
        }
      }}
    />
  );
  const editor = (i) => (
    <ItemEditor
      item={i}
      upc={upcs[i.sku]}
      clientId={clientId}
      showPrep={showPrep}
      onDone={(saved) => {
        setEditingId(null);
        if (saved) onSaved?.();
      }}
    />
  );
  const stat = (label, value) => (
    <div className="min-w-0">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-400 mb-1">{label}</p>
      <div className="text-sm text-primary">{value}</div>
    </div>
  );

  return (
    <div>
      {/* Phones: one card per SKU so the count fields stay on screen without side scrolling. */}
      <ul className="sm:hidden divide-y divide-gray-100">
        {items.map((i) => (
          <li key={i.id} className="py-3 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">{skuInfo(i)}</div>
              {showPrep && <span className="text-xs text-gray-500 whitespace-nowrap pt-1">{t(`prepType.${i.prep_type}`)}</span>}
            </div>
            <div className={`grid gap-2 items-end ${showPrepped ? "grid-cols-4" : "grid-cols-3"}`}>
              {stat(t("item.expected"), <span className="font-medium">{i.expected_qty}</span>)}
              {stat(t("item.received"), countField(i, "received", "w-full"))}
              {stat(t("item.damaged"), countField(i, "damaged", "w-full"))}
              {showPrepped && stat(t("item.prepped"), preppedValue(i))}
            </div>
            {editingId === i.id && editor(i)}
            {fixingId === i.id && fixer(i)}
          </li>
        ))}
        <li className="pt-3 flex justify-between text-sm font-bold text-primary">
          <span>{t("item.total")}</span>
          <span>
            {counted ? <span className={totals.received !== totals.expected ? "text-red-600" : ""}>{totals.received}</span> : "—"} / {totals.expected}
          </span>
        </li>
      </ul>

      <div className="hidden sm:block overflow-x-auto -mx-5 px-5">
        <table className="w-full text-sm min-w-[560px]">
          <thead>
            <tr className="text-left text-[11px] uppercase tracking-wide text-gray-400">
              <th className="py-2 pr-3 font-semibold">{t("item.asin")}</th>
              {showPrep && <th className="py-2 pr-3 font-semibold">{t("item.prepType")}</th>}
              <th className="py-2 pr-3 font-semibold text-right">{t("item.expected")}</th>
              <th className="py-2 pr-3 font-semibold text-right">{t("item.received")}</th>
              <th className="py-2 font-semibold text-right">{t("item.damaged")}</th>
              {showPrepped && <th className="py-2 pl-3 font-semibold text-right">{t("item.prepped")}</th>}
            </tr>
          </thead>
          <tbody>
            {items.map((i) => (
              <Fragment key={i.id}>
                <tr className="border-t border-gray-100 align-middle">
                  <td className="py-3 pr-3">{skuInfo(i)}</td>
                  {showPrep && <td className="py-3 pr-3 text-gray-600">{t(`prepType.${i.prep_type}`)}</td>}
                  <td className="py-3 pr-3 text-right font-medium">{i.expected_qty}</td>
                  <td className="py-3 pr-3 text-right">{countField(i, "received", "w-24")}</td>
                  <td className="py-3 text-right">{countField(i, "damaged", "w-20")}</td>
                  {showPrepped && <td className="py-3 pl-3 text-right whitespace-nowrap">{preppedValue(i)}</td>}
                </tr>
                {editingId === i.id && (
                  <tr>
                    <td colSpan={4 + (showPrep ? 1 : 0) + (showPrepped ? 1 : 0)} className="pb-3">
                      {editor(i)}
                    </td>
                  </tr>
                )}
                {fixingId === i.id && (
                  <tr>
                    <td colSpan={4 + (showPrep ? 1 : 0) + (showPrepped ? 1 : 0)} className="pb-3">
                      {fixer(i)}
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-gray-200 font-bold text-primary">
              <td className="py-3" colSpan={showPrep ? 2 : 1}>{t("item.total")}</td>
              <td className="py-3 pr-3 text-right">{totals.expected}</td>
              <td className={`py-3 pr-3 text-right ${counted && totals.received !== totals.expected ? "text-red-600" : ""}`}>
                {counted ? totals.received : "—"}
              </td>
              <td className="py-3 text-right">{totals.damaged || "—"}</td>
              {showPrepped && <td className="py-3 pl-3 text-right">{items.reduce((n, i) => n + i.prepped_qty, 0)}</td>}
            </tr>
          </tfoot>
        </table>
      </div>

      {fixSent && <p className="mt-3 text-sm text-green-600">{t("prepFix.sent")}</p>}
      {editable && (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button type="button" onClick={save} disabled={saving || changed.length === 0} className={btnPrimary}>
            {saving ? t("common.saving") : t("item.saveCount")}
          </button>
          {saved && <span className="text-sm text-green-600">{t("common.saved")}</span>}
          {counted && totals.received !== totals.expected && (
            <span className="text-sm text-red-600">{t("item.mismatchHint")}</span>
          )}
        </div>
      )}
      {error && <div className="mt-3"><ErrorBanner message={error} /></div>}
    </div>
  );
};

export default ItemsTable;
