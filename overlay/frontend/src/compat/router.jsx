// Small TanStack Router API on top of React Router, so page code stays unchanged.
import { createContext, forwardRef, useContext } from "react";
import * as RR from "react-router-dom";

export const RouteContext = createContext({});
export const Outlet = RR.Outlet;
let go;
export function NavigationBridge() {
  go = RR.useNavigate();
  return null;
}
const current = () => Object.fromEntries(new URLSearchParams(window.location.search));

function href({ to = ".", params = {}, search }) {
  let path = to === "." ? window.location.pathname : to;
  for (const [k, v] of Object.entries(params)) path = path.replace("$" + k, v);
  const q = typeof search === "function" ? search(current()) : search;
  const s = new URLSearchParams(Object.entries(q ?? {}).filter(([, v]) => v != null)).toString();
  return s ? `${path}?${s}` : path;
}
const navigate = async (o) => go(href(o), { replace: o.replace });
export const useNavigate = () => navigate;
const router = { invalidate: async () => {}, history: { replace: (p) => go(p, { replace: true }) } };
export const useRouter = () => router;

export const Link = forwardRef(function Link(
  { to, params, search, activeOptions, activeProps, className, ...props },
  ref,
) {
  const { pathname } = RR.useLocation();
  const target = href({ to, params, search });
  const path = target.split("?")[0];
  const active = activeOptions?.exact || path === "/" ? pathname === path : pathname.startsWith(path);
  const cls = [className, active && activeProps?.className].filter(Boolean).join(" ");
  return <RR.Link ref={ref} to={target} className={cls || undefined} {...props} />;
});

export const createFileRoute = () => (options) => ({
  options,
  useSearch() {
    const [p] = RR.useSearchParams();
    const raw = Object.fromEntries(p);
    return options.validateSearch?.parse?.(raw) ?? options.validateSearch?.(raw) ?? raw;
  },
  useParams: () => RR.useParams(),
  useRouteContext: () => useContext(RouteContext),
  useNavigate: () => navigate,
});
export const notFound = () => Object.assign(new Error("Not found"), { isNotFound: true });
export const redirect = (o) => o;
