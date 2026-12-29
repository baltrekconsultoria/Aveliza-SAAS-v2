import { createOrderLimitsHandler } from './handler.ts';

Deno.serve(createOrderLimitsHandler(name => Deno.env.get(name)));
