import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import type { SupabaseClient } from "jsr:@supabase/supabase-js@2";
import { adminClient, json } from "../_shared/http.ts";
import { escapeHtml, layout, plainText, PORTAL_URL, SALES_EMAIL, sendEmail } from "../_shared/email.ts";

// Called only by database triggers through pg_net (verify_jwt = false), authenticated by the
// shared secret in portal_config.notify_hook_secret.
type Lang = "en" | "es";
type Built = { to: string; cc?: string[]; subject: string; replyTo?: string; content: Parameters<typeof layout>[0] };

const NOTE_CODES = new Set([
  "order_submitted", "carrier_delivered", "stripe_invoiced", "stripe_paid", "stage_reverted", "received_counts_accepted", "quote_accepted",
]);

const FOOTER: Record<Lang, string> = {
  en: "You're receiving this because you have an account in the Ecom Logistics client portal. Reply to this email to reach our team.",
  es: "Recibes este correo porque tienes una cuenta en el portal de clientes de Ecom Logistics. Responde a este correo para hablar con nuestro equipo.",
};

const ORDER_COPY: Record<Lang, Record<string, (n: number, threePl: boolean) => [string, string]>> = {
  en: {
    submitted_quote: (n) => [`We received your order #${n}`, "Our team will review it and send you a quote shortly."],
    submitted: (n, t) => [
      `We received your order #${n}`,
      t ? "We'll let you know as soon as your inventory arrives at our warehouse." : "We'll let you know as soon as your shipment arrives at our warehouse.",
    ],
    received: (n) => [`Your shipment for order #${n} arrived`, "It's at our warehouse in Hayward. We're counting and inspecting the units now."],
    discrepancy: (n) => [`Order #${n}: the count doesn't match`, "What we received differs from what the order expected. Please review the details in the portal so we can continue."],
    prepped: (n) => [`Order #${n} is prepped`, "Your units are labeled and ready to ship."],
    in_storage: (n, t) =>
      t
        ? [`Inventory from order #${n} is available`, "Your units are now in stock at our warehouse and ready for fulfillment."]
        : [`Order #${n} is in storage`, "Your prepped units are stored at our warehouse until you're ready to send them."],
    shipped: (n) => [`Order #${n} shipped to Amazon`, "Your shipment left our warehouse on its way to the fulfillment center."],
    cancelled: (n) => [`Order #${n} was cancelled`, "If this wasn't expected, just reply to this email."],
  },
  es: {
    submitted_quote: (n) => [`Recibimos tu orden #${n}`, "Nuestro equipo la revisará y te enviará una cotización pronto."],
    submitted: (n, t) => [
      `Recibimos tu orden #${n}`,
      t ? "Te avisaremos en cuanto tu inventario llegue a nuestro almacén." : "Te avisaremos en cuanto tu envío llegue a nuestro almacén.",
    ],
    received: (n) => [`Llegó tu envío de la orden #${n}`, "Ya está en nuestro almacén en Hayward. Estamos contando e inspeccionando las unidades."],
    discrepancy: (n) => [`Orden #${n}: el conteo no coincide`, "Lo que recibimos es distinto de lo esperado en la orden. Revisa los detalles en el portal para que podamos continuar."],
    prepped: (n) => [`La orden #${n} está preparada`, "Tus unidades están etiquetadas y listas para enviar."],
    in_storage: (n, t) =>
      t
        ? [`El inventario de la orden #${n} está disponible`, "Tus unidades ya están en stock en nuestro almacén, listas para fulfillment."]
        : [`La orden #${n} está en storage`, "Tus unidades preparadas quedan almacenadas hasta que estés listo para enviarlas."],
    shipped: (n) => [`La orden #${n} salió hacia Amazon`, "Tu envío salió de nuestro almacén rumbo al centro de Amazon."],
    cancelled: (n) => [`La orden #${n} fue cancelada`, "Si no lo esperabas, responde a este correo."],
  },
};

