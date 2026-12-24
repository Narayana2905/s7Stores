import { Component, Suspense, useEffect } from "react";
import { Navigate, Outlet, Route, Routes, useLocation } from "react-router-dom";

import { NavigationBridge, RouteContext } from "./compat/router";
import { ChatWidget } from "@/components/chat/ChatWidget";
import { Footer } from "@/components/layout/Footer";
import { Navbar } from "@/components/layout/Navbar";
import { Toaster } from "@/components/ui/sonner";
import { LoadingSpinner } from "@/components/common/States";
import { AuthProvider, useAuth } from "@/hooks/use-auth";
import { CartProvider } from "@/hooks/use-cart";

import { Route as Home } from "./routes/index";
import { Route as About } from "./routes/about";
import { Route as Cart } from "./routes/cart";
import { Route as Contact } from "./routes/contact";
import { Route as Forgot } from "./routes/forgot-password";
import { Route as Login } from "./routes/login";
import { Route as Register } from "./routes/register";
import { Route as Reset } from "./routes/reset-password";
import { Route as Services } from "./routes/services";
import { Route as Products } from "./routes/products.index";
import { Route as ProductPage } from "./routes/products.$id";
import { Route as Checkout } from "./routes/_authenticated/checkout";
import { Route as Orders } from "./routes/_authenticated/orders";
import { Route as Profile } from "./routes/_authenticated/profile";
import { Route as Admin } from "./routes/_authenticated/admin/route";
import { Route as AdminHome } from "./routes/_authenticated/admin/index";
import { Route as AdminProducts } from "./routes/_authenticated/admin/products";
import { Route as AdminOrders } from "./routes/_authenticated/admin/orders";
import { Route as AdminCustomers } from "./routes/_authenticated/admin/customers";
import { Route as AdminMessages } from "./routes/_authenticated/admin/messages";
import Delivery from "./routes/delivery";

class Boundary extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) {
    return { error };
  }
  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const { notFoundComponent: Missing, errorComponent: Failed } = this.props.options;
    const View = (error.isNotFound || error.status === 404) && Missing ? Missing : Failed;
    return View ? (
      <View error={error} reset={() => this.setState({ error: null })} />
    ) : (
      <p className="container-page py-24">This page didn't load. Please refresh.</p>
    );
  }
}

function Page({ route }) {
  const { pathname } = useLocation();
  const View = route.options.component;
  useEffect(() => {
    const title = route.options.head?.({})?.meta?.find((m) => m.title)?.title;
    if (title) document.title = title;
    window.scrollTo(0, 0);
  }, [pathname, route]);
  return (
    <Boundary key={pathname} options={route.options}>
      <Suspense fallback={<LoadingSpinner className="py-32" />}>
        <View />
      </Suspense>
    </Boundary>
  );
}

function Guard({ role }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <LoadingSpinner className="py-32" />;
  if (!user) {
    const back = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?redirect=${back}`} replace />;
  }
  if (role && !user.roles.includes(role) && !user.roles.includes("ADMIN"))
    return <Navigate to="/" replace />;
  return (
    <RouteContext.Provider value={{ userId: user.id, userEmail: user.email }}>
      <Outlet />
    </RouteContext.Provider>
  );
}

const page = (path, route) => <Route path={path} element={<Page route={route} />} />;

export default function App() {
  const isAdmin = useLocation().pathname.startsWith("/admin");
  return (
    <AuthProvider>
      <CartProvider>
        <NavigationBridge />
        {isAdmin ? null : <Navbar />}
        <main className={isAdmin ? undefined : "min-h-[60vh]"}>
          <Routes>
            {page("/", Home)}
            {page("/about", About)}
            {page("/cart", Cart)}
            {page("/contact", Contact)}
            {page("/forgot-password", Forgot)}
            {page("/login", Login)}
            {page("/register", Register)}
            {page("/reset-password", Reset)}
            {page("/services", Services)}
            {page("/products", Products)}
            {page("/products/:id", ProductPage)}
            <Route element={<Guard />}>
              {page("/checkout", Checkout)}
              {page("/orders", Orders)}
              {page("/profile", Profile)}
            </Route>
            <Route element={<Guard role="DELIVERY" />}>
              <Route path="/delivery" element={<Delivery />} />
            </Route>
            <Route element={<Guard role="ADMIN" />}>
              <Route path="/admin" element={<Page route={Admin} />}>
                <Route index element={<Page route={AdminHome} />} />
                {page("products", AdminProducts)}
                {page("orders", AdminOrders)}
                {page("customers", AdminCustomers)}
                {page("messages", AdminMessages)}
              </Route>
            </Route>
            <Route path="*" element={<p className="container-page py-24">Page not found.</p>} />
          </Routes>
        </main>
        {isAdmin ? null : <Footer />}
        {isAdmin ? null : <ChatWidget />}
        <Toaster position="top-center" richColors />
      </CartProvider>
    </AuthProvider>
  );
}
