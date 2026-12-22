import { afterEach, expect, it, vi } from "vitest";
import { createAccountClient } from "./account";

const url = "https://demo.supabase.co";
const key = "sb_publishable_test";
const api = createAccountClient(url, key)!;
const email = "ana@example.test";
afterEach(() => { vi.unstubAllGlobals(); });

it("desactiva las cuentas sin configuración pública válida", () => {
  expect(createAccountClient()).toBeNull();
  expect(createAccountClient(url, "sb_secret_test")).toBeNull();
  expect(createAccountClient("http://demo.supabase.co", key)).toBeNull();
});

it("el acceso no solicita crear usuarios", async () => {
  const send = vi.fn().mockResolvedValue(new Response("{}"));
  vi.stubGlobal("fetch", send);
  await api.request(email, false);
  expect(JSON.parse(send.mock.calls[0][1].body)).toEqual({ email, create_user: false });
});

it("rechaza códigos limitados y respuestas sin correo confirmado o de otra cuenta", async () => {
  const send = vi.fn().mockResolvedValueOnce(new Response("", {status:429}));
  vi.stubGlobal("fetch", send);
  await expect(api.request(email, true)).rejects.toThrow("limit");
  for (const user of [{ email }, { email:"other@example.test", email_confirmed_at:"2026-01-01" }]) {
    send.mockResolvedValueOnce(Response.json({user: {id:"1", ...user}, access_token:"test", expires_in:3600}));
    await expect(api.verify(email, "123456")).rejects.toThrow("session");
  }
});
