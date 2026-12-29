import {readFileSync} from 'node:fs';
const categories=[
  ['IMAGE',/pull access denied|failed to (?:pull|download)|error pulling image|toomanyrequests/i],
  ['PORT',/port is already allocated|address already in use/i],
  ['HEALTH',/unhealthy|health.?check/i],
  ['MIGRATION',/migration|migrating/i],
  ['CONFIG',/config(?:uration)? (?:error|invalid)|failed to parse config/i],
  ['SERVICE',/failed to start|container.*(?:failed|error)/i],
];
try {
  const log=readFileSync(process.argv[2],'utf8');
  const found=categories.filter(([,pattern])=>pattern.test(log));
  for (const [code] of found) console.log(`D33B2_START_${code}`);
  for (const service of ['db','auth','rest','kong','storage','realtime','studio']) {
    if (new RegExp(`supabase_${service}_aveliza-d32b1-local\\b`,'i').test(log)) console.log(`D33B2_SERVICE_${service.toUpperCase()}`);
  }
  if (!found.length) console.log('D33B2_START_UNCLASSIFIED');
} catch { console.log('D33B2_START_LOG_UNAVAILABLE'); }
