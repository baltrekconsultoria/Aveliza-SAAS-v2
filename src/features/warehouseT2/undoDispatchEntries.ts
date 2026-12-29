/** Remove only entries created by the last assignment; shared by NET-08 and session evaluation. */
export function undoDispatchEntries<T extends {readonly id:string}>(entries:readonly T[],ids:readonly string[]):T[]{
 const removed=new Set(ids);return entries.filter(entry=>!removed.has(entry.id));
}
