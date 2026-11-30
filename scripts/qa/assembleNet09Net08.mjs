import { cp, mkdir, readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';

// Creates a local review artifact only. It deliberately produces no hosting configuration.
const source08 = 'dist-qa-standalone';
const source09 = 'dist/net09-integrated';
const name = process.env.D32B_REVIEW_NAME ?? 'd32b-review';
assert.match(name, /^d32b-review(?:-[a-z0-9-]+)?$/, 'INVALID_REVIEW_NAME');
const target = join('dist', name);
const listing = await readdir(source08);
assert.ok(listing.includes('index.html'), 'NET08_ENTRY_MISSING');
assert.ok(!listing.includes('net09'), 'NET08_PREFIX_COLLISION');
const entry09 = await readFile(join(source09, 't1-read-local.html'), 'utf8');
assert.match(entry09, /["']\/net09\/assets\//, 'NET09_ASSET_BASE_MISMATCH');
await mkdir(target, { recursive: true });
assert.equal((await readdir(target)).length, 0, 'TARGET_NOT_EMPTY');
await cp(source08, target, { recursive: true, errorOnExist: true });
await cp(source09, join(target, 'net09'), { recursive: true, errorOnExist: true });
console.log('D32B_LOCAL_COMPOSITION_PASS');
