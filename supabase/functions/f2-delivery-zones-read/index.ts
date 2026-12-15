import { createZonesHandler } from './handler.ts';

Deno.serve(createZonesHandler(name => Deno.env.get(name)));
