import { Routes, Route, Navigate, Outlet } from "react-router-dom";
import { LanguageProvider } from "../src/landing/i18n/LanguageContext.jsx";

// Landing pages
import Home          from "./landing/home/Home.jsx";
import PrepCenter    from "./landing/services/PrepCenter/PrepCenter.jsx";
import TikTokShop    from "./landing/services/TikTokShop/TikTokShop.jsx";
import AboutUs       from "./landing/AboutUs/AboutUs.jsx";
import Pricing       from "./landing/pricing/Pricing.jsx";
import BlogPage      from "./landing/blog/BlogPage.jsx";
import BlogPost      from "./landing/blog/BlogPost.jsx";
import LegalPage     from "./landing/legal/LegalPage.jsx";
import NotFound      from "./landing/NotFound.jsx";

// Client portal
import { AuthProvider, useAuth } from "./portal/AuthContext.jsx";
import { PortalI18nProvider } from "./portal/i18n.jsx";
import ProtectedRoute   from "./portal/ProtectedRoute.jsx";
import Login            from "./portal/pages/Login.jsx";
import SetPassword      from "./portal/pages/SetPassword.jsx";
import PortalLayout     from "./portal/components/PortalLayout.jsx";
import Orders           from "./portal/pages/Orders.jsx";
import NewOrder, { SendInventory } from "./portal/pages/NewOrder.jsx";
import OrderDetail      from "./portal/pages/OrderDetail.jsx";
import Billing          from "./portal/pages/Billing.jsx";
import Admin            from "./portal/pages/Admin.jsx";
import Board            from "./portal/pages/staff/Board.jsx";
import Schedule         from "./portal/pages/staff/Schedule.jsx";
import Arrivals         from "./portal/pages/staff/Arrivals.jsx";
import PickList         from "./portal/pages/staff/PickList.jsx";
import Inventory        from "./portal/pages/Inventory.jsx";
import Fulfillments     from "./portal/pages/Fulfillments.jsx";
import NewFulfillment   from "./portal/pages/NewFulfillment.jsx";
import AddOrders        from "./portal/pages/staff/AddOrders.jsx";
import FulfillmentDetail from "./portal/pages/FulfillmentDetail.jsx";
import Leads            from "./portal/pages/staff/Leads.jsx";
import LeadDetail       from "./portal/pages/staff/LeadDetail.jsx";
import Profile          from "./portal/pages/Profile.jsx";

const STAFF = ["staff", "admin"];

const LandingLayout = () => (
  <LanguageProvider>
    <Outlet />
  </LanguageProvider>
);

const PortalShell = () => (
  <PortalI18nProvider>
    <Outlet />
  </PortalI18nProvider>
);

const PortalPages = ({ Page, roles }) => (
  <ProtectedRoute roles={roles}>
    <PortalLayout>
      <Page />
    </PortalLayout>
  </ProtectedRoute>
);

const PortalHome = () => {
  const { role } = useAuth();
  return <Navigate to={STAFF.includes(role) ? "/portal/ops" : "/portal/orders"} replace />;
};

function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route element={<LandingLayout />}>
          <Route path="/"                                element={<Navigate to="/home" />} />
          <Route path="/home"                            element={<Home />} />
          {/* LTL freight was discontinued; the server 301s this URL too (public/serve.json). */}
          <Route path="/amazon-freight-partner-shipping" element={<Navigate to="/home" replace />} />
          <Route path="/prep-center"                     element={<PrepCenter />} />
          <Route path="/3pl-services"                    element={<TikTokShop />} />
          <Route path="/about-us"                        element={<AboutUs />} />
          <Route path="/pricing"                         element={<Pricing />} />
          <Route path="/privacy-policy"                  element={<LegalPage key="privacy" doc="privacy" />} />
          <Route path="/terms-of-service"                element={<LegalPage key="terms" doc="terms" />} />
          <Route path="/blog"                            element={<BlogPage />} />
          <Route path="/blog/:slug"                      element={<BlogPost />} />
        </Route>

        <Route element={<PortalShell />}>
          <Route path="/portal/login"         element={<Login />} />
          <Route path="/portal/set-password"  element={<SetPassword />} />
          <Route path="/portal"               element={<ProtectedRoute><PortalHome /></ProtectedRoute>} />
          <Route path="/portal/services"      element={<Navigate to="/portal/orders" replace />} />
          <Route path="/portal/orders"        element={<PortalPages Page={Orders} />} />
          <Route path="/portal/orders/new"    element={<PortalPages Page={NewOrder} />} />
          <Route path="/portal/orders/:id"    element={<PortalPages Page={OrderDetail} />} />
          <Route path="/portal/billing"       element={<PortalPages Page={Billing} />} />
          <Route path="/portal/inventory"     element={<PortalPages Page={Inventory} />} />
          <Route path="/portal/inventory/send" element={<PortalPages Page={SendInventory} />} />
          <Route path="/portal/fulfillment"   element={<PortalPages Page={Fulfillments} />} />
          <Route path="/portal/fulfillment/new" element={<PortalPages Page={NewFulfillment} />} />
          <Route path="/portal/fulfillment/add" element={<PortalPages Page={AddOrders} roles={STAFF} />} />
          <Route path="/portal/fulfillment/:id" element={<PortalPages Page={FulfillmentDetail} />} />
          <Route path="/portal/ops/picklist"  element={<PortalPages Page={PickList} roles={STAFF} />} />
          <Route path="/portal/leads"         element={<PortalPages Page={Leads} roles={STAFF} />} />
          <Route path="/portal/leads/:id"     element={<PortalPages Page={LeadDetail} roles={STAFF} />} />
          <Route path="/portal/profile"       element={<PortalPages Page={Profile} />} />
          <Route path="/portal/ops"           element={<PortalPages Page={Board} roles={STAFF} />} />
          <Route path="/portal/ops/arrivals"  element={<PortalPages Page={Arrivals} roles={STAFF} />} />
          <Route path="/portal/ops/schedule"  element={<PortalPages Page={Schedule} roles={STAFF} />} />
          <Route path="/portal/admin"         element={<PortalPages Page={Admin} roles={["admin"]} />} />
        </Route>

        <Route path="*" element={<NotFound />} />
      </Routes>
    </AuthProvider>
  );
}

export default App;
