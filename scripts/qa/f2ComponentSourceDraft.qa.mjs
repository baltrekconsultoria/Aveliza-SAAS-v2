import assert from 'node:assert/strict';import {createServer} from 'vite';
const server=await createServer({configFile:false,optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false},appType:'custom'});
try{const {parseDraftComponentSourceStatus,validateDraftComponentSourceStatus}=await server.ssrLoadModule('/src/f2Live/componentSourceDraft.ts');
 const meta={quantity:'graph_null',male_quantity:'omitted',female_quantity:'value',unit:'value'};
 const line={quantity:null,male_quantity:null,female_quantity:0,unit:'JABAS',component_source_status:meta};
 assert.deepEqual(validateDraftComponentSourceStatus(line),meta);
 assert.equal(validateDraftComponentSourceStatus({...line,male_quantity:0}),null);
 assert.equal(validateDraftComponentSourceStatus({...line,female_quantity:null}),null);
 assert.equal(validateDraftComponentSourceStatus({...line,quantity:0}),null);
 assert.equal(validateDraftComponentSourceStatus({...line,component_source_status:{...meta,unit:'other'}}),null);
 const {male_quantity,...missing}=line;assert.equal(validateDraftComponentSourceStatus(missing),null);
 assert.equal(parseDraftComponentSourceStatus({...meta,extra:'compatible'}).unit,'value');
 assert.equal(parseDraftComponentSourceStatus({...meta,quantity:'invalid'}).quantity,'invalid');
 assert.equal(parseDraftComponentSourceStatus(null),null);
 console.log('F2_DRAFT_COMPONENT_SOURCE_PASS: zero, source null, omitted, invalid and conflicting pairs kept distinct');
}finally{await server.close();}
