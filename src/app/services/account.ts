export type Session = { id: string; email: string; token: string; expires: number };

export function createAccountClient(url = "", key = "") {
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) || !/^sb_publishable_[\w-]+$/.test(key))
    return null;

  async function post(path: string, body: object, bearer?: string) {
    const response = await fetch(url + "/auth/v1/" + path, {
      method: "POST",
      credentials: "omit",
      redirect: "error",
      referrerPolicy: "no-referrer",
      signal: AbortSignal.timeout(15000),
      headers: {
        apikey: key,
        "Content-Type": "application/json",
        ...(bearer ? { Authorization: "Bearer " + bearer } : {}),
      },
      body: JSON.stringify(body),
    });
    if (!response.ok) throw new Error(response.status === 429 ? "limit" : "request");
    return response;
  }

  return {
    async request(email: string, register: boolean) {
      await post("otp", { email, create_user: register });
    },
    async verify(email: string, token: string): Promise<Session> {
      const result = await (await post("verify", { email, token, type: "email" })).json();
      const user = result.user;
      if (!user?.email_confirmed_at || typeof user.id !== "string" || !user.id ||
          user.email?.toLowerCase() !== email.toLowerCase() ||
          typeof result.access_token !== "string" || !result.access_token ||
          !Number.isSafeInteger(result.expires_in) || result.expires_in <= 0)
        throw new Error("session");
      return {
        id: user.id, email: user.email, token: result.access_token,
        expires: Date.now() + Math.min(result.expires_in, 86400) * 1000,
      };
    },
    async logout(session: Session) {
      await post("logout?scope=local", {}, session.token);
    },
  };
}

export const client = createAccountClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY);
