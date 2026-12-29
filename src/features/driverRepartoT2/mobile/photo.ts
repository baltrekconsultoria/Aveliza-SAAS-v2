import type {NewPhoto} from './operations';

export function readBytes(file:Blob):Promise<ArrayBuffer>{
 if(typeof file.arrayBuffer==='function')return file.arrayBuffer();
 return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result as ArrayBuffer);r.onerror=()=>reject(r.error);r.readAsArrayBuffer(file);});
}

export const UNREADABLE_PHOTO='La imagen no se puede abrir; tome la fotografía otra vez.';
/** Verdadero si el navegador puede decodificar los bytes. Sin decodificador (pruebas en Node) no se puede afirmar lo contrario. */
export async function decodes(bytes:ArrayBuffer,mime:string):Promise<boolean>{
 if(typeof createImageBitmap!=='function')return true;
 try{const bitmap=await createImageBitmap(new Blob([bytes],{type:mime}));const ok=bitmap.width>0&&bitmap.height>0;bitmap.close?.();return ok;}catch{return false;}
}

/**
 * La fotografía se decodifica y se vuelve a codificar (JPEG, lado mayor 1600 px): solo entra en la cola una imagen que
 * el navegador pudo abrir. El servidor comprueba firma y longitud, no la decodificación.
 */
export async function preparePhoto(file:File,takenAt:string,maxSide=1600):Promise<NewPhoto>{
 if(typeof createImageBitmap!=='function'||typeof document==='undefined')return {bytes:await readBytes(file),mime:file.type||'image/jpeg',takenAt};
 let bitmap:ImageBitmap;
 try{bitmap=await createImageBitmap(file);}catch{throw new Error(UNREADABLE_PHOTO);}
 const scale=Math.min(1,maxSide/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement('canvas');
 canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
 canvas.getContext('2d')?.drawImage(bitmap,0,0,canvas.width,canvas.height);
 const blob=await new Promise<Blob|null>(r=>canvas.toBlob(r,'image/jpeg',0.8));
 if(!blob)throw new Error(UNREADABLE_PHOTO);
 return {bytes:await readBytes(blob),mime:'image/jpeg',takenAt};
}

export function photoUrl(bytes:ArrayBuffer,mime:string):string{
 try{if(typeof URL!=='undefined'&&typeof URL.createObjectURL==='function')return URL.createObjectURL(new Blob([bytes],{type:mime}));}catch{/* sin URL de objeto: se usa data URL */}
 let s='';new Uint8Array(bytes).forEach(b=>{s+=String.fromCharCode(b);});return 'data:'+mime+';base64,'+btoa(s);
}
