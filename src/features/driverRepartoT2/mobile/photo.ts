import type {NewPhoto} from './operations';

export function readBytes(file:Blob):Promise<ArrayBuffer>{
 if(typeof file.arrayBuffer==='function')return file.arrayBuffer();
 return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result as ArrayBuffer);r.onerror=()=>reject(r.error);r.readAsArrayBuffer(file);});
}

/** Reduce la fotografía de la cámara (lado mayor 1600 px, JPEG) para que la cola offline no llene el dispositivo. Sin canvas, se guarda tal cual. */
export async function preparePhoto(file:File,takenAt:string,maxSide=1600):Promise<NewPhoto>{
 try{
  if(typeof createImageBitmap==='function'&&typeof document!=='undefined'){
   const bitmap=await createImageBitmap(file),scale=Math.min(1,maxSide/Math.max(bitmap.width,bitmap.height));
   if(scale<1||file.type!=='image/jpeg'){
    const canvas=document.createElement('canvas');canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);
    const ctx=canvas.getContext('2d');
    if(ctx){ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
     const blob=await new Promise<Blob|null>(r=>canvas.toBlob(r,'image/jpeg',0.8));
     if(blob)return {bytes:await readBytes(blob),mime:'image/jpeg',takenAt};}
   }
  }
 }catch{/* se conserva el original */}
 return {bytes:await readBytes(file),mime:file.type||'image/jpeg',takenAt};
}

export function photoUrl(bytes:ArrayBuffer,mime:string):string{
 try{if(typeof URL!=='undefined'&&typeof URL.createObjectURL==='function')return URL.createObjectURL(new Blob([bytes],{type:mime}));}catch{/* sin URL de objeto: se usa data URL */}
 let s='';new Uint8Array(bytes).forEach(b=>{s+=String.fromCharCode(b);});return 'data:'+mime+';base64,'+btoa(s);
}
