import { gateway, type Env } from "../_shared/stripe.ts";

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
};

export async function billing(request: Request, env: Env, send = fetch) {
  const reply = (value: object, status = 200) => Response.json(value, { status, headers });
  if (request.method === "OPTIONS") return new Response(null, { headers });
  if (request.method !== "POST") return reply({}, 405);
  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) return reply({}, 401);
  const api = gateway(env, send);
  if (!api) return reply({}, 503);
  const {stripe, db, reconcile, site, admin, live, back} = api;
  try {
    const auth = await send(site + "/auth/v1/user", {headers: {apikey: admin, authorization}});
    if (!auth.ok) return reply({}, 401);
    const user = await auth.json();
    if (!user.email_confirmed_at || !user.email || !user.id) return reply({}, 403);
    const {action, mode} = await request.json();
    if (mode !== (live ? "live" : "test") || !["status","pro","checkout","portal"].includes(action))
      return reply({}, 400);
    let row = await db("?user_id=eq." + encodeURIComponent(user.id));
    if (!row) {
      if (action === "status") return reply({state:"none",pro:false,processing:false});
      if (action === "portal") return reply({},404);
      const customer = await stripe("customers", {
        email:user.email, "metadata[freelio_user]":user.id,
      }, "freelio-customer-" + user.id);
      row = await db("", "POST", {user_id:user.id, customer_id:customer.id});
    }
    const customer = row.customer_id;
    if (action === "portal") {
      const portal = await stripe("billing_portal/sessions", {customer, return_url:back});
      return reply({url:portal.url});
    }
    if (action === "status") return reply(await reconcile(row));

    const once = action === "pro";
    const price = once ? api.pro : api.price;
    const sessions = await stripe("checkout/sessions?" + new URLSearchParams({customer,limit:"100"}));
    const status = await reconcile(row);
    if (once ? status.pro || status.processing : status.state !== "none") return reply(status);
    const previous = sessions.data.find((item: {metadata?: Record<string,string>}) =>
      item.metadata?.freelio_price === price);
    if (previous?.status === "open") return reply({url:previous.url});
    if (sessions.has_more && !previous) throw Error();
    const checkout = await stripe("checkout/sessions", {
      mode: once ? "payment" : "subscription", customer,
      "line_items[0][price]":price, "line_items[0][quantity]":"1",
      "metadata[freelio_price]":price, client_reference_id:user.id,
      success_url:back, cancel_url:back,
    }, ["freelio",customer,price,previous?.id || "first"].join("-"));
    return reply({url:checkout.url});
  } catch {
    return reply({error:"billing_unavailable"},502);
  }
}
