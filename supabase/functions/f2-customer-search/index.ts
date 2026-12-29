import {createCustomerSearchHandler} from './handler.ts';
const env=(name:string)=>Deno.env.get(name);
Deno.serve(createCustomerSearchHandler(env));
