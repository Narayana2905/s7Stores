import { API } from "@/lib/api";

export const lovable = {
  auth: {
    async signInWithOAuth() {
      window.location.assign(`${API}/oauth2/authorization/google`);
      return { redirected: true };
    },
  },
};
