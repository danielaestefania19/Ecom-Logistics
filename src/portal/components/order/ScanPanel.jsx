import { useCallback, useEffect, useState } from "react";
import { supabase } from "../../../lib/supabaseClient";
import { useT } from "../../i18n";
import { beep } from "../../lib/beep";
import { matchFnsku, matchReceiving, normalizeCode, parseScanQty, scanModeFor } from "../../lib/scan";
import { btnPrimary, btnSecondary, ErrorBanner } from "../ui";
import ScanInput from "../scan/ScanInput";

// Step 2: how many units of the scanned product. It adds to what was already counted, so an order
// that arrives in parts can be scanned again.
function QuantityStep({ item, upc, mode, newCode, warning, busy, onSave, onCode, onCancel }) {
  const { t } = useT();
  const [qty, setQty] = useState("");
  const [problem, setProblem] = useState(null);
  const counted = (mode === "prep" ? item.prepped_qty : item.received_qty) ?? 0;
  const left = Math.max(item.expected_qty - counted, 0);
  const parsed = parseScanQty(qty);
  const total = counted + (parsed.qty ?? 0);

  const submit = (e) => {
    e.preventDefault();
    if (busy) return;
    // The next product was scanned before saving this one: never take a barcode as a quantity.
    if (parsed.code) return onCode(parsed.code);
    if (!parsed.qty) return setProblem(t("scan.qtyMissing"));
    onSave(parsed.qty);
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      {warning && <p className="text-sm font-semibold text-amber-900 bg-amber-50 border border-amber-300 rounded-xl px-4 py-3" role="alert">{warning}</p>}
      <div className="bg-gray-50 rounded-2xl p-4">
        <p className="text-base font-bold text-primary">{item.product_name || item.sku}</p>
        <p className="text-xs text-gray-500 mt-0.5 break-words">
          {[item.product_name && `ASIN ${item.sku}`, upc && `UPC ${upc}`, mode === "prep" && item.fnsku && `FNSKU ${item.fnsku}`].filter(Boolean).join(" · ")}
        </p>
        <p className="text-sm text-gray-700 mt-2">
          {t("scan.expected", { n: item.expected_qty })}
          {counted > 0 && ` · ${t(`scan.already.${mode}`, { n: counted })}`}
        </p>
        {newCode && <p className="text-xs text-amber-800 mt-2">{t(mode === "prep" ? "scan.willLinkFnsku" : "scan.willLink", { code: newCode })}</p>}
      </div>

      <div>
        <label htmlFor="scan-qty" className="block text-sm font-bold text-primary mb-1.5">{t(`scan.qty.${mode}`)}</label>
        <div className="flex flex-wrap items-center gap-3">
          <input
            id="scan-qty"
            value={qty}
            onChange={(e) => {
              setProblem(null);
              setQty(e.target.value);
            }}
            autoFocus
            autoComplete="off"
            inputMode="numeric"
            className="w-36 border-2 border-third/40 focus:border-third rounded-2xl px-4 py-3 text-2xl font-bold text-center text-primary focus:outline-none focus:ring-4 focus:ring-third/15"
          />
          {left > 0 && (
            <button type="button" onClick={() => { setProblem(null); setQty(String(left)); }} className="text-sm font-semibold text-third hover:underline py-2">
              {t(counted > 0 ? "scan.fillRest" : "scan.fillAll", { n: left })}
            </button>
          )}
        </div>
        {problem && <p className="text-sm text-red-600 mt-2" role="alert">{problem}</p>}
        {parsed.qty && (counted > 0 || total > item.expected_qty) ? (
          <p className={`text-sm mt-2 ${total > item.expected_qty ? "font-semibold text-amber-700" : "text-gray-600"}`}>
            {t(total > item.expected_qty ? "scan.totalOver" : "scan.total", { n: total, of: item.expected_qty })}
          </p>
        ) : null}
      </div>

      <div className="flex gap-2">
        <button type="submit" disabled={busy} className={btnPrimary}>{busy ? t("common.saving") : t("common.save")}</button>
        <button type="button" onClick={onCancel} disabled={busy} className={btnSecondary}>{t("common.cancel")}</button>
      </div>
    </form>
  );
}

