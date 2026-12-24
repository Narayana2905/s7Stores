import { api } from "./api";

const ok = (p) => p.then(() => ({ ok: true }), () => ({ ok: false }));
export const submitContactMessage = ({ data: { website, ...body } }) =>
  website ? Promise.resolve({ ok: true }) : ok(api("/api/contact", { method: "POST", body }));
export const subscribeToNewsletter = ({ data }) => ok(api("/api/newsletter", { method: "POST", body: data }));
