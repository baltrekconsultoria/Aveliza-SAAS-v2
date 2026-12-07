// Read private opening manifest from stdin. Never print input, identifiers or stack traces.
import {validateOpening} from "./persist07OpeningManifest.mjs";
const chunks=[];let length=0;
try{
 for await(const chunk of process.stdin){length+=chunk.length;if(length>16*1024*1024)throw Error("INPUT_TOO_LARGE");chunks.push(chunk);}
 const result=validateOpening(JSON.parse(Buffer.concat(chunks).toString("utf8")));
 console.log(JSON.stringify(result,null,2));if(!result.ok)process.exitCode=1;
}catch{console.error(JSON.stringify({ok:false,errors:["PRIVATE_INPUT_INVALID"]}));process.exitCode=1;}
