import assert from 'node:assert/strict';
import {createServer} from 'vite';
import React from 'react';
import {renderToString} from 'react-dom/server';
import {resolve} from 'node:path';
process.env.VITE_AUTH_MODE='supabase';process.env.VITE_QA_MODE='false';
process.env.VITE_SUPABASE_URL='https://tvwjtuotawpamkgtiote.supabase.co';
process.env.VITE_SUPABASE_PUBLISHABLE_KEY='sb_publishable_synthetic_test';
const server=await createServer({configFile:false,resolve:{alias:[{find:'react-router-dom',replacement:resolve('node_modules/react-router-dom/dist/index.mjs')},{find:'react-router',replacement:resolve('node_modules/react-router/dist/development/index.mjs')}]},optimizeDeps:{noDiscovery:true},server:{middlewareMode:true},ssr:{noExternal:['react-router-dom','react-router']},appType:'custom'});
try{
 const {MemoryRouter}=await server.ssrLoadModule('react-router-dom');
 const {Session}=await server.ssrLoadModule('/src/f2Live/LiveApp.tsx');
 const {AuthContext}=await server.ssrLoadModule('/src/features/auth/AuthContext.ts');
 const base={loading:false,mode:'supabase',session:null,user:null,profile:null,role:null,status:'anonymous',error:null,signedOut:false,demoUsers:[],signIn:async()=>{},signOut:async()=>{},requestPasswordRecovery:async()=>{},updatePassword:async()=>{},refreshProfile:async()=>{}};
 const render=value=>renderToString(React.createElement(MemoryRouter,null,React.createElement(AuthContext.Provider,{value},React.createElement(Session))));
 const anon=render(base);assert.match(anon,/Correo electrónico/);assert.match(anon,/Contraseña/);assert.doesNotMatch(anon,/Consulta T1 candidata|Pedidos de venta|Accesos de demostración/);
 const user={id:'00000000-0000-4000-8000-000000000001',name:'Usuario sintético',role:'net09_viewer'};
 const viewer=render({...base,status:'authenticated',user,role:'net09_viewer'});assert.match(viewer,/herramienta general de rutas está fuera del alcance/);for(const name of ['Pedidos de venta','Asignación de jabas','Hoja de despacho','Asignación de pedidos','Pesadas','Almacén y stock'])assert.ok(viewer.includes(name),name);
 assert.match(viewer,/Gestión de pedidos/);assert.match(viewer,/Herramientas de consulta/);for(const label of ['Compras','Grilla de ventas','Asignación de pedidos','Pesadas'])assert.ok(viewer.includes(label),label);
 const admin=render({...base,status:'authenticated',user:{...user,role:'administrator'},role:'administrator'});for(const label of ['Compras','Grilla de ventas','Asignación de pedidos','Pesadas','Almacén y stock'])assert.ok(admin.includes(label),label);
 const buyer=render({...base,status:'authenticated',user,role:'buyer'});assert.match(buyer,/Pedidos de venta/);assert.doesNotMatch(buyer,/Gestión de pedidos|Almacén y stock|>Pesadas</);
 const programmer=render({...base,status:'authenticated',user,role:'t1_programmer'});assert.match(programmer,/Compras y rutas T1/);assert.doesNotMatch(programmer,/Gestión de pedidos|Pedidos de venta|Almacén y stock/);
 const inactive=render({...base,status:'inactive',user,role:'net09_viewer'});assert.match(inactive,/perfil no están habilitados/);assert.doesNotMatch(inactive,/Consulta T1 candidata/);
 const views=await server.ssrLoadModule('/src/features/warehouseT2/WarehouseT2LiveEmptyViews.tsx');
 for(const name of ['LiveDispatchSheet','LiveDispatchBoard','LiveWeighingHmi']){const markup=renderToString(React.createElement(views[name]));assert.match(markup,/no conectada/i);assert.match(markup,/disabled=""/);assert.doesNotMatch(markup,/Proveedor A QA|MOCK-PED|Cliente QA|\d+\.\d+ kg/);}
 console.log('F2_LIVE_SESSION_PASS: login, anonymous boundary, viewer visibility and inactive profile; synthetic SSR');
}finally{await server.close();}
