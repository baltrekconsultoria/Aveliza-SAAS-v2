import {useEffect,useState} from 'react';
import {supabase} from '../lib/supabase';
import {operationalSite,resolveSite,type Site,type SiteConfigRows} from './sites';
/** Lectura de solo consulta de la configuración de sedes; la seguridad por fila decide qué ve cada usuario (el administrador, todo; un usuario, solo su sede). */
export function useOperationalSite(active:boolean):Site{
 const [rows,setRows]=useState<SiteConfigRows|null>(null);
 useEffect(()=>{
  if(!active){setRows(null);return;}
  let live=true;
  void (async()=>{try{
   const db=supabase as unknown as {from:(table:string)=>{select:(columns:string)=>Promise<{data:unknown[]|null;error:unknown}>}};
   const [s,z,d]=await Promise.all([db.from('sites').select('id,code'),db.from('site_commercial_zones').select('zone_value,site_id'),db.from('site_destinations').select('destination_id,site_id')]);
   if(!live||s.error||z.error||d.error||!s.data||!z.data||!d.data)return;
   setRows({sites:s.data as SiteConfigRows['sites'],zones:z.data as SiteConfigRows['zones'],destinations:d.data as SiteConfigRows['destinations']});
  }catch{/* sin configuración legible se usa la de respaldo */}})();
  return()=>{live=false;};
 },[active]);
 return resolveSite(operationalSite,rows);
}
