// Same calls the pages already make, now served by the Spring Boot API.
import { API, api, session, saveSession } from "@/lib/api";

const json = (s, d) => { try { return JSON.parse(s) ?? d; } catch { return d; } };
const low = (s) => s.toLowerCase();

export const toProduct = (p) => ({
  id: String(p.id), category_id: String(p.categoryId), categories: { name: p.categoryName },
  name: p.name, description: p.description, details: p.details ?? "", price: p.price, unit: p.unit,
  stock_quantity: p.stockQuantity, is_available: p.available, is_featured: p.featured,
  image_url: p.imageUrl ?? "", gallery: json(p.gallery, []), specifications: json(p.specifications, {}),
});
const productBody = (r) => ({
  categoryId: Number(r.category_id), name: r.name, description: r.description, details: r.details,
  price: r.price, unit: r.unit, stockQuantity: r.stock_quantity, available: r.is_available,
  featured: r.is_featured, imageUrl: r.image_url, specifications: JSON.stringify(r.specifications ?? {}),
});
const toProfile = (u) => ({
  id: String(u.id), email: u.email, full_name: u.fullName, phone: u.phone ?? "",
  address_line: u.address?.line1 ?? "", city: u.address?.city ?? "", state: u.address?.state ?? "",
  postal_code: u.address?.postalCode ?? "", created_at: u.createdAt, roles: u.roles,
});
const toOrder = (o) => ({
  id: String(o.id), order_number: 1000 + o.id, user_id: String(o.userId), status: low(o.status),
  total: o.total, payment_method: "cod", payment_status: "unpaid", created_at: o.createdAt,
  delivery_name: o.deliveryName, delivery_phone: o.deliveryPhone, delivery_address: o.deliveryAddress,
  delivery_city: o.deliveryCity, delivery_state: o.deliveryState, delivery_postal_code: o.deliveryPostalCode,
  notes: o.notes,
  order_items: o.items.map((i) => ({
    id: i.id, product_name: i.productName, unit: i.unit, unit_price: i.unitPrice,
    quantity: i.quantity, line_total: i.lineTotal,
  })),
});
const all = async (path, map) => (await api(`${path}?size=1000`)).content.map(map);

const tables = {
  products: {
    list: async () => (await api("/api/products?size=1000&sort=name")).content.map(toProduct),
    insert: (r) => api("/api/products", { method: "POST", body: productBody(r) }),
    async update(r, id) {
      const old = toProduct(await api(`/api/products/${id}`));
      return api(`/api/products/${id}`, { method: "PUT", body: productBody({ ...old, ...r }) });
    },
    remove: (f) => api(`/api/products/${f.id}`, { method: "DELETE" }),
  },
  categories: {
    list: async () => (await api("/api/categories")).map((c) => ({ ...c, id: String(c.id) })),
    insert: async (r) => {
      const c = await api("/api/categories", { method: "POST", body: { name: r.name } });
      return { ...c, id: String(c.id) };
    },
  },
  orders: {
    list: () => all("/api/orders", toOrder),
    update: (r, id) => api(`/api/orders/${id}/status`, { method: "PUT", body: { status: r.status.toUpperCase() } }),
  },
  profiles: {
    async list(f) {
      return f.id ? [toProfile(await api(`/api/users/${f.id}`))] : all("/api/users", toProfile);
    },
    async update(r, id) {
      const v = { ...toProfile(await api(`/api/users/${id}`)), ...r };
      const address = v.address_line && v.city && v.postal_code
        ? { line1: v.address_line, city: v.city, state: v.state, postalCode: v.postal_code }
        : null;
      return api(`/api/users/${id}`, { method: "PUT", body: { fullName: v.full_name, phone: v.phone, address } });
    },
  },
  user_roles: {
    list: async (f) =>
      (await all("/api/users", (u) => u))
        .filter((u) => u.roles.includes(f.role.toUpperCase()))
        .map((u) => ({ user_id: String(u.id) })),
    insert: (r) => api(`/api/users/${r.user_id}/roles/${r.role.toUpperCase()}`, { method: "PUT" }),
    remove: (f) => api(`/api/users/${f.user_id}/roles/${f.role.toUpperCase()}`, { method: "DELETE" }),
  },
  contact_messages: {
    list: () => all("/api/contact", (m) => ({ ...m, id: String(m.id), status: low(m.status), created_at: m.createdAt })),
    update: (r, id) => api(`/api/contact/${id}/status`, { method: "PUT", body: { status: r.status.toUpperCase() } }),
    remove: (f) => api(`/api/contact/${f.id}`, { method: "DELETE" }),
  },
};

