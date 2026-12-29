// Privacy Policy and Terms of Service, EN + ES. Keep both languages in sync, and
// update the provider list whenever the site or portal starts sharing data with a new service.
import { SITE } from "../seo/siteData.js";

const { nap, legalName } = SITE;
const address = `${nap.streetAddress}, ${nap.addressLocality}, ${nap.addressRegion} ${nap.postalCode}`;
const email = `[${nap.email}](mailto:${nap.email})`;
const phone = `[${nap.phone}](${nap.phoneHref})`;

const privacyEn = `
${legalName} ("we", "us") is a fulfillment and Amazon FBA prep company in Hayward, California. This policy explains what we collect through ecomlogisticsus.com and our client portal, why we collect it, and your choices.

## Information we collect

- **Quote requests:** your name, company, email, phone, location, and what you tell us about your products and sales channels.
- **Client accounts:** login email, contact details, legal company name and business address.
- **Orders and inventory:** products, quantities, shipments, tracking numbers, files you upload and invoices.
- **Recipients of our clients' orders:** name, shipping address and tracking number. We receive this from our clients so we can ship their orders.
- **Website use:** pages visited, device and browser information, and approximate location, collected with cookies and similar technologies.

## How we use it

- To answer requests, prepare quotes and set up accounts.
- To receive, store, prepare and ship products.
- To send order updates, invoices and support messages.
- To secure the portal, understand how the website is used and measure our advertising.
- To meet tax, accounting and other legal obligations.

## Who we share it with

We share information with companies that help us run the service, limited to what each one needs:

- **Hosting and database:** Railway and Supabase.
- **Payments and invoices:** Stripe.
- **Email:** Resend.
- **Shipment tracking:** EasyPost and the shipping carriers.
- **Internal task management:** Asana.
- **Analytics, advertising measurement, maps and video:** Google, including YouTube.

We may also share information when the law requires it, to protect our rights or the safety of others, or as part of a sale or merger of the business. We do not sell personal information for money.

## Amazon information

We are preparing a connection that will let Amazon sellers authorize us to receive their merchant-fulfilled orders. Once it is available:

- We will access a seller's data only after the seller authorizes it, and the seller will be able to withdraw that permission at any time from Seller Central.
- We will use buyer names, addresses and phone numbers only to fulfill the seller's orders and meet related legal obligations.
- We will not use buyer information for marketing and will not sell it.
- We will delete buyer personal information no later than 30 days after delivery, unless the law requires us to keep it longer.

## Cookies and advertising

We use Google Analytics and Google Ads tags. They set cookies that help us count visits and see which ads bring visitors. Some state laws may treat this as "sharing" information for advertising. You can block cookies in your browser, use [Google's Analytics opt-out](https://tools.google.com/dlpage/gaoptout), manage ads in [Google's Ad settings](https://myadcenter.google.com), or write to us to opt out. Our website does not currently respond to "Do Not Track" browser signals.

## How long we keep it

We keep information for as long as we need it to provide the service, resolve disputes and meet legal, tax and accounting obligations. The Amazon section above sets a shorter limit for buyer information.

## Security

We restrict access to the portal by user account and role, and connections to our website and portal are encrypted. No system is completely secure, so we cannot guarantee absolute security.

## Your choices and rights

You can ask us to show you, correct or delete your personal information, or to stop sending you messages. Depending on where you live, you may have additional rights, and we will not treat you differently for using them. Write to ${email} and we will confirm your identity before acting on the request.

If you received a package that we shipped for one of our clients, you can also contact the store where you bought it.

## Children

Our services are for businesses. We do not knowingly collect information from children under 13.

## Changes and contact

We will post any changes on this page and update the date above. Questions? Write to ${email}, call ${phone}, or visit us at ${address}.
`;