const UI: Record<Lang, Record<string, string>> = {
  en: { view: "View order", note: "Note from our team", reason: "Reason", hi: "Hi", carrier: "Carrier", tracking: "Tracking number", recipient: "Recipient" },
  es: { view: "Ver orden", note: "Nota de nuestro equipo", reason: "Razón", hi: "Hola", carrier: "Carrier", tracking: "Número de tracking", recipient: "Destinatario" },
};

const lang = (v: unknown): Lang => (v === "es" ? "es" : "en");
const greeting = (l: Lang, name?: string | null) => `${UI[l].hi}${name ? ` ${escapeHtml(name.split(" ")[0])}` : ""},`;

async function buildOrderStage(admin: SupabaseClient, id: string): Promise<Built | null> {
  const { data: ev } = await admin
    .from("order_events")
    .select("note, to_stage, orders(id, order_number, type, stage, clients(email, full_name, language, notify_orders))")
    .eq("id", id)
    .single();
  const order = ev?.orders as any;
  const client = order?.clients;
  if (!ev || !client?.email || client.notify_orders === false) return null;

  const l = lang(client.language);
  const threePl = order.type === "3pl";
  const key = ev.note === "order_submitted" ? (ev.to_stage === "quote" ? "submitted_quote" : "submitted") : ev.to_stage;
  const copy = ORDER_COPY[l][key];
  if (!copy) return null;
  const [heading, body] = copy(order.order_number, threePl);
  const note = ev.note && !NOTE_CODES.has(ev.note) ? ev.note : null;

  return {
    to: client.email,
    subject: heading,
    content: {
      heading,
      paragraphs: [greeting(l, client.full_name), escapeHtml(body)],
      rows: note ? [[ev.to_stage === "cancelled" ? UI[l].reason : UI[l].note, note]] : undefined,
      cta: { label: UI[l].view, url: `${PORTAL_URL}/orders/${order.id}` },
      footer: FOOTER[l],
    },
  };
}

async function buildFulfillment(admin: SupabaseClient, id: string): Promise<Built | null> {
  const { data: ev } = await admin
    .from("fulfillment_events")
    .select("note, to_status, fulfillment_orders(id, number, recipient_name, carrier, tracking_number, clients(email, full_name, language, notify_orders))")
    .eq("id", id)
    .single();
  const f = ev?.fulfillment_orders as any;
  const client = f?.clients;
  if (!ev || !client?.email || client.notify_orders === false) return null;

  const l = lang(client.language);
  const es = l === "es";
  const shipped = ev.to_status === "shipped";
  const heading = shipped
    ? (es ? `El pedido #${f.number} fue enviado` : `Order #${f.number} shipped`)
    : (es ? `El pedido #${f.number} está en espera` : `Order #${f.number} is on hold`);
  const body = shipped
    ? (es ? "Empacamos y enviamos el pedido de tu cliente." : "We packed and shipped your customer's order.")
    : (es ? "Pausamos este pedido. Revisa la nota y responde a este correo si necesitas cambiar algo." : "We paused this order. Check the note and reply to this email if anything needs to change.");
  const rows: [string, string][] = [[UI[l].recipient, f.recipient_name]];
  if (shipped && f.carrier) rows.push([UI[l].carrier, f.carrier]);
  if (shipped && f.tracking_number) rows.push([UI[l].tracking, f.tracking_number]);
  if (ev.note) rows.push([UI[l].note, ev.note]);

  return {
    to: client.email,
    subject: heading,
    content: {
      heading,
      paragraphs: [greeting(l, client.full_name), escapeHtml(body)],
      rows,
      cta: { label: UI[l].view, url: `${PORTAL_URL}/fulfillment/${f.id}` },
      footer: FOOTER[l],
    },
  };
}

const SERVICE_NAMES: Record<string, string> = { prep: "FBA Prep", "3pl": "3PL", ltl: "LTL" };

// Extra recipients for new-lead alerts: comma-separated addresses in portal_config.lead_notify_cc.
// Kept in the database, not here, because this repo is public. Malformed entries are dropped so a
// typo can never block the alert to sales.
async function leadCc(admin: SupabaseClient): Promise<string[]> {
  const { data } = await admin.from("portal_config").select("value").eq("key", "lead_notify_cc").maybeSingle();
  return String(data?.value ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s));
}