function from(name) {
  const table = tables[name];
  const filters = {};
  let op = "list", row, one = false, max;
  const q = {
    select: () => q,
    order: () => q,
    eq: (k, v) => ((filters[k] = v), q),
    limit: (n) => ((max = n), q),
    single: () => ((one = true), q),
    maybeSingle: () => ((one = true), q),
    insert: (r) => ((op = "insert"), (row = r), q),
    update: (r) => ((op = "update"), (row = r), q),
    delete: () => ((op = "remove"), q),
    then(resolve, reject) {
      const run = async () => {
        if (op === "insert") return table.insert(row);
        if (op === "update") return table.update(row, filters.id);
        if (op === "remove") return table.remove(filters);
        let rows = await table.list(filters);
        if (name !== "user_roles")
          rows = rows.filter((r) => Object.entries(filters).every(([k, v]) => String(r[k]) === String(v)));
        if (max) rows = rows.slice(0, max);
        return one ? (rows[0] ?? null) : rows;
      };
      return run().then((data) => ({ data, error: null }), (error) => ({ data: null, error })).then(resolve, reject);
    },
  };
  return q;
}

const wrap = (p) => p.then((data) => ({ data, error: null }), (error) => ({ data: null, error }));

async function rpc(name, a) {
  if (name === "has_role")
    return wrap(api("/api/auth/me").then((u) => u.roles.includes(a._role.toUpperCase())));
  if (name === "admin_dashboard")
    return wrap(api("/api/admin/dashboard").then((d) => ({
      total_products: d.totalProducts, available_products: d.productsInStock,
      out_of_stock_products: d.productsOutOfStock, unavailable_products: d.productsUnavailable,
      total_customers: d.totalCustomers, total_orders: d.totalOrders, pending_orders: d.pendingOrders,
      total_revenue: d.totalRevenue, new_messages: d.newMessages,
    })));
  return wrap(api("/api/orders", { method: "POST", body: {
    items: a.p_items.map((i) => ({ productId: Number(i.product_id), quantity: i.quantity })),
    deliveryName: a.p_name, deliveryPhone: a.p_phone, deliveryAddress: a.p_address,
    deliveryCity: a.p_city, deliveryState: a.p_state, deliveryPostalCode: a.p_postal_code, notes: a.p_notes,
  } }).then((o) => String(o.id)));
}

// ---------- auth ----------
const listeners = new Set();
const toUser = (s) =>
  s && { id: String(s.user.id), email: s.user.email, roles: s.user.roles, app_metadata: { providers: [s.provider] } };
const emit = (event) => {
  const s = session();
  listeners.forEach((f) => f(event, s && { user: toUser(s) }));
};
const start = (data, provider = "email") => {
  saveSession({ ...data, provider });
  emit("SIGNED_IN");
  return { session: data };
};

// Google sends the JWTs back in the URL fragment.
const ready = (async () => {
  if (window.location.pathname !== "/oauth2/callback") return;
  const h = new URLSearchParams(window.location.hash.slice(1));
  if (h.get("accessToken")) {
    saveSession({ accessToken: h.get("accessToken"), refreshToken: h.get("refreshToken") });
    const user = await api("/api/auth/me");
    saveSession({ ...session(), user, provider: "google" });
  }
  window.history.replaceState(null, "", "/login");
  window.dispatchEvent(new PopStateEvent("popstate"));
})();

const resetToken = () =>
  window.location.pathname === "/reset-password" && new URLSearchParams(window.location.search).get("token");

async function getSession() {
  await ready.catch(() => saveSession(null));
  if (session()) {
    try {
      const user = await api("/api/auth/me");
      saveSession({ ...session(), user });
    } catch (e) {
      if (e.status === 401 || e.status === 403) saveSession(null);
    }
  }
  const user = toUser(session()) ?? (resetToken() ? { id: "", email: "", roles: [] } : null);
  return { data: { session: user && { user }, user } };
}

const auth = {
  getSession,
  getUser: getSession,
  onAuthStateChange(f) {
    listeners.add(f);
    return { data: { subscription: { unsubscribe: () => listeners.delete(f) } } };
  },
  signInWithPassword: (body) => wrap(api("/api/auth/login", { method: "POST", body }).then(start)),
  signUp: ({ email, password, options }) =>
    wrap(api("/api/auth/register", { method: "POST", body: { email, password, fullName: options.data.full_name } })
      .then(start, (e) => {
        throw e.status === 409 ? new Error("Email already registered") : e;
      })),
  async signOut() {
    saveSession(null);
    emit("SIGNED_OUT");
  },
  resetPasswordForEmail: (email) => wrap(api("/api/auth/forgot-password", { method: "POST", body: { email } })),
  updateUser: ({ password, current_password }) =>
    wrap(resetToken()
      ? api("/api/auth/reset-password", { method: "POST", body: { token: resetToken(), password } }).then(start)
      : api("/api/auth/change-password", { method: "POST", body: { currentPassword: current_password, password } })),
};

const storage = {
  from: () => ({
    paths: {},
    async upload(name, blob) {
      const form = new FormData();
      form.append("file", blob, name);
      const res = await wrap(api("/api/uploads", { method: "POST", body: form }));
      if (res.data) storage.last = API + res.data;
      return res;
    },
    async createSignedUrl() {
      return { data: { signedUrl: storage.last }, error: null };
    },
  }),
};

export const supabase = { from, rpc, auth, storage };
