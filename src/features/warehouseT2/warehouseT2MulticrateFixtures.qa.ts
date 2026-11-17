import type { State } from "./warehouseT2MulticrateQaModel";
export const MULTICRATE_QA:State={
 ingresos:[{id:"ingreso-qa-001",label:"Ingreso QA-001",provenance:"QA",validation:"pendiente"},{id:"ingreso-qa-002",label:"Ingreso QA-002",provenance:"QA",validation:"pendiente"}],
 records:[
 {id:"registro-a",ingresoId:"ingreso-qa-001",type:"Tipo A",original:40,edited:40,unit:"jabas"},
 {id:"registro-b",ingresoId:"ingreso-qa-001",type:"Tipo B",original:25,edited:25,unit:"jabas"},
 {id:"registro-c",ingresoId:"ingreso-qa-001",type:"Tipo C",original:10,edited:10,unit:"jabas"},
 {id:"registro-a",ingresoId:"ingreso-qa-002",type:"Tipo QA distinto",original:0,edited:0,unit:"jabas"},
 {id:"registro-falta",ingresoId:"ingreso-qa-002",type:null,original:null,edited:null,unit:"jabas"},
 {id:"registro-duplicado",ingresoId:"ingreso-qa-002",type:"Tipo QA distinto",original:null,edited:2,unit:"jabas"}]};