// Internal alert, in Spanish; replying goes straight to the lead.
async function buildLead(admin: SupabaseClient, id: string): Promise<Built | null> {
  const { data: lead } = await admin.from("leads").select("*").eq("id", id).single();
  if (!lead) return null;
  const name = [lead.first_name, lead.last_name].filter(Boolean).join(" ");
  const who = lead.company || name || lead.email;
  const fields: [string, string | null | undefined][] = [
    ["Nombre", name],
    ["Empresa", lead.company],
    ["Email", lead.email],
    ["Teléfono", lead.phone],
    ["WhatsApp", lead.whatsapp],
    ["Contacto preferido", lead.preferred_contact],
    ["Servicio", (lead.services ?? []).map((s: string) => SERVICE_NAMES[s] ?? s).join(", ")],
    ["Canales", (lead.sales_channels ?? []).join(", ")],
    ["Unidades / mes", lead.units_per_month?.toString()],
    ["Envíos / mes", lead.shipments_per_month?.toString()],
    ["Categoría", lead.product_category],
    ["Sitio web", lead.website],
    ["Ubicación", [lead.city, lead.state].filter(Boolean).join(", ")],
    ["Idioma", lead.language === "es" ? "Español" : lead.language === "en" ? "Inglés" : null],
    ["Nos conoció por", lead.heard_from],
  ];
  const rows = fields.filter((r): r is [string, string] => !!r[1]);

  return {
    to: SALES_EMAIL,
    cc: await leadCc(admin),
    replyTo: lead.email ?? undefined,
    subject: `Nuevo lead #${lead.number}: ${who}`,
    content: {
      heading: `Nuevo lead #${lead.number}`,
      paragraphs: [
        `${escapeHtml(who)} llenó el formulario de la web. Responde a este correo para escribirle directamente.`,
        ...(lead.message ? [`<em>“${escapeHtml(lead.message)}”</em>`] : []),
      ],
      rows,
      cta: { label: "Abrir lead en el portal", url: `${PORTAL_URL}/leads/${lead.id}` },
      footer: "Aviso automático del portal de Ecom Logistics.",
    },
  };
}

const WELCOME: Record<Lang, { subject: string; intro: string; ask: string; questions: string[]; close: string; cta: string; footer: string }> = {
  en: {
    subject: "Thanks for contacting Ecom Logistics",
    intro: "Thanks for reaching out! We received your request and someone from our team will contact you shortly.",
    ask: "To prepare a proposal that fits your business, could you reply to this email with:",
    questions: [
      "What products do you sell, and how many SKUs?",
      "Do you work with another prep center or 3PL today, or do you handle it yourself?",
      "When would you like to send your first shipment?",
    ],
    close: "Talk soon,<br>The Ecom Logistics team",
    cta: "See our pricing",
    footer: "You're receiving this because you filled out the form at ecomlogisticsus.com. Phone: +1 (341) 208-9445.",
  },
  es: {
    subject: "Gracias por contactar a Ecom Logistics",
    intro: "¡Gracias por escribirnos! Recibimos tu solicitud y pronto alguien de nuestro equipo se pondrá en contacto contigo.",
    ask: "Para preparar una propuesta a la medida de tu negocio, ¿podrías responder este correo con:",
    questions: [
      "¿Qué productos vendes y cuántos SKUs manejas?",
      "¿Trabajas hoy con otro prep center o 3PL, o lo haces tú mismo?",
      "¿Cuándo te gustaría enviar tu primer envío?",
    ],
    close: "Saludos,<br>El equipo de Ecom Logistics",
    cta: "Ver nuestros precios",
    footer: "Recibes este correo porque llenaste el formulario en ecomlogisticsus.com. Teléfono: +1 (341) 208-9445.",
  },
};

