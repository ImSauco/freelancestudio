import { expect, it, vi } from "vitest";
import { createHmac } from "node:crypto";
import { billing } from "../../../supabase/functions/billing/handler";
import { events } from "../../../supabase/functions/stripe-events/handler";

const config: Record<string, string> = {
  STRIPE_SECRET_KEY:"sk_test_example", STRIPE_SUBSCRIPTION_PRICE:"price_basic", STRIPE_PRO_PRICE:"price_pro",
  BILLING_RETURN_URL:"https://example.test", SUPABASE_URL:"https://example.supabase.co",
  SUPABASE_SERVICE_ROLE_KEY:"server", STRIPE_WEBHOOK_SECRET:"whsec_test",
};
const env = (key:string) => config[key] || "";
const user = {id:"uid",email:"user@example.test",email_confirmed_at:"today"};
const customers = [{customer_id:"cus_1",user_id:"uid",revision:0}];
const empty = {data:[],has_more:false};
const checkout = {url:"https://checkout.stripe.com/c/pay/test"};
const charge = {paid:true,customer:"cus_1",refunded:false,disputed:false};
const active = {status:"active",latest_invoice:{status:"paid",charge},current_period_end:Date.now()/1000+3600};
const purchase = {id:"cs_test",payment_status:"paid",mode:"payment",client_reference_id:"uid",
  metadata:{freelio_price:"price_pro"},payment_intent:{latest_charge:charge}};
const lines = {data:[{price:{id:"price_pro"}}]};
function queue(results: unknown[]) {
  return vi.fn(async (_url:string | URL | Request, _options?:RequestInit) => Response.json(results.shift()));
}
function invoke(action:string, results:unknown[], key=config.STRIPE_SECRET_KEY, mode="test") {
  const mock = queue(results);
  const request = new Request("https://example.test", {
    method:"POST", headers:{authorization:"Bearer abc"},
    body: JSON.stringify({action,mode,price:"price_fake",customer:"cus_fake",user_id:"fake"}),
  });
  const result = billing(request, name => name === "STRIPE_SECRET_KEY" ? key : env(name),mock);
  return {mock,result};
}

it("separa producción de pruebas y exige identidad confirmada", async () => {
  const {mock,result} = invoke("checkout", [], "sk_live_invalid");
  expect((await result).status).toBe(503);
  expect(mock).not.toHaveBeenCalled();
  expect((await invoke("checkout",[user],config.STRIPE_SECRET_KEY,"live").result).status).toBe(400);
  expect((await invoke("checkout",[{}]).result).status).toBe(403);
  expect((await billing(new Request("https://example.test",{method:"POST"}),env)).status).toBe(401);
});

it.each([["checkout","subscription","price_basic"],["pro","payment","price_pro"]])(
  "crea %s con cliente y precio fijados por el servidor", async (action,mode,price) => {
    const {mock,result} = invoke(action,[user,[],{id:"cus_1"},customers,empty,empty,empty,customers,checkout]);
    expect(await (await result).json()).toEqual(checkout);
    const last = mock.mock.calls.at(-1)!;
    expect(last[0]).toBe("https://api.stripe.com/v1/checkout/sessions");
    const fields = last[1]?.body as URLSearchParams;
    expect(fields.get("customer")).toBe("cus_1");
    expect(fields.get("mode")).toBe(mode);
    expect(fields.get("line_items[0][price]")).toBe(price);
    expect(fields.get("client_reference_id")).toBe("uid");
  });

it.each([
  [active,"active"],[{...active,cancel_at_period_end:true},"ending"],
  [{...active,status:"past_due"},"pending"],[{...active,status:"canceled"},"none"],
  [{...active,current_period_end:1},"pending"],[{...active,latest_invoice:null},"pending"],
  [{...active,latest_invoice:{status:"paid",charge:{...charge,refunded:true}}},"pending"],
] as const)("reconcilia %j",async (subscription,state) => {
  const {result} = invoke("status",[user,customers,{data:[subscription]},empty,customers]);
  expect(await (await result).json()).toMatchObject({state,pro:false});
});

it("evita duplicar Pro y comprueba la línea de precio",async () => {
  const {result} = invoke("pro",[user,customers,empty,empty,{data:[purchase]},lines,customers]);
  expect(await (await result).json()).toMatchObject({pro:true});
  const wrong = invoke("status",[user,customers,empty,{data:[purchase]},empty,customers]);
  expect(await (await wrong.result).json()).toMatchObject({pro:false});
});

it("conserva Pro cuando vence la suscripción y retira Pro tras una disputa", async () => {
  const paid = invoke("status",[user,customers,{data:[{status:"canceled"}]},{data:[purchase]},lines,customers]);
  expect(await (await paid.result).json()).toMatchObject({state:"none",pro:true});
  const disputed = {...purchase,payment_intent:{latest_charge:{...charge,disputed:true}}};
  const removed = invoke("status",[user,customers,empty,{data:[disputed]},customers]);
  expect(await (await removed.result).json()).toMatchObject({pro:false});
});

it("reutiliza un pago abierto y rechaza escrituras en conflicto",async () => {
  const open = {data:[{...checkout,status:"open",metadata:{freelio_price:"price_basic"}}]};
  const reused = invoke("checkout",[user,customers,open,empty,empty,customers]);
  expect(await (await reused.result).json()).toEqual(checkout);
  const conflict = invoke("checkout",[user,customers,empty,empty,empty,[]]);
  expect((await conflict.result).status).toBe(502);
});

it("abre el portal del cliente registrado",async () => {
  const portal = {url:"https://billing.stripe.com/p/session/test"};
  const {result,mock} = invoke("portal",[user,customers,portal]);
  expect(await (await result).json()).toEqual(portal);
  expect((mock.mock.calls.at(-1)![1]?.body as URLSearchParams).get("customer")).toBe("cus_1");
});

function notice(age=0,alter=false) {
  const body = JSON.stringify({type:"invoice.paid",livemode:false,data:{object:{customer:"cus_1"}}});
  const t = Math.floor(Date.now()/1000)-age;
  const signature = createHmac("sha256",config.STRIPE_WEBHOOK_SECRET).update(t+"."+body).digest("hex");
  return new Request("https://example.test",{method:"POST",body:alter?body+" ":body,
    headers:{"stripe-signature":"t="+t+",v1="+signature}});
}
it("rechaza firmas inválidas y caducadas antes de consultar datos",async () => {
  const mock = queue([]);
  for (const req of [notice(301),notice(0,true)]) expect((await events(req,env,mock)).status).toBe(400);
  expect(mock).not.toHaveBeenCalled();
});
it("un aviso de pago antiguo o repetido no restaura un plan cancelado",async () => {
  for (const revision of [0,1]) {
    const mock = queue([[{...customers[0],revision}],empty,empty,customers]);
    expect((await events(notice(),env,mock)).status).toBe(204);
    expect(JSON.parse(String(mock.mock.calls.at(-1)![1]?.body))).toMatchObject({
      subscription_state:"none",pro:false,revision:revision+1,
    });
  }
});
