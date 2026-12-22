import { gateway, type Env } from "../_shared/stripe.ts";

async function verified(raw: string, header: string, secret: string) {
  const parts = header.split(",");
  const time = parts.find(p => p.startsWith("t="))?.slice(2);
  if (!time || !/^\d+$/.test(time) || Math.abs(Date.now()/1000 - Number(time)) > 300) return false;
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret),
    {name:"HMAC",hash:"SHA-256"},false,["verify"]);
  for (const part of parts) {
    if (!/^v1=[a-f0-9]{64}$/.test(part)) continue;
    const signature = Uint8Array.from(part.slice(3).match(/../g)!, pair => parseInt(pair,16));
    if (await crypto.subtle.verify("HMAC",key,signature,encoder.encode(time + "." + raw))) return true;
  }
  return false;
}

export async function events(request: Request, env: Env, send = fetch) {
  const api = gateway(env,send);
  const secret = env("STRIPE_WEBHOOK_SECRET");
  if (!api || !secret.startsWith("whsec_")) return new Response(null,{status:503});
  if (request.method !== "POST") return new Response(null,{status:405});
  const raw = await request.text();
  if (!await verified(raw,request.headers.get("stripe-signature") || "",secret))
    return new Response(null,{status:400});
  try {
    const event = JSON.parse(raw);
    if (event.livemode !== api.live) return new Response(null,{status:400});
    const object = event.data.object;
    let id = object.customer;
    if (event.type.startsWith("charge.dispute.") && object.charge)
      id = (await api.stripe("charges/" + encodeURIComponent(object.charge))).customer;
    if (typeof id === "string" && /^cus_\w+$/.test(id)) {
      const row = await api.db("?customer_id=eq." + id);
      if (row) await api.reconcile(row);
    }
    return new Response(null,{status:204});
  } catch {
    return new Response(null,{status:502});
  }
}
