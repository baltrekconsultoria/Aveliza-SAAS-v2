/** Review ZIP scanner. Never print matched values, JWTs, or bundle contents.
 * Bare API-key prefix literals in SDKs are not credentials. Reject concrete
 * secret-looking tokens as well as any complete unexpected publishable key.
 */
import assert from "node:assert/strict";
import {readFileSync,readdirSync} from "node:fs";
import {join} from "node:path";
export function categories(source){
 const found=new Set();
 const forbidden=["P06_QA_RO_DB_URL","P06_QA_RW_DB_URL","P06_QA_RO_HMAC_HEX","P06_QA_RW_HMAC_HEX","R2_SECRET_ACCESS_KEY","/qa-session","/qa-command","/functions/v1/persist06-qa/write"];
 for(const marker of forbidden)if(source.includes(marker))found.add("PRIVATE_MARKER:"+marker);
 // Supabase SDK may contain the bare prefix as a string/regex; no actual key
 // can be just the prefix. Reject any nonempty credential-shaped suffix.
 if(/sb_secret_[A-Za-z0-9_-]+/.test(source))found.add("SECRET_KEY_VALUE");
 for(const match of source.matchAll(/sb_publishable_[A-Za-z0-9_-]+/g))if(match[0]!=="sb_publishable_fixture")found.add("UNEXPECTED_PUBLISHABLE_KEY");
 if(/postgres(?:ql)?:\/\//i.test(source))found.add("DATABASE_URL");
 // Any JWT-shaped literal in a static review build is unexpected. Decode no
 // payload and do not log it; a user JWT must only exist at runtime.
 if(/eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{12,}/.test(source))found.add("JWT_VALUE");
 return [...found];
}
assert.deepEqual(categories('"sb_secret_" + token; /sb_secret_/; "sb_publishable_fixture"'),[]);
for(const [value,category] of [
 ["sb_secret_"+"not_a_real_key","SECRET_KEY_VALUE"],
 ["sb_publishable_"+"unexpected","UNEXPECTED_PUBLISHABLE_KEY"],
 ["postgresql"+"://fixture.invalid/db","DATABASE_URL"],
 ["eyJ"+"A".repeat(12)+"."+"B".repeat(16)+"."+"C".repeat(16),"JWT_VALUE"],
 ["P06_QA_RW_HMAC_HEX","PRIVATE_MARKER:P06_QA_RW_HMAC_HEX"],
 ["/functions/v1/persist06-qa/write","PRIVATE_MARKER:/functions/v1/persist06-qa/write"]
])assert.ok(categories(value).includes(category),"scanner negative control "+category);
const dir=process.argv[2];if(!dir)throw Error("P06_SCAN_DIR");
const files=readdirSync(dir,{withFileTypes:true});if(!files.length||files.some(e=>!e.isFile()||!(/\.(js|css)$/.test(e.name))))throw Error("P06_SCAN_UNEXPECTED_ASSET");
let errors=0;
for(const file of files){
 const value=readFileSync(join(dir,file.name),"utf8");
 for(const category of categories(value)){console.error("P06_SCAN_DENIED",file.name,category);errors++;}
 if(value.includes("sb_secret_")&&!categories(value).includes("SECRET_KEY_VALUE"))console.log("P06_SCAN_SDK_PREFIX_ONLY",file.name);
}
if(errors)process.exit(1);
console.log("P06_NETLIFY_SCAN_PASS: prefix-only strings distinguished; negative controls passed");
