import { test } from 'node:test';
globalThis.Deno = { test(name, fn) { if (name.startsWith('47B ')) test(name, fn); } };
await import('./supabase/functions/warehouse-t2-sharepoint-qa-read/handler_test.ts');