const privacyEs = `
${legalName} ("nosotros") es una empresa de fulfillment y preparación para Amazon FBA en Hayward, California. Esta política explica qué información recopilamos en ecomlogisticsus.com y en nuestro portal de clientes, para qué la usamos y qué opciones tienes.

## Información que recopilamos

- **Solicitudes de cotización:** nombre, empresa, correo, teléfono, ubicación y lo que nos cuentas sobre tus productos y canales de venta.
- **Cuentas de clientes:** correo de acceso, datos de contacto, nombre legal de la empresa y dirección comercial.
- **Órdenes e inventario:** productos, cantidades, envíos, números de tracking, archivos que subes y facturas.
- **Destinatarios de las órdenes de nuestros clientes:** nombre, dirección de envío y número de tracking. Los recibimos de nuestros clientes para poder enviar sus órdenes.
- **Uso del sitio:** páginas visitadas, información del dispositivo y navegador, y ubicación aproximada, mediante cookies y tecnologías similares.

## Cómo la usamos

- Para responder solicitudes, preparar cotizaciones y crear cuentas.
- Para recibir, almacenar, preparar y enviar productos.
- Para enviar avisos de órdenes, facturas y mensajes de soporte.
- Para proteger el portal, entender cómo se usa el sitio y medir nuestra publicidad.
- Para cumplir obligaciones fiscales, contables y otras obligaciones legales.

## Con quién la compartimos

Compartimos información con empresas que nos ayudan a operar el servicio, limitada a lo que cada una necesita:

- **Alojamiento y base de datos:** Railway y Supabase.
- **Pagos y facturas:** Stripe.
- **Correo:** Resend.
- **Rastreo de envíos:** EasyPost y los transportistas.
- **Gestión interna de tareas:** Asana.
- **Analítica, medición de publicidad, mapas y video:** Google, incluido YouTube.

También podemos compartir información cuando la ley lo exija, para proteger nuestros derechos o la seguridad de otras personas, o como parte de una venta o fusión del negocio. No vendemos información personal por dinero.

## Información de Amazon

Estamos preparando una conexión que permitirá a los vendedores de Amazon autorizarnos a recibir las órdenes que ellos despachan. Cuando esté disponible:

- Accederemos a los datos de un vendedor solo después de que lo autorice, y podrá retirar ese permiso en cualquier momento desde Seller Central.
- Usaremos los nombres, direcciones y teléfonos de los compradores solo para despachar las órdenes del vendedor y cumplir las obligaciones legales relacionadas.
- No usaremos la información de los compradores para marketing ni la venderemos.
- Eliminaremos la información personal de los compradores a más tardar 30 días después de la entrega, salvo que la ley nos exija conservarla más tiempo.

## Cookies y publicidad

Usamos etiquetas de Google Analytics y Google Ads. Estas instalan cookies que nos ayudan a contar visitas y saber qué anuncios traen visitantes. Algunas leyes estatales pueden considerar esto como "compartir" información con fines publicitarios. Puedes bloquear las cookies en tu navegador, usar la [exclusión de Google Analytics](https://tools.google.com/dlpage/gaoptout), administrar los anuncios en la [configuración de anuncios de Google](https://myadcenter.google.com) o escribirnos para excluirte. Nuestro sitio no responde actualmente a las señales "Do Not Track" del navegador.

## Cuánto tiempo la conservamos

Conservamos la información mientras la necesitemos para prestar el servicio, resolver disputas y cumplir obligaciones legales, fiscales y contables. La sección sobre Amazon fija un límite más corto para la información de los compradores.

## Seguridad

Limitamos el acceso al portal por cuenta de usuario y rol, y las conexiones con nuestro sitio y portal están cifradas. Ningún sistema es completamente seguro, por lo que no podemos garantizar una seguridad absoluta.

## Tus opciones y derechos

Puedes pedirnos ver, corregir o eliminar tu información personal, o que dejemos de enviarte mensajes. Según dónde vivas, puedes tener derechos adicionales, y no te trataremos de forma distinta por ejercerlos. Escribe a ${email} y confirmaremos tu identidad antes de atender la solicitud.

Si recibiste un paquete que enviamos para uno de nuestros clientes, también puedes contactar a la tienda donde lo compraste.

## Menores

Nuestros servicios son para empresas. No recopilamos a sabiendas información de menores de 13 años.

## Cambios y contacto

Publicaremos cualquier cambio en esta página y actualizaremos la fecha de arriba. ¿Preguntas? Escribe a ${email}, llama al ${phone} o visítanos en ${address}.
`;

const termsEn = `
These terms apply to ecomlogisticsus.com and the client portal of ${legalName} ("we", "us"). By using them, you accept these terms. If you use them for a company, you confirm that you can accept these terms on its behalf.

## Our services

We provide Amazon FBA prep, storage, and pick, pack and ship services. Information on the website is general. The quote, order or written agreement you have with us sets the services, prices and timing that apply to you, and it prevails if it conflicts with these terms.

## Your account

- Give us accurate information and keep it up to date.
- Keep your password private and tell us right away if you think someone else has used your account.
- You are responsible for what is done through your account.

## Your products and information

- You confirm that you have the right to sell and ship the products you send us and that they are legal.
- Tell us in advance about hazardous, fragile or regulated products. We may refuse products that we cannot handle safely or legally.
- You confirm that you may share with us the order and recipient information needed to provide the service.

## Prices and payment

Prices on the website can change and may depend on volume and product. Invoices are due on the date they show. Payment processing fees may apply as shown on our pricing page.

## Amazon and other platforms

If you connect a sales platform to our portal, you authorize us to access the data needed to fulfill your orders. You can withdraw that permission at any time, but we may then be unable to process new orders from that platform. You remain responsible for your selling account and for following the platform's rules.

We are an independent company. Amazon, Shopify, TikTok Shop and other names belong to their owners, who do not sponsor or endorse us.

## Acceptable use

Do not use the website or portal to break the law, access other people's data, interfere with the service or copy it without permission. We may suspend an account that breaks these terms.

## Availability and liability

We work to keep the website and portal available and accurate, but we provide them "as is" and cannot promise that they will be free of errors or interruptions. To the extent the law allows, we are not liable for indirect losses that result from using the website or portal. Responsibility for goods in our care is governed by any written agreement you have with us and by applicable law.

## Governing law

California law governs these terms.

## Privacy, changes and contact

Our [Privacy Policy](/privacy-policy) explains how we handle personal information. We may update these terms and will post the new version here with its date. Questions? Write to ${email}, call ${phone}, or visit us at ${address}.
`;

