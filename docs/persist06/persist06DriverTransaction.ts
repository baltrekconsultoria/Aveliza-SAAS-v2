/** Shared driver transaction adapter; the connection factory remains server-only.
 * Postgres.js begin resolves after commit, or rejects if commit is unconfirmed.
 * The port checks actual login/effective role and transaction mode in SQL.
 */
import type {ReadOnlyTransaction} from "./persist06HostedSqlPort.ts";
type Query=(statement:string,parameters:readonly (string|number)[])=>Promise<readonly Record<string,unknown>[]>;
type Begin=(mode:"read only"|"read write",fn:(query:Query)=>Promise<unknown>)=>Promise<unknown>;
export function bindDriverTransaction(begin:Begin,mode:"read only"|"read write"):ReadOnlyTransaction{
 return async <T>(fn:(query:Query)=>Promise<T>):Promise<T>=>await begin(mode,fn) as T;
}
