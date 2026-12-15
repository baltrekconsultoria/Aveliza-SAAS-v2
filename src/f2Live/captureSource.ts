/** A restored capture is either simulated (no evidence) or physical with complete evidence. Mixed shapes fail closed. */
export function validCaptureSource(capture:Record<string,unknown>):boolean{
 if(capture.source==='simulator')return capture.physical===undefined;
 if(capture.source!=='hardware'||!capture.physical||typeof capture.physical!=='object')return false;
 const e=capture.physical as Record<string,unknown>;
 return e.stability==='not_verified'&&e.operatorConfirmed===true&&typeof e.readingAt==='string'&&Number.isFinite(Date.parse(e.readingAt))&&
  typeof e.samples==='number'&&Number.isSafeInteger(e.samples)&&e.samples>=6&&typeof e.spreadKg==='number'&&e.spreadKg>=0&&e.spreadKg<=0.2000001&&
  ['BAL-01','BAL-02','BAL-03'].includes(String(capture.scaleId))&&typeof capture.gross==='number'&&capture.gross>0&&capture.gross<=500;
}
