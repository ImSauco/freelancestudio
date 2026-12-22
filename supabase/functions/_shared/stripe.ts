export type Env = (key: string) => string;

export function gateway(env: Env, send: typeof fetch) {
  const key = env("STRIPE_SECRET_KEY");
  const live = env("BILLING_MODE") === "live";
  const price = env("STRIPE_SUBSCRIPTION_PRICE");
  const pro = env("STRIPE_PRO_PRICE");
  const site = env("SUPABASE_URL");
  const admin = env("SUPABASE_SERVICE_ROLE_KEY");
  const back = env("BILLING_RETURN_URL");
  if (!site || !admin || !key.startsWith(live ? "sk_live_" : "sk_test_") ||
      !/^price_\w+$/.test(price) || !/^price_\w+$/.test(pro) || price === pro ||
      !back.startsWith("https://")) return null;

  async function stripe(path: string, fields?: Record<string, string>, idempotency?: string) {
    const result = await send("https://api.stripe.com/v1/" + path, {
      method: fields ? "POST" : "GET",
      headers: {
        Authorization: "Bearer " + key, "Stripe-Version": "2024-06-20",
        ...(idempotency ? { "Idempotency-Key": idempotency } : {}),
      },
      body: fields ? new URLSearchParams(fields) : undefined,
    });
    if (!result.ok) throw Error();
    return result.json();
  }

  async function db(filter: string, method = "GET", data?: object) {
    const response = await send(site + "/rest/v1/billing_customers" + filter, {
      method, headers: {apikey: admin, Authorization: "Bearer " + admin,
        "Content-Type":"application/json", Prefer:"return=representation"},
      body: data && JSON.stringify(data),
    });
    if (!response.ok) throw Error();
    const [row] = await response.json();
    if (!row && method !== "GET") throw Error("Concurrent change");
    return row;
  }

  // Read authoritative Stripe objects even when a notification arrives late or twice.
  async function reconcile(row: {customer_id: string; user_id: string; revision: number}) {
    const customer = row.customer_id;
    const subs = await stripe("subscriptions?" + new URLSearchParams({
      customer, price, status:"all", limit:"100", "expand[]":"data.latest_invoice.charge",
    }));
    if (subs.has_more) throw Error();
    type Charge = {paid:boolean; refunded:boolean; disputed:boolean; customer:string};
    const valid = (charge: Charge) => charge?.paid === true && charge.customer === customer &&
      charge.refunded === false && charge.disputed === false;
    let state = "none";
    for (const sub of subs.data) {
      if (["canceled","incomplete_expired"].includes(sub.status)) continue;
      const invoice = sub.latest_invoice;
      if (sub.status === "active" && invoice?.status === "paid" && valid(invoice.charge) &&
          sub.current_period_end > Date.now()/1000) {
        state = sub.cancel_at_period_end || sub.cancel_at ? "ending" : "active";
        break;
      }
      state = "pending";
    }

    let owned = false;
    let pending = false;
    let cursor = "";
    do {
      const query = new URLSearchParams({customer, status:"complete", limit:"100",
        "expand[]":"data.payment_intent.latest_charge"});
      if (cursor) query.set("starting_after", cursor);
      const sessions = await stripe("checkout/sessions?" + query);
      for (const session of sessions.data) {
        if (session.mode !== "payment" || session.metadata?.freelio_price !== pro ||
            session.client_reference_id !== row.user_id) continue;
        if (session.payment_intent?.status === "processing") pending = true;
        if (session.payment_status !== "paid" || !valid(session.payment_intent?.latest_charge)) continue;
        const lines = await stripe("checkout/sessions/" + session.id + "/line_items");
        if (lines.data.length === 1 && lines.data[0].price?.id === pro) {
          owned = true;
          break;
        }
      }
      cursor = sessions.has_more ? sessions.data.at(-1).id : "";
    } while (cursor && !owned);

    await db("?customer_id=eq." + encodeURIComponent(customer) + "&revision=eq." + row.revision, "PATCH", {
      pro: owned, subscription_state:state, checked_at:new Date().toISOString(), revision:row.revision + 1,
    });
    return {state, pro:owned, processing:pending && !owned};
  }

  return {stripe, db, reconcile, live, price, pro, site, admin, back};
}
