import { cp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';

// Creates a local review artifact only. It deliberately produces no hosting configuration.
const source08 = 'dist-qa-standalone';
const profile = process.env.D32B_NET09_PROFILE ?? 'connected';
assert.ok(['connected', 'synthetic'].includes(profile), 'INVALID_NET09_PROFILE');
const source09 = profile === 'synthetic' ? 'dist/net09-d32b1-synthetic' : 'dist/net09-integrated';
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
await writeFile(join(target, 'net09', 'index.html'), entry09, { flag: 'wx' });
console.log('D32B_LOCAL_COMPOSITION_PASS');
