import type {DemoState} from './model';
/** Fictitious figures, packaged exclusively in the standalone demonstration. */
const day='2026-01-01',unit='JABAS',component='quantity',supplier='proveedor-ficticio',product='producto-ficticio',sourceRevision='revision-ficticia';
const functionalKey={farm:'granja-ficticia',bird:'ave-ficticia',price_category:'precio-ficticio',product:'producto-ficticio'};
export const initialDemo:DemoState={simulation:true,day,version:1,
 supplies:[{id:'s',day,unit,component,functionalKey,purchaseItemId:'linea-compra-ficticia',routeLineId:'linea-ruta-ficticia',guideProduct:product,product,crateType:null,supplier,trailer:'origen-ficticio',guide:30,adjusted:30,received:null},{id:'s2',day,unit,component,functionalKey,purchaseItemId:'linea-compra-ficticia-b',routeLineId:'linea-ruta-ficticia-b',guideProduct:product,product,crateType:null,supplier:'proveedor-ficticio-b',trailer:'origen-ficticio-b',guide:25,adjusted:25,received:null}],
 demands:[{id:'d',day,unit,component,sourceLineId:'linea-venta-ficticia',sourceRevision,orderId:'pedido-ficticio',product,supplier,original:30}],
 distributions:[{id:'distribucion',day,unit,component,functionalKey,demandId:'d',sourceRevision,product,supplier,quantity:0}],
 assignments:[],weighings:[],sequences:{zones:[{zoneId:'Zona ejemplo A',position:1},{zoneId:'Zona ejemplo B',position:2}],trucks:[],orders:[]}
};