const termsEs = `
Estos términos se aplican a ecomlogisticsus.com y al portal de clientes de ${legalName} ("nosotros"). Al usarlos, aceptas estos términos. Si los usas en nombre de una empresa, confirmas que puedes aceptarlos en su nombre.

## Nuestros servicios

Ofrecemos preparación para Amazon FBA, almacenamiento, y preparación, empaque y envío de órdenes. La información del sitio es general. La cotización, orden o acuerdo escrito que tengas con nosotros define los servicios, precios y tiempos que te corresponden, y prevalece si contradice estos términos.

## Tu cuenta

- Danos información correcta y mantenla al día.
- Mantén tu contraseña en privado y avísanos de inmediato si crees que otra persona usó tu cuenta.
- Eres responsable de lo que se haga desde tu cuenta.

## Tus productos e información

- Confirmas que tienes derecho a vender y enviar los productos que nos mandas y que son legales.
- Avísanos con anticipación si hay productos peligrosos, frágiles o regulados. Podemos rechazar los que no podamos manejar de forma segura o legal.
- Confirmas que puedes compartir con nosotros la información de órdenes y destinatarios necesaria para prestar el servicio.

## Precios y pagos

Los precios del sitio pueden cambiar y dependen del volumen y del producto. Las facturas vencen en la fecha que indican. Pueden aplicarse cargos por procesamiento de pagos, como se muestra en nuestra página de precios.

## Amazon y otras plataformas

Si conectas una plataforma de ventas a nuestro portal, nos autorizas a acceder a los datos necesarios para despachar tus órdenes. Puedes retirar ese permiso en cualquier momento, pero es posible que entonces no podamos procesar órdenes nuevas de esa plataforma. Sigues siendo responsable de tu cuenta de vendedor y de cumplir las reglas de la plataforma.

Somos una empresa independiente. Amazon, Shopify, TikTok Shop y otros nombres pertenecen a sus dueños, que no nos patrocinan ni respaldan.

## Uso aceptable

No uses el sitio ni el portal para infringir la ley, acceder a datos de otras personas, interferir con el servicio o copiarlo sin permiso. Podemos suspender una cuenta que incumpla estos términos.

## Disponibilidad y responsabilidad

Trabajamos para que el sitio y el portal estén disponibles y sean correctos, pero los ofrecemos "tal como están" y no podemos prometer que no tendrán errores o interrupciones. En la medida en que la ley lo permita, no respondemos por pérdidas indirectas derivadas del uso del sitio o del portal. La responsabilidad por la mercancía a nuestro cuidado se rige por el acuerdo escrito que tengas con nosotros, si lo hay, y por la ley aplicable.

## Ley aplicable

Estos términos se rigen por las leyes de California.

## Privacidad, cambios y contacto

Nuestra [Política de Privacidad](/privacy-policy) explica cómo manejamos la información personal. Podemos actualizar estos términos y publicaremos aquí la nueva versión con su fecha. ¿Preguntas? Escribe a ${email}, llama al ${phone} o visítanos en ${address}.
`;

const updatedEn = "Last updated: December 28, 2026";
const updatedEs = "Última actualización: 28 de diciembre de 2026";

export const legalDocs = {
  privacy: {
    path: "/privacy-policy",
    en: {
      seoTitle: "Privacy Policy | Ecom Logistics",
      seoDescription: "How Ecom Logistics collects, uses, shares and protects information on its website and client portal.",
      updated: updatedEn,
      body: privacyEn,
    },
    es: {
      seoTitle: "Política de Privacidad | Ecom Logistics",
      seoDescription: "Cómo Ecom Logistics recopila, usa, comparte y protege la información en su sitio web y portal de clientes.",
      updated: updatedEs,
      body: privacyEs,
    },
  },
  terms: {
    path: "/terms-of-service",
    en: {
      seoTitle: "Terms of Service | Ecom Logistics",
      seoDescription: "Terms that apply to the Ecom Logistics website, client portal and fulfillment services.",
      updated: updatedEn,
      body: termsEn,
    },
    es: {
      seoTitle: "Términos de Servicio | Ecom Logistics",
      seoDescription: "Términos que se aplican al sitio web, portal de clientes y servicios de Ecom Logistics.",
      updated: updatedEs,
      body: termsEs,
    },
  },
};
