import { createQaReadHandler } from "./handler.ts";

Deno.serve(createQaReadHandler((name) => Deno.env.get(name)));