// First touch to the prospect; their reply lands in sales@ and the team takes it from there.
async function buildLeadWelcome(admin: SupabaseClient, id: string): Promise<Built | null> {
  const { data: lead } = await admin.from("leads").select("email, first_name, language").eq("id", id).single();
  if (!lead?.email) return null;
  const l = lang(lead.language);
  const w = WELCOME[l];
  return {
    to: lead.email,
    subject: w.subject,
    content: {
      heading: w.subject,
      paragraphs: [
        greeting(l, lead.first_name).replace(/,$/, l === "es" ? ", ¿cómo estás?" : ", how are you?"),
        escapeHtml(w.intro),
        `${escapeHtml(w.ask)}<br>${w.questions.map((q) => `• ${escapeHtml(q)}`).join("<br>")}`,
        w.close,
      ],
      cta: { label: w.cta, url: "https://ecomlogisticsus.com/pricing" },
      footer: w.footer,
    },
  };
}

async function loadRelease(admin: SupabaseClient, id: string) {
  const { data } = await admin
    .from("storage_releases")
    .select("id, number, notes, tracking, orders(id, order_number, clients(email, full_name, company, language)), storage_release_lines(qty, order_items(sku, product_name))")
    .eq("id", id)
    .single();
  return data as any;
}

const releaseRows = (r: any): [string, string][] =>
  (r.storage_release_lines ?? []).map((l: any) => [l.order_items.sku, `${l.qty}${l.order_items.product_name ? ` · ${l.order_items.product_name}` : ""}`]);

// Internal, in Spanish: a client asked to send stored units out.
async function buildReleaseRequested(admin: SupabaseClient, id: string): Promise<Built | null> {
  const r = await loadRelease(admin, id);
  if (!r) return null;
  const client = r.orders.clients;
  const who = client.company || client.full_name || client.email;
  return {
    to: SALES_EMAIL,
    replyTo: client.email ?? undefined,
    subject: `Envío desde storage #${r.number} · Orden #${r.orders.order_number} · ${who}`,
    content: {
      heading: `${who} pidió enviar mercancía desde storage`,
      paragraphs: [
        `Solicitud #${r.number} de la orden #${r.orders.order_number}. Prepárala y márcala como enviada en el portal.`,
        ...(r.notes ? [`<em>“${escapeHtml(r.notes)}”</em>`] : []),
      ],
      rows: releaseRows(r),
      cta: { label: "Abrir orden en el portal", url: `${PORTAL_URL}/orders/${r.orders.id}` },
      footer: "Aviso automático del portal de Ecom Logistics.",
    },
  };
}

async function buildReleaseShipped(admin: SupabaseClient, id: string): Promise<Built | null> {
  const r = await loadRelease(admin, id);
  const client = r?.orders?.clients;
  if (!r || !client?.email) return null;
  const l = lang(client.language);
  const es = l === "es";
  const rows = releaseRows(r);
  if (r.tracking) rows.push([UI[l].tracking, r.tracking]);
  return {
    to: client.email,
    subject: es ? `Enviamos tus unidades desde storage (#${r.number})` : `Your stored units shipped (#${r.number})`,
    content: {
      heading: es ? `Salió tu envío desde storage #${r.number}` : `Your storage shipment #${r.number} is on its way`,
      paragraphs: [
        greeting(l, client.full_name),
        escapeHtml(
          es
            ? `Enviamos estas unidades de tu orden #${r.orders.order_number} que estaban en storage.`
            : `We shipped these units from storage for your order #${r.orders.order_number}.`,
        ),
      ],
      rows,
      cta: { label: UI[l].view, url: `${PORTAL_URL}/orders/${r.orders.id}` },
      footer: FOOTER[l],
    },
  };
}

