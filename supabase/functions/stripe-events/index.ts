import { events } from "./handler.ts";
Deno.serve(request => events(request, name => Deno.env.get(name) || ""));
