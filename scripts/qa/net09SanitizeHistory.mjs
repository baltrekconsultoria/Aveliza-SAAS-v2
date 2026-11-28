// Solo CI desechable. Sustituye los valores de 14 semillas nominales históricas;
// no cambia DDL, funciones, permisos ni el repositorio. Falla ante cualquier deriva.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
const output=process.argv[2];
if(!output || !output.endsWith('/net09-sanitized-migrations'))throw Error('Destino temporal requerido');
mkdirSync(output,{recursive:true});
const specs=[
 ['20260824210000_route_destinations_catalog.sql','destinations',3],
 ['20260826130000_route_origins_catalog.sql','origins',5],
 ['20260922204549_purchasing_companies_compatibility.sql','purchasing_companies',6],
];
for(const [file,table,count] of specs){
 const original=readFileSync(join('supabase/migrations',file),'utf8');
 const pattern=new RegExp(`^insert into public\\.${table} \\(name\\) values \\('(?:[^']|'')*'\\)`,'gm');
 let found=0;
 const sanitized=original.replace(pattern,()=>`insert into public.${table} (name) values ('NET09 SYNTHETIC ${table} ${++found}')`);
 if(found!==count)throw Error(`Deriva de semillas: ${file} (${found}/${count})`);
 writeFileSync(join(output,file),sanitized);
}
console.log('NET09 historical nominal seeds replaced in temporary SQL: 14');