// Internal, in Spanish: the client cancelled their own order from the portal.
async function buildClientCancelled(admin: SupabaseClient, id: string): Promise<Built | null> {
  const { data: o } = await admin
    .from("orders")
    .select("id, order_number, clients(email, full_name, company), order_events(to_stage, note, created_at)")
    .eq("id", id)
    .single();
  if (!o) return null;
  const client = (o as any).clients;
  const who = client.company || client.full_name || client.email;
  const reason = ((o as any).order_events ?? [])
    .filter((e: any) => e.to_stage === "cancelled")
    .sort((a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())[0]?.note;
  return {
    to: SALES_EMAIL,
    replyTo: client.email ?? undefined,
    subject: `${who} canceló la orden #${o.order_number}`,
    content: {
      heading: `${who} canceló la orden #${o.order_number}`,
      paragraphs: ["El cliente canceló la orden desde el portal antes de que llegara la mercancía."],
      rows: reason ? [["Razón", reason]] : undefined,
      cta: { label: "Abrir orden en el portal", url: `${PORTAL_URL}/orders/${o.id}` },
      footer: "Aviso automático del portal de Ecom Logistics.",
    },
  };
}

// The packing list the client needs to build the Amazon shipment. The id is "<order id>@<send time>"
// so every re-send is its own email.
async function buildPackingList(admin: SupabaseClient, ref: string): Promise<Built | null> {
  const { data: o } = await admin
    .from("orders")
    .select("id, order_number, clients(email, full_name, language), packing_boxes(kind, qty, length_in, width_in, height_in, weight_lb, position, packing_box_contents(units, order_items(sku)))")
    .eq("id", ref.split("@")[0])
    .single();
  const order = o as any;
  const client = order?.clients;
  if (!order || !client?.email) return null;
  const l = lang(client.language);
  const es = l === "es";
  const boxes = [...(order.packing_boxes ?? [])].sort((a: any, b: any) => a.position - b.position);
  const unit = (kind: string, n: number) =>
    kind === "pallet" ? (n > 1 ? "Pallets" : "Pallet") : es ? (n > 1 ? "Cajas" : "Caja") : n > 1 ? "Boxes" : "Box";
  const rows: [string, string][] = boxes.map((b: any) => [
    `${b.qty} × ${unit(b.kind, b.qty)}`,
    `${b.length_in} × ${b.width_in} × ${b.height_in} in · ${b.weight_lb} lb ${es ? "c/u" : "each"} · ` +
      b.packing_box_contents.map((c: any) => `${c.order_items.sku} × ${c.units}`).join(", "),
  ]);
  const count = boxes.reduce((n: number, b: any) => n + b.qty, 0);
  const weight = boxes.reduce((n: number, b: any) => n + b.qty * Number(b.weight_lb), 0);
  rows.push(["Total", `${count} · ${weight.toFixed(1)} lb`]);
  const heading = es ? `Packing list de tu orden #${order.order_number}` : `Packing list for your order #${order.order_number}`;
  return {
    to: client.email,
    subject: heading,
    content: {
      heading,
      paragraphs: [
        greeting(l, client.full_name),
        escapeHtml(
          es
            ? "Tu orden está preparada. Usa estas medidas y pesos para crear el shipment en Amazon y luego sube en tu orden los labels 4×6 (etiquetas FBA de las cajas y del carrier)."
            : "Your order is prepped. Use these dimensions and weights to create the shipment in Amazon, then upload the 4×6 labels (FBA box labels and carrier labels) in your order.",
        ),
      ],
      rows,
      cta: { label: es ? "Subir labels" : "Upload labels", url: `${PORTAL_URL}/orders/${order.id}` },
      footer: FOOTER[l],
    },
  };
}

// Internal, in Spanish: the client uploaded labels after getting the packing list.
async function buildLabelsUploaded(admin: SupabaseClient, id: string): Promise<Built | null> {
  const { data: f } = await admin
    .from("order_files")
    .select("file_name, orders(id, order_number, clients(email, full_name, company))")
    .eq("id", id)
    .single();
  const order = (f as any)?.orders;
  if (!order) return null;
  const client = order.clients;
  const who = client.company || client.full_name || client.email;
  return {
    to: SALES_EMAIL,
    replyTo: client.email ?? undefined,
    subject: `${who} subió labels para la orden #${order.order_number}`,
    content: {
      heading: `${who} subió labels para la orden #${order.order_number}`,
      paragraphs: ["Ya puedes imprimirlos y preparar el envío a Amazon."],
      rows: [["Archivo", (f as any).file_name]],
      cta: { label: "Abrir orden en el portal", url: `${PORTAL_URL}/orders/${order.id}` },
      footer: "Aviso automático del portal de Ecom Logistics.",
    },
  };
}

const money = (cents: number) => `$${(cents / 100).toFixed(2)}`;

// Internal, in Spanish: a staff member asks an admin to change an order's units or to correct its
// FNSKU check count.
async function buildChangeRequested(admin: SupabaseClient, id: string): Promise<Built | null> {
  const { data: req } = await admin
    .from("order_change_requests")
    .select("items, reason, kind, requested_by, orders(id, order_number, clients(company, full_name, email), order_items(id, sku, expected_qty, prepped_qty))")
    .eq("id", id)
    .single();
  const r = req as any;
  if (!r) return null;
  const order = r.orders;
  const byId = Object.fromEntries((order.order_items ?? []).map((i: any) => [i.id, i]));
  const prepped = r.kind === "prepped";
  const rows: [string, string][] = (r.items ?? []).map((l: any) => {
    const item = l.id ? byId[l.id] : null;
    if (item && prepped) return [item.sku, `Chequeo FNSKU ${item.prepped_qty} → ${l.prepped_qty}`];
    if (item && l.remove) return [item.sku, "Quitar de la orden"];
    if (item) return [item.sku, `${item.expected_qty} → ${l.expected_qty}`];
    return [l.sku, `Nuevo · ${l.expected_qty} unidades`];
  });
  const { data: who } = await admin.from("clients").select("full_name, email").eq("id", r.requested_by).maybeSingle();
  const client = order.clients;
  return {
    to: SALES_EMAIL,
    subject: prepped
      ? `Solicitud de corrección del chequeo FNSKU · Orden #${order.order_number}`
      : `Solicitud de cambio de unidades · Orden #${order.order_number}`,
    content: {
      heading: prepped
        ? `Aprobar corrección del chequeo FNSKU en la orden #${order.order_number}`
        : `Aprobar cambio de unidades en la orden #${order.order_number}`,
      paragraphs: [
        escapeHtml(
          `${who?.full_name || who?.email || "Alguien del staff"} pidió ${prepped ? "corregir el chequeo FNSKU" : "cambiar las unidades"} de la orden de ${client.company || client.full_name || client.email}. Un admin debe aprobarlo en el portal.`,
        ),
        `<em>“${escapeHtml(r.reason)}”</em>`,
      ],
      rows,
      cta: { label: "Revisar en el portal", url: `${PORTAL_URL}/orders/${order.id}` },
      footer: "Aviso automático del portal de Ecom Logistics.",
    },
  };
}

async function loadQuote(admin: SupabaseClient, ref: string) {
  const { data } = await admin
    .from("orders")
    .select("id, order_number, quote_status, quote_response, clients(email, full_name, company, language), order_quote_lines(description, quantity, unit_amount, position)")
    .eq("id", ref.split("@")[0])
    .single();
  return data as any;
}

const quoteRows = (o: any): [string, string][] => {
  const lines = [...(o.order_quote_lines ?? [])].sort((a: any, b: any) => a.position - b.position);
  const total = lines.reduce((n: number, l: any) => n + Number(l.quantity) * Number(l.unit_amount), 0);
  return [
    ...lines.map((l: any): [string, string] => [l.description, `${Number(l.quantity)} × ${money(Number(l.unit_amount))} = ${money(Number(l.quantity) * Number(l.unit_amount))}`]),
    ["Total", money(total)],
  ];
};

async function buildQuoteSent(admin: SupabaseClient, ref: string): Promise<Built | null> {
  const o = await loadQuote(admin, ref);
  const client = o?.clients;
  if (!o || !client?.email) return null;
  const l = lang(client.language);
  const es = l === "es";
  const heading = es ? `Cotización de tu orden #${o.order_number}` : `Quote for your order #${o.order_number}`;
  return {
    to: client.email,
    subject: heading,
    content: {
      heading,
      paragraphs: [
        greeting(l, client.full_name),
        escapeHtml(
          es
            ? "Preparamos la cotización de tu orden. Revísala en el portal y acéptala, o pídenos cambios desde ahí mismo."
            : "We prepared the quote for your order. Review it in the portal and accept it, or ask us for changes right there.",
        ),
      ],
      rows: quoteRows(o),
      cta: { label: es ? "Ver y aceptar la cotización" : "Review and accept the quote", url: `${PORTAL_URL}/orders/${o.id}` },
      footer: FOOTER[l],
    },
  };
}

// Internal, in Spanish: the client accepted the quote or asked for changes.
async function buildQuoteResponse(admin: SupabaseClient, ref: string): Promise<Built | null> {
  const o = await loadQuote(admin, ref);
  if (!o) return null;
  const client = o.clients;
  const who = client.company || client.full_name || client.email;
  const accepted = o.quote_status === "accepted";
  return {
    to: SALES_EMAIL,
    replyTo: client.email ?? undefined,
    subject: accepted
      ? `${who} aceptó la cotización de la orden #${o.order_number}`
      : `${who} pidió cambios en la cotización de la orden #${o.order_number}`,
    content: {
      heading: accepted ? `Cotización aceptada · Orden #${o.order_number}` : `Cambios pedidos · Orden #${o.order_number}`,
      paragraphs: accepted
        ? ["La orden pasó a “Esperando mercancía”. La factura usará estos precios."]
        : [`<em>“${escapeHtml(o.quote_response ?? "")}”</em>`, "Ajusta la cotización en el portal y reenvíala."],
      rows: quoteRows(o),
      cta: { label: "Abrir orden en el portal", url: `${PORTAL_URL}/orders/${o.id}` },
      footer: "Aviso automático del portal de Ecom Logistics.",
    },
  };
}

const BUILDERS: Record<string, (admin: SupabaseClient, id: string) => Promise<Built | null>> = {
  order_stage: buildOrderStage,
  fulfillment_status: buildFulfillment,
  lead_new: buildLead,
  lead_welcome: buildLeadWelcome,
  release_requested: buildReleaseRequested,
  release_shipped: buildReleaseShipped,
  client_cancelled: buildClientCancelled,
  packing_list: buildPackingList,
  labels_uploaded: buildLabelsUploaded,
  change_requested: buildChangeRequested,
  quote_sent: buildQuoteSent,
  quote_response: buildQuoteResponse,
};

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const admin = adminClient();

  const { data: cfg } = await admin.from("portal_config").select("value").eq("key", "notify_hook_secret").single();
  const secret = req.headers.get("x-notify-secret") ?? "";
  if (!cfg?.value || secret !== cfg.value) return json({ error: "Unauthorized" }, 401);

  const { kind, id } = await req.json().catch(() => ({}));
  const build = BUILDERS[kind];
  if (!build || !id) return json({ error: "bad request" }, 400);

  // Claim the message first: a second call for the same event stops here, unless the earlier
  // attempt failed, in which case this call retries it.
  let { data: row, error: claimErr } = await admin
    .from("notifications")
    .insert({ kind, ref_id: String(id) })
    .select("id")
    .single();
  if (claimErr) {
    const { data: retry } = await admin
      .from("notifications")
      .update({ status: "pending", error: null })
      .eq("kind", kind)
      .eq("ref_id", String(id))
      .eq("status", "failed")
      .select("id")
      .maybeSingle();
    if (!retry) return json({ ok: true, duplicate: true });
    row = retry;
  }

  try {
    const email = await build(admin, String(id));
    if (!email) {
      await admin.from("notifications").update({ status: "skipped" }).eq("id", row.id);
      return json({ ok: true, skipped: true });
    }
    const providerId = await sendEmail({
      to: email.to,
      cc: email.cc,
      subject: email.subject,
      replyTo: email.replyTo,
      html: layout(email.content),
      text: plainText(email.content),
    });
    await admin
      .from("notifications")
      .update({ status: "sent", to_email: email.to, subject: email.subject, provider_id: providerId })
      .eq("id", row.id);
    return json({ ok: true });
  } catch (err) {
    const message = (err as Error).message;
    console.error("notify error:", message);
    await admin.from("notifications").update({ status: "failed", error: message.slice(0, 500) }).eq("id", row.id);
    return json({ error: "send failed" }, 500);
  }
});
