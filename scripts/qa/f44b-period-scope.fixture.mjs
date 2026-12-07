// Offline contract experiment only. All dependencies, identities and grants are synthetic.
const civil = x => {
  if (typeof x !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(x)) return false;
  const date = new Date(`${x}T00:00:00Z`);
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === x;
};
const denied = () => { throw new Error('SCOPE_DENIED'); };

// The adapter must obtain actor and grant from trusted server mechanisms, never from client input.
function allowed(grant, actor, module, day, now) {
  return !!grant && typeof actor === 'string' && actor.length > 0 &&
    grant.actor === actor && grant.module === module && grant.revoked === false &&
    civil(grant.from) && civil(grant.through) && civil(day) &&
    grant.from <= day && day <= grant.through &&
    Number.isFinite(Date.parse(grant.expires)) && Number.isFinite(now) && now < Date.parse(grant.expires);
}

export async function readOrderFixture({ actor, day, id, scope, header, detail, now }) {
  if (!civil(day) || typeof id !== 'string' || !id) denied();
  if (!allowed(await scope(), actor, 'sales', day, now())) denied();
  const before = await header(id);
  if (!before || before.id !== id || before.day !== day || !civil(before.day) || typeof before.version !== 'string' || !before.version) denied();
  const lines = await detail(id);
  const after = await header(id);
  if (!after || after.id !== id || after.day !== day || after.version !== before.version) denied();
  if (!allowed(await scope(), actor, 'sales', day, now())) denied();
  return { id, day, sourceVersion: before.version, lines };
}
