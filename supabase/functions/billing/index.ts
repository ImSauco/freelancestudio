import { billing } from "./handler.ts";

Deno.serve((request) => billing(request, (name) => Deno.env.get(name) || ""));
