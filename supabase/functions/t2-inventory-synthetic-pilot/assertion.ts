export async function signTrainingCommand(secret:string,actor:string,session:string,operation:string,body:string,requestKey:string,now=Date.now()){
 if(!/^[0-9a-f]{64}$/.test(secret))throw new Error("A3_ASSERTION_NOT_CONFIGURED");
 const bytes=new Uint8Array(32);for(let i=0;i<32;i++)bytes[i]=parseInt(secret.slice(i*2,i*2+2),16);
 const expiry=Math.floor(now/1000)+20;
 const msg=[actor.toLowerCase(),session.toLowerCase(),operation,requestKey.toLowerCase(),String(expiry),body].join(":");
 const key=await crypto.subtle.importKey("raw",bytes,{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 const mac=await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(msg));
 return {expiry,signature:Array.from(new Uint8Array(mac),b=>b.toString(16).padStart(2,"0")).join("")};
}