// Two steps at every stage: scan (or type) the code, then enter the quantity. Receiving goes by UPC
// and prep by the FNSKU label. A code nobody has seen is linked to its product once.
const ScanPanel = ({ order, onChanged }) => {
  const { t } = useT();
  const mode = scanModeFor(order);
  const [aliases, setAliases] = useState([]);
  const [picked, setPicked] = useState(null); // { id, newCode, warning }
  const [unknown, setUnknown] = useState(null);
  const [result, setResult] = useState(null);
  const [last, setLast] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const loadAliases = useCallback(async () => {
    const { data } = await supabase.from("sku_barcodes").select("code, sku, kind").eq("client_id", order.client_id);
    setAliases(data ?? []);
  }, [order.client_id]);

  // Reload with the order too, so a UPC edited in the products table is recognized right away.
  useEffect(() => {
    loadAliases();
  }, [loadAliases, order.order_items]);

  useEffect(() => {
    setPicked(null);
    setUnknown(null);
    setLast(null);
    setResult(null);
  }, [mode]);

  const field = mode === "prep" ? "prepped" : "received";
  const item = picked && order.order_items.find((i) => i.id === picked.id);
  const upcOf = (i) => aliases.find((a) => a.sku === i.sku && a.kind !== "fnsku")?.code;

  const onScan = (code, warning = null) => {
    setError(null);
    setResult(null);
    setLast(null);
    setUnknown(null);
    setPicked(null);
    const match =
      mode === "prep" ? matchFnsku(code, order.order_items, aliases) : { item: matchReceiving(code, order.order_items, aliases) };
    if (match.item && !match.error) {
      beep(!warning);
      return setPicked({ id: match.item.id, warning });
    }
    beep(false);
    // Scanned into the quantity box: digits already typed there may be glued to the code, so an
    // unknown one is never offered for linking. Ask for a clean scan instead.
    if (warning) return setResult({ tone: "warn", text: `${warning} ${t("scan.scanAgain")}` });
    if (match.error === "notFnsku") return setResult({ tone: "error", text: t("scan.notFnsku", { sku: match.item.product_name || match.item.sku }) });
    setUnknown({ code });
  };

  const change = async (target, delta) => {
    const { data, error: err } = await supabase.rpc("scan_increment", { p_item: target.id, p_field: field, p_delta: delta });
    if (err) throw err;
    return data[0][`${field}_qty`];
  };

  const save = async (qty) => {
    setBusy(true);
    setError(null);
    try {
      if (picked.newCode) {
        const { error: err } =
          mode === "prep"
            ? await supabase.from("order_items").update({ fnsku: picked.newCode }).eq("id", item.id)
            : await supabase
                .from("sku_barcodes")
                .upsert({ client_id: order.client_id, code: picked.newCode, sku: item.sku, kind: "upc" }, { onConflict: "client_id,code" });
        if (err) throw err;
      }
      const n = await change(item, qty);
      const over = n > item.expected_qty;
      beep(!over);
      setLast({ item, qty });
      setResult({
        tone: over ? "warn" : "ok",
        text: t(over ? "scan.savedOver" : "scan.saved", { product: item.product_name || item.sku, n, of: item.expected_qty }),
      });
      setPicked(null);
      onChanged();
    } catch (err) {
      beep(false);
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const undo = async () => {
    setBusy(true);
    setError(null);
    try {
      const n = await change(last.item, -last.qty);
      setResult({ tone: "warn", text: t("scan.undone", { product: last.item.product_name || last.item.sku, n, of: last.item.expected_qty }) });
      setLast(null);
      onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (!mode) return null;

  return (
    <div className="space-y-4">
      {item ? (
        <QuantityStep
          key={item.id}
          item={item}
          upc={upcOf(item)}
          mode={mode}
          newCode={picked.newCode}
          warning={picked.warning}
          busy={busy}
          onSave={save}
          onCode={(code) => onScan(code, t("scan.notSaved", { product: item.product_name || item.sku }))}
          onCancel={() => { setPicked(null); setError(null); }}
        />
      ) : unknown ? (
        <div className="space-y-3">
          <p className="text-sm font-semibold text-primary">{t("scan.whichProduct", { code: unknown.code })}</p>
          <ul className="space-y-2">
            {order.order_items.map((i) => (
              <li key={i.id}>
                <button
                  type="button"
                  onClick={() => { setPicked({ id: i.id, newCode: unknown.code }); setUnknown(null); }}
                  className="w-full text-left border border-gray-200 hover:border-third rounded-xl px-4 py-3"
                >
                  <span className="block text-sm font-semibold text-primary">{i.product_name || i.sku}</span>
                  <span className="block text-xs text-gray-500 break-words">
                    {[`ASIN ${i.sku}`, upcOf(i) && `UPC ${upcOf(i)}`, i.fnsku && `FNSKU ${i.fnsku}`].filter(Boolean).join(" · ")}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <button type="button" onClick={() => setUnknown(null)} className={btnSecondary}>{t("common.cancel")}</button>
        </div>
      ) : (
        <>
          <ScanInput onScan={(code) => onScan(normalizeCode(code))} result={result} busy={busy} placeholder={t(`scan.placeholderFor.${mode}`)} />
          {last && (
            <button type="button" onClick={undo} disabled={busy} className="text-sm font-semibold text-gray-500 hover:text-red-600 underline">
              {t("scan.undo")}
            </button>
          )}
        </>
      )}
      {error && <ErrorBanner message={error} />}
    </div>
  );
};

export default ScanPanel;
