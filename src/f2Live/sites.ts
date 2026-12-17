/** Sedes operativas y sus destinos de rutas T1. Las zonas de entrega comercial no son sedes.
 *  Para incorporar una sede se agrega aquí con el identificador de su destino T1. */
export type Site={id:string;name:string;destinationIds:readonly string[]};
export const sites:readonly Site[]=[
 {id:'bambues',name:'Bambúes',destinationIds:['9f014d6e-6291-42af-881d-5c583944a275']},
 {id:'ica',name:'Ica',destinationIds:['65099a37-ad55-464e-a7f8-9d18ba1a1187']},
 {id:'trapiche',name:'Trapiche',destinationIds:['4c51e740-09b9-44eb-949b-62c49dac861c']},
];
/** Primera sede en operación. Aún no existe sede por usuario, así que la pantalla no permite cambiarla. */
export const operationalSite=sites[0];
export const belongsToSite=(site:Site,destinationId:string)=>site.destinationIds.includes(destinationId.toLowerCase());
