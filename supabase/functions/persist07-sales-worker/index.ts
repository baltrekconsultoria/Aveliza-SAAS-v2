import {createWorkerHttpHandler} from "../_shared/persist07SalesWorkerHttp.review.ts";
Deno.serve(createWorkerHttpHandler({env:key=>Deno.env.get(key)??""}));
