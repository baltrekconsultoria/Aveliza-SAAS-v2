// Generates review candidates from the previously tested transaction bodies.
// The generated files are not authorization to run them against hosted data.
import { readFileSync, writeFileSync } from 'node:fs';

const root = 'labs/f45b-p07/';
const out = 'labs/f51b/';
for (const [input, output, table] of [
  ['P07_LOTE_AUTORIZADO_BORRADOR.sql', 'p07-grant.sql', 'f48b_before'],
  ['NET09_RENOVACION_BORRADOR.sql', 'net09-grant.sql', 'f45b_before'],
  ['P07_REVERSION_LOTE_BORRADOR.sql', 'p07-reverse.sql', null],
  ['NET09_REVERSION_BORRADOR.sql', 'net09-reverse.sql', null],
]) {
  let sql = readFileSync(root + input, 'utf8');
  if ((sql.match(/^ROLLBACK;$/gm) || []).length !== 1) throw Error('UNEXPECTED_SOURCE');
  const marker = table ? `\\pset format unaligned\n\\pset tuples_only on\n\\o :before_path\nSELECT coalesce(jsonb_agg(to_jsonb(b)), '[]'::jsonb) FROM ${table} b;\n\\o\nCOMMIT;` : 'COMMIT;';
  sql = sql.replace(/^ROLLBACK;$/m, marker);
  sql = '-- REVIEW CANDIDATE: requires explicit intervention authorization.\n' + sql;
  writeFileSync(out + output, sql, { flag: 'w' });
}
