const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const { PGlite } = require('@electric-sql/pglite');
function load(file, dependencies) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText,
    { exports, Date, Map, Set, console, require: name => { assert.ok(name in dependencies, name); return dependencies[name]; } });
  return exports;
}
const amenities = load('src/lib/courtAmenities.ts', {});
const environment = load('src/lib/futsalEnvironment.ts', { './courtAmenities': amenities });
const plain = x => JSON.parse(JSON.stringify(x));
const db = { courtinfo: [], court_amenities: [], court_booking_rules: [], court_surface_counts: [] };
let authorized = true, invalidations = 0;
function from(table) {
  let filters = [], action, values, single = false, range;
  const builder = {
    select() { return this; }, order() { return this; },
    eq(key, value) { filters.push(x => x[key] === value); return this; },
    in(key, values) { filters.push(x => values.includes(x[key])); return this; },
    range(a, b) { range = [a, b]; return this; },
    maybeSingle() { single = true; return this; }, single() { single = true; return this; },
    insert(v) { action = 'insert'; values = v; return this; },
    update(v) { action = 'update'; values = v; return this; },
    upsert(v) { action = 'upsert'; values = v; return this; },
    delete() { action = 'delete'; return this; },
    then(resolve, reject) {
      try {
        let rows = db[table].filter(x => filters.every(f => f(x)));
        if (action === 'insert') {
          rows = (Array.isArray(values) ? values : [values]).map(x => ({ id: `test-${db[table].length}`, ...plain(x) }));
          db[table].push(...rows);
        } else if (action === 'update') rows.forEach(x => Object.assign(x, plain(values)));
        else if (action === 'delete') db[table] = db[table].filter(x => !rows.includes(x));
        else if (action === 'upsert') for (const v of values) {
          const current = db[table].find(x => x.court_id === v.court_id && x.amenity_key === v.amenity_key);
          if (current) Object.assign(current, plain(v)); else db[table].push(plain(v));
        }
        if (range) rows = rows.slice(range[0], range[1] + 1);
        // Simulate the real Data API's default cap, including 13 legacy+new keys.
        rows = rows.slice(0, 1000);
        return Promise.resolve({ data: plain(single ? rows[0] ?? null : rows), error: null }).then(resolve, reject);
      } catch (error) { return Promise.reject(error).then(resolve, reject); }
    },
  };
  return builder;
}
const routes = load('src/app/api/admin/courts/route.ts', {
  '@/lib/normalizeCourtDescription': { normalizeCourtDescription: x => x },
  'next/server': { NextResponse: { json: (body, opts = {}) => ({ body, status: opts.status ?? 200 }) } },
  '@/lib/adminAuth': { denyUnlessAdmin: async () => authorized ? null : { status: 403 } },
  '@/lib/supabaseAdmin': { getSupabaseAdmin: () => ({ from }) },
  '@/lib/homeCourtsCache.server': { invalidateHomeCourtsCache: () => invalidations++ },
  '@/lib/courtAmenities': amenities,
  '@/lib/futsalEnvironment': environment,
});
const req = body => ({ json: async () => plain(body) });
(async () => {
  for (const sport of ['tennis', 'badminton', 'basketball']) {
    assert.equal(amenities.getCourtAmenities(sport).length, 8);
    assert.ok(amenities.getCourtAmenities(sport).some(x => x.key === 'drinking_water'));
  }
  const futsal = amenities.amenityFormRows([], 'futsal');
  assert.equal(futsal.length, 10);
  assert.ok(futsal.every(x => x.status === 'unknown'));
  assert.throws(() => amenities.parseCourtAmenities(amenities.amenityFormRows([]), 'futsal'));
  assert.throws(() => amenities.parseCourtAmenities(futsal.map((x, i) => i === 1 ? futsal[0] : x), 'futsal'));
  assert.throws(() => environment.parseFutsalEnvironment({ has_outdoor_courts: 'false' }, 'futsal'));
  const draft = { sport_type: 'futsal', basic_court_name: '풋살 저장 검증', use_or_not: false,
    has_indoor_courts: false, has_outdoor_courts: true, has_outdoor_canopy: true, has_outdoor_dome: null,
    court_amenities: futsal.map((x, i) => ({ ...x, status: ['present', 'absent', 'unknown'][i % 3] })) };
  let result = await routes.POST(req(draft));
  assert.equal(result.status, 201);
  const id = result.body.court.id;
  assert.equal(result.body.court.sport_type, 'futsal');
  assert.equal(result.body.court.court_amenities.length, 10);
  const get = () => routes.GET({ nextUrl: { searchParams: new URLSearchParams({ id }) } });
  result = await get();
  assert.equal(result.body.court.has_outdoor_canopy, true);
  assert.equal(result.body.court.has_indoor_courts, false, 'Canopy cannot turn a court indoor');
  // Previously recorded non-futsal keys must survive a futsal save.
  db.court_amenities.push({ court_id: id, amenity_key: 'air_conditioning', status: 'absent', notes: '기존 근거' });
  result = await routes.PUT(req({ id, court_amenities: futsal, has_outdoor_canopy: false, has_outdoor_dome: true }));
  assert.equal(result.status, 200, 'PUT without sport uses persisted futsal sport');
  result = await get();
  assert.equal(result.body.court.has_outdoor_dome, true);
  assert.equal(result.body.court.has_outdoor_canopy, false);
  assert.ok(result.body.court.court_amenities.some(x => x.amenity_key === 'air_conditioning' && x.notes === '기존 근거'));
  const before = JSON.stringify(db);
  result = await routes.PUT(req({ id, has_outdoor_courts: false, has_outdoor_canopy: true }));
  assert.equal(result.status, 400);
  assert.equal(JSON.stringify(db), before, 'Invalid roof/environment must fail before mutation');
  result = await routes.PUT(req({ id, court_amenities: futsal.map(x => ({ ...x, status: 'invalid' })) }));
  assert.equal(result.status, 400);
  assert.equal(JSON.stringify(db), before);
  result = await routes.POST(req({ sport_type: 'badminton', court_amenities: amenities.amenityFormRows([]) }));
  assert.equal(result.status, 201);
  assert.equal(result.body.court.court_amenities.length, 8);
  assert.equal(result.body.court.sport_type, 'badminton');
  // A full admin list must not truncate new/legacy keys at 1,000 rows per request.
  for (let i = 0; i < 101; i++) {
    db.courtinfo.push({ id: `batch-${i}`, sport_type: 'futsal' });
    for (const key of new Set([...amenities.COURT_AMENITIES, ...amenities.FUTSAL_AMENITIES].map(x => x.key)))
      db.court_amenities.push({ court_id: `batch-${i}`, amenity_key: key, status: 'unknown' });
  }
  result = await routes.GET({ nextUrl: { searchParams: new URLSearchParams() } });
  assert.equal(result.body.courts.filter(x => x.id.startsWith('batch-')).length, 101);
  assert.ok(result.body.courts.filter(x => x.id.startsWith('batch-')).every(x => x.court_amenities.length === 13));
  authorized = false;
  assert.equal((await routes.POST(req(draft))).status, 403);
  assert.equal(invalidations, 3);

  // Exercise the actual migration and its constraint with Postgres, not a mock.
  const pg = new PGlite();
  await pg.exec(`create table public.courtinfo(id text primary key, sport_type text, has_indoor_courts boolean, has_outdoor_courts boolean);
    create table public.court_amenities(court_id text, amenity_key text constraint court_amenities_amenity_key_check check(amenity_key in('parking','shade')), status text);
    insert into courtinfo values('legacy','tennis',false,true);
    insert into court_amenities values('legacy','parking','present');`);
  await pg.exec(fs.readFileSync('supabase/migrations/20261214030842_futsal_amenities_and_outdoor_covers.sql','utf8'));
  assert.deepEqual((await pg.query('select * from court_amenities')).rows, [{ court_id: 'legacy', amenity_key: 'parking', status: 'present' }]);
  assert.equal((await pg.query('select has_outdoor_canopy from courtinfo')).rows[0].has_outdoor_canopy, null);
  for (const x of amenities.FUTSAL_AMENITIES) await pg.query('insert into court_amenities values($1,$2,$3)', ['new',x.key,'unknown']);
  await assert.rejects(pg.query("insert into court_amenities values('new','invalid_key','present')"));
  await pg.close();
  console.log('PASS: admin create/update/reload, three states, sport isolation, legacy preservation, pagination, auth, roof validation and actual SQL migration');
})().catch(error => { console.error(error); process.exitCode = 1; });
