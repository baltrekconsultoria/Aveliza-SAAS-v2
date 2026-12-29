import assert from 'node:assert/strict';
import {createServer} from 'vite';
const server=await createServer({configFile:false,optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false},appType:'custom'});
try{
 const {parseProposedSexedEvaluation:parse}=await server.ssrLoadModule('/src/f2Live/proposedSexedEvaluation.ts');
 const e={status:'eligible_jabas',source:'manual_sharepoint_same_version',evidence_revision:'abcdef123456',quantity:0,male_quantity:4,female_quantity:2};
 const l={id:'synthetic-line',product_name:'VIVO',bird_type:'POLLO',unit:'JABAS',quantity:null,male_quantity:4,female_quantity:2,commercial_evaluation:e};
 const o={id:'synthetic-order',sales_status:'Confirmado',delivery_date:'2026-01-01',delivery_date_status:'available',lines:[l]};
 const r={source:'sharepoint_live',complete:true,consulted_at:'2026-01-01T12:00:00Z',order:o};
 const get=x=>parse(x,'synthetic-order','2026-01-01','synthetic-line');
 assert.deepEqual(get(r),{male:4,female:2,evidenceVersion:'abcdef123456'});
 const line=changes=>({...r,order:{...o,lines:[{...l,...changes}]}});
 assert.deepEqual(get(line({product_name:'VIVO PELADO'})),{male:4,female:2,evidenceVersion:'abcdef123456'});
 for(const changes of [{product_name:'OTRO'},{bird_type:'OTRO'},{unit:'UND'},{quantity:1},{male_quantity:5},{female_quantity:3},{commercial_evaluation:null},{commercial_evaluation:{...e,status:'not_accredited'}},{commercial_evaluation:{...e,evidence_revision:''}},{commercial_evaluation:{...e,evidence_revision:'not-hex'}},{commercial_evaluation:{...e,quantity:null}},{commercial_evaluation:{...e,male_quantity:-1}},{commercial_evaluation:{...e,male_quantity:0,female_quantity:0}}])assert.equal(get(line(changes)),null);
 assert.equal(get({...r,complete:false}),null);
 assert.equal(get({...r,order:{...o,sales_status:'Pre-venta'}}),null);
 assert.equal(get({...r,order:{...o,delivery_date:'2026-01-02'}}),null);
 assert.equal(get({...r,order:{...o,delivery_date_status:'ambiguous'}}),null);
 assert.equal(get({...r,order:{...o,lines:[l,l]}}),null);
 assert.equal(parse(r,'different','2026-01-01','synthetic-line'),null);
 assert.equal(get({...r,consulted_at:'invalid'}),null);
 console.log('F2_PROPOSED_SEXED_EVALUATION_PASS: fail-closed proposed parser, no live binding');
}finally{await server.close();}