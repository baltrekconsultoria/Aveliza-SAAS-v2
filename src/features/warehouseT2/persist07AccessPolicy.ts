import type {P07Module} from "./persist07ContextCatalog";
/** UI visibility is convenience only; the server still authorizes every RPC. */
export function p07ModulesForRole(role:string):readonly P07Module[]{
 if(role==="administrator")return ["DISPATCH","RECEPTION","REPARTO"];
 if(role==="driver")return ["REPARTO"];
 return [];
}
