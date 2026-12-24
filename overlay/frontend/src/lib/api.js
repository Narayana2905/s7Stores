export const API = import.meta.env.VITE_API_URL || "http://localhost:8081";
const KEY = "s7-auth";
export const session = () => JSON.parse(localStorage.getItem(KEY) || "null");
export const saveSession = (s) =>
  s ? localStorage.setItem(KEY, JSON.stringify(s)) : localStorage.removeItem(KEY);

export async function api(path, { method = "GET", body, retry = true } = {}) {
  const form = body instanceof FormData;
  const token = session()?.accessToken;
  const res = await fetch(API + path, {
    method,
    headers: {
      ...(token && { Authorization: `Bearer ${token}` }),
      ...(body && !form && { "Content-Type": "application/json" }),
    },
    body: form ? body : body && JSON.stringify(body),
  });
  if (res.status === 401 && retry && session()?.refreshToken) {
    const r = await fetch(API + "/api/auth/refresh", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken: session().refreshToken }),
    });
    if (r.ok) saveSession({ ...session(), ...(await r.json()).data });
    else saveSession(null);
    return api(path, { method, body, retry: false });
  }
  const json = res.status === 204 ? {} : await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = json.errors && Object.values(json.errors)[0];
    throw Object.assign(new Error(detail || json.message || "Request failed"), { status: res.status });
  }
  return json.data;
}
