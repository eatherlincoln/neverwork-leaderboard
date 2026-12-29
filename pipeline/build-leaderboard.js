/* ============================================================================
   build-leaderboard.js — full-directory scan → leaderboard.json

   Usage (from the repo root):
     APIFY_TOKEN=xxxx node pipeline/build-leaderboard.js --out pipeline/leaderboard.json
     ... --retry                        re-scan only accounts that failed last time
     ... --retry --only arcteryx,on     re-scan just these

   Talks to Apify directly through ./scan.js. In GitHub Actions the token comes from
   the APIFY_TOKEN secret. Three passes:
     1. profile scraper: followers + latest ~12 posts for every account
     2. deep scan: pull EVERY post inside the window for every account (the only source of Reel plays)
     3. post scraper: explains accounts with nothing scorable (hidden likes, inactive, collabs)
   Reads directory.js (curated Master), groups into type x discipline ladders, ranks by score.
   ========================================================================== */
const fs = require('fs');
const zlib = require('zlib');
const path = require('path');
const DIR = require('./directory.js');

function arg(name, dflt) {
  const i = process.argv.indexOf('--' + name);
  return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : dflt;
}
const DAYS = Math.min(365, Math.max(30, +arg('days', 90)));
const OUT  = arg('out', path.join(__dirname, 'leaderboard.json'));
const CHUNK = 40;   // handles per profile-scraper run
const FIRST_LIMIT = 700;
const SAVED = path.join(path.dirname(path.resolve(OUT)), 'busy-posts.json.gz');   // last scan's posts for accounts over the 200 cap
let saved = {};
try { saved = JSON.parse(zlib.gunzipSync(fs.readFileSync(SAVED))); } catch (e) {}
const MAX_NO_PLAYS = 0.03;   // stop the build if more than 3% of accounts with Reels have no play counts
const RETRY = process.argv.includes('--retry');
const ONLY = arg('only', '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);

if (!process.env.APIFY_TOKEN) {
  console.error('APIFY_TOKEN is not set. Add it as a GitHub Actions secret, or run: APIFY_TOKEN=xxxx node pipeline/build-leaderboard.js');
  process.exit(1);
}
const SCAN = require('./scan.js');

async function preflight() {
  try { console.log(await SCAN.checkToken()); }
  catch (e) { console.error(`\nApify token check failed: ${e.message}\nNothing was written.`); process.exit(1); }
}

async function scan(handles, attempt = 1) {
  try { return await SCAN.scanProfiles(handles, DAYS); }
  catch (e) {
    if (/HTTP 40[13]/.test(e.message)) {   // bad / expired token: stop everything, never write a half-empty file
      console.error(`\nApify refused the token (${e.message}). Fix the APIFY_TOKEN secret and run again. Nothing was written.`);
      process.exit(1);
    }
    if (attempt < 3) {
      console.warn(`  chunk failed (${e.message}), retrying (${attempt}/2)…`);
      await new Promise(res => setTimeout(res, 8000 * attempt));
      return scan(handles, attempt + 1);
    }
    console.warn(`  chunk failed 3 times (${e.message}), marking ${handles.length} handles failed.`);
    return handles.map(h => ({ handle: h, ok: false, reason: 'scan request failed' }));
  }
}

(async () => {
  await preflight();
  const entries = DIR.list.map(([handle, name, type, discipline, category]) =>
    ({ handle: handle.toLowerCase(), name, type, discipline, category }));
  const byHandle = {};
  entries.forEach(e => { byHandle[e.handle] = e; });
  let handles = entries.map(e => e.handle);

  // Retry mode: keep existing good rows, rescan only the failed (or --only) handles.
  let keptRows = [];            // [{key, row}]
  const prevRetryRows = {};     // last result for each re-scanned account, restored if the new scan fails
  let prev = null;
  if (RETRY) {
    if (!fs.existsSync(OUT)) { console.error(`--retry needs an existing ${OUT}. Run a full scan first.`); process.exit(1); }
    prev = JSON.parse(fs.readFileSync(OUT, 'utf8'));
    if (prev.days !== DAYS) { console.error(`Existing file used a ${prev.days}-day window, this run is ${DAYS}. Pass --days ${prev.days} or run a full scan.`); process.exit(1); }
    const failedPrev = (prev.failed || []).map(f => f.handle.toLowerCase());
    const target = ONLY.length ? ONLY : failedPrev;
    handles = [...new Set(target)].filter(h => byHandle[h]);
    if (ONLY.length) { const bad = ONLY.filter(h => !byHandle[h]); if (bad.length) console.warn(`  not in the directory, ignored: ${bad.join(', ')}`); }
    const retrySet = new Set(handles);
    // Rows we keep still follow the Sheet: an account removed from Master is dropped, and a changed name,
    // type, discipline or category moves with it. Without this, only a full (paid) scan picked up Sheet edits.
    const dropped = [], moved = [];
    const fresh = (key, row) => {
      const d = byHandle[row.handle];
      if (!d) { dropped.push(row.handle); return null; }
      const bt = (d.type === 'Athlete' || d.type === 'Creator') ? 'creator' : 'brand', k = `${bt}|${d.discipline}`;
      if (k !== key) moved.push(`${row.handle} (${key} -> ${k})`);
      return { key: k, row: { ...row, name: d.name, type: d.type, category: d.category } };
    };
    prev.buckets.forEach(b => b.rows.forEach(r => {
      const f = fresh(b.key, r); if (!f) return;
      if (!retrySet.has(r.handle)) keptRows.push(f); else prevRetryRows[r.handle] = f;
    }));
    if (dropped.length) console.log(`  no longer in the directory, dropped: ${dropped.join(', ')}`);
    if (moved.length) console.log(`  moved group to match the directory: ${moved.join(', ')}`);
    if (!handles.length) { console.log('Nothing to retry.'); process.exit(0); }
  }

  console.log(`${RETRY ? 'Retrying' : 'Scanning'} ${handles.length} directory accounts (${DAYS}d window) via Apify…`);
  const results = [];
  const pchunks = [];
  for (let i = 0; i < handles.length; i += CHUNK) pchunks.push(handles.slice(i, i + CHUNK));
  {
    let next = 0;
    await Promise.all(Array.from({ length: Math.min(3, pchunks.length) }, async () => {
      while (next < pchunks.length) {
        const n = next++;
        console.log(`  profile chunk ${n + 1}/${pchunks.length} (${pchunks[n].length} handles)…`);
        results.push(...await scan(pchunks[n]));
      }
    }));
  }

  // Deep scan: every account, not just busy ones. The profile scraper returns the latest ~12 posts and no Reel plays,
  // so an account left on it shows 0 views and skips its Reach score (68 accounts in the Dec 2026 scan).
  const trunc = results.filter(r => r.ok);
  if (trunc.length) {
    console.log(`  deep scan: ${trunc.length} accounts, pulling the full ${DAYS} days…`);
    const DCH = 8, DPAR = 3, chunks = [];
    // Busy accounts. 200 posts covers a month for nearly everyone, and last scan's saved posts fill in the rest of the 90 days.
    // The first time we see a busy account there is nothing saved, so pull up to 700 once. Giants (Complex, Hypebeast) stay at 200.
    const seenBefore = {};
    if (fs.existsSync(OUT)) try { JSON.parse(fs.readFileSync(OUT, 'utf8')).buckets.forEach(b => b.rows.forEach(r => { seenBefore[r.handle] = r; })); } catch (e) {}
    const estimate = p => p.cover ? p.seen / p.cover * DAYS : p.own && p.perMonth ? p.seen / (p.own / p.perMonth * 30) * DAYS : 0;
    const first = r => { const p = seenBefore[r.handle]; return p && p.seen >= 195 && !saved[r.handle] && estimate(p) <= FIRST_LIMIT; };
    // After that, pull just enough to reach back past the last scan (36 days' worth), so the saved posts join up without a hole.
    const need = r => { const p = seenBefore[r.handle]; const n = p && saved[r.handle] && p.rate ? Math.ceil(p.rate * 36) : 0; return n > 200 && n <= 450 ? n : 0; };
    const topUp = trunc.filter(r => !first(r) && need(r));
    const busy = trunc.filter(first), rest = trunc.filter(r => !first(r) && !need(r));
    topUp.forEach(r => chunks.push(Object.assign([r], { limit: need(r) })));
    if (busy.length) console.log(`  first full pull for ${busy.length} busy accounts: ${busy.map(r => r.handle).join(', ')}`);
    busy.forEach(r => chunks.push(Object.assign([r], { limit: FIRST_LIMIT })));
    for (let i = 0; i < rest.length; i += DCH) chunks.push(rest.slice(i, i + DCH));
    let next = 0, swapped = 0;
    await Promise.all(Array.from({ length: Math.min(DPAR, chunks.length) }, async () => {
      while (next < chunks.length) {
        const ch = chunks[next++];
        let out = null;
        for (let t = 1; t <= 3 && !out; t++) {
          try { out = await SCAN.deepScan(ch, DAYS, ch.limit || 200, saved); }
          catch (e) { console.warn(`  deep scan attempt ${t} failed for ${ch.map(r => r.handle).join(', ')} (${e.message})`); }
        }
        if (!out) { console.warn(`  KEEPING the shorter sample for: ${ch.map(r => r.handle).join(', ')}`); continue; }
        out.forEach(x => {
          const first = results.find(r => r.handle === x.handle);
          if (!first || !x.ok) return;
          console.log(`    ${x.handle}: ${first.own} -> ${x.own} own posts`);
          if (x.keep) saved[x.handle] = x.keep; else delete saved[x.handle];
          delete x.keep;
          Object.assign(first, x, { pic: first.pic });
          swapped++;
        });
      }
    }));
    console.log(`  deep scan replaced ${swapped} of ${trunc.length}.`);
  }

  // Coverage: an account with Reels must have play counts. One blank Reel is normal, a blank account is a hole in the data.
  const withReels = results.filter(r => r.ok && r.reels > 0), noPlays = withReels.filter(r => !r.reelsPlays);
  console.log(`  Reel plays: ${withReels.length - noPlays.length} of ${withReels.length} accounts with Reels have play counts.`);
  if (noPlays.length) console.warn(`  no play counts: ${noPlays.map(r => r.handle).join(', ')}`);
  const badShare = withReels.length ? noPlays.length / withReels.length : 0;
  if (!RETRY && badShare > MAX_NO_PLAYS) {
    fs.writeFileSync(OUT + '.rejected.json', JSON.stringify(results));      // keep the paid results for a look, never publish them
    console.error(`\n${Math.round(badShare * 100)}% of accounts with Reels came back without play counts (limit ${MAX_NO_PLAYS * 100}%). Nothing published. Results saved to ${OUT}.rejected.json`);
    process.exit(1);
  }

  // Second chance: profile scraper gave followers but no posts. Ask the post scraper why
  // (likes hidden / inactive / collabs) so these accounts show as "tracked, not ranked" instead of vanishing.
  const tracked = [];
  const PCH = 10;
  const noPosts = results.filter(r => !r.ok && r.reason === 'no recent own posts' && r.followers >= 50);
  if (noPosts.length) console.log(`  checking ${noPosts.length} accounts with no profile-scraper posts (post scraper)…`);
  for (let i = 0; i < noPosts.length; i += PCH) {
    const ch = noPosts.slice(i, i + PCH).map(r => r.handle);
    try {
      (await SCAN.postsCheck(ch, DAYS)).forEach(x => {
        const first = results.find(r => r.handle === x.handle);
        if (x.tracked) { tracked.push({ ...x, followers: first.followers, pic: first.pic }); first.handled = true; }
      });
    } catch (e) { console.warn(`  post-scraper check failed (${e.message}) for ${ch.join(', ')}`); }
  }
  const ok = results.filter(r => r.ok);
  const newlyOk = RETRY ? ok.length : 0;
  // A full scan with nothing scored is a broken run: stop. A partial run (--retry / --only) where the new handles all
  // fail still writes, so Sheet edits to kept accounts go live and the failures are listed instead of the run dying.
  if (!results.some(r => r.ok) && !tracked.length) {
    if (!keptRows.length) { console.error('\nNo account scored at all. Not writing anything.'); process.exit(1); }
    console.warn(`\n  None of the ${handles.length} rescanned accounts scored (wrong handle, private or rate-limited). Keeping everything else.`);
  }
  // A re-scan that fails must not wipe an account that scored last time: keep its previous row.
  const trackedSet = new Set(tracked.map(t => t.handle));
  const okSet = new Set(ok.map(r => r.handle));
  const restored = [];
  if (RETRY) results.forEach(r => {
    if (okSet.has(r.handle) || trackedSet.has(r.handle) || !prevRetryRows[r.handle]) return;
    keptRows.push(prevRetryRows[r.handle]); r.restored = true; restored.push(`${r.handle} (${r.reason || 'scan failed'})`);
  });
  if (restored.length) console.warn(`  scan failed, kept previous result for: ${restored.join(', ')}`);
  const failed = results.filter(r => !r.ok && !r.handled && !r.restored).map(r => ({ handle: r.handle, reason: r.reason || '?' }));

  // Buckets keyed benchmarkType|discipline — same slicing as the baselines,
  // but discipline comes from the CURATED directory row, not the scan.
  const buckets = {};
  keptRows.forEach(({ key, row }) => { (buckets[key] = buckets[key] || []).push(row); });
  ok.forEach(r => {
    const d = byHandle[r.handle];
    if (!d) return;
    const bt = (d.type === 'Athlete' || d.type === 'Creator') ? 'creator' : 'brand';
    const key = `${bt}|${d.discipline}`;
    (buckets[key] = buckets[key] || []).push({
      handle: r.handle, name: d.name, type: d.type, category: d.category,
      followers: r.followers, er: r.er, score: r.score, grade: r.grade, conf: r.conf, own: r.own,
      pic: r.pic || '',
      deep: r.deep, seen: r.seen, capped: r.capped, cover: r.cover, rate: r.rate,   // deep = every post in the window was pulled; seen = posts the scraper returned. For coverage checks.
      avgLikes: r.avgLikes, avgComments: r.avgComments, avgReelViews: r.avgReelViews, posts: r.posts, reels: r.reels, reelsPlays: r.reelsPlays, scannedAt: new Date().toISOString().slice(0, 10),
      typLikes: r.typLikes, typComments: r.typComments, hidden: r.hidden, fmt: r.fmt, top: r.top,
      perMonth: r.perMonth, convoIndex: r.convoIndex, reachIndex: r.reachIndex, cadenceIndex: r.cadenceIndex,
      tier: r.tier, expER: r.expER
    });
  });

  tracked.forEach(r => {
    const d = byHandle[r.handle]; if (!d) return;
    const bt = (d.type === 'Athlete' || d.type === 'Creator') ? 'creator' : 'brand';
    (buckets[`${bt}|${d.discipline}`] = buckets[`${bt}|${d.discipline}`] || []).push({
      handle: r.handle, name: d.name, type: d.type, category: d.category, followers: r.followers, pic: r.pic || '',
      own: r.own || 0, hidden: r.hidden, avgComments: r.avgComments, avgReelViews: r.avgReelViews, perMonth: r.perMonth, tracked: r.tracked });
  });

  const out = {
    // A partial run (new accounts, retries) must not restamp the whole board: everyone else's data is still from the full scan.
    generatedAt: RETRY ? prev.generatedAt : new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    days: DAYS,
    views: RETRY ? prev.views : 'plays',   // which Reel figure the whole board uses. Climber cards need the same one both months.
    scanned: RETRY ? entries.length : handles.length,
    ok: RETRY ? keptRows.filter(k => !k.row.tracked).length + ok.length : ok.length,
    buckets: Object.entries(buckets).map(([key, rows]) => {
      rows.sort((a, b) => (a.tracked ? 1 : 0) - (b.tracked ? 1 : 0) || b.score - a.score || b.er - a.er);
      rows.forEach((r, i) => { if (!r.tracked) r.rank = i + 1; });
      const [bt, disc] = key.split('|');
      return { key, benchmarkType: bt, discipline: disc, n: rows.filter(r => !r.tracked).length, rows };
    }).sort((a, b) => b.n - a.n),
    failed: RETRY
      ? [...(prev.failed || []).filter(f => byHandle[f.handle.toLowerCase()] && !handles.includes(f.handle.toLowerCase())), ...failed]
      : failed
  };

  fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
  Object.keys(saved).forEach(h => { if (!byHandle[h]) delete saved[h]; });
  fs.writeFileSync(SAVED, zlib.gzipSync(JSON.stringify(saved)));
  console.log(`\nWrote ${OUT}`);
  if (RETRY) console.log(`  Retried ${handles.length}: ${newlyOk} now scored, ${failed.length} still failing.`);
  console.log(`  ${out.ok}/${out.scanned} scored, ${out.failed.length} failed, ${out.buckets.length} ladders:`);
  out.buckets.forEach(b => console.log(`    ${b.key.padEnd(22)} n=${b.n}  #1 ${b.rows[0].handle} (${b.rows[0].score})`));
  const trk = out.buckets.flatMap(b => b.rows.filter(r => r.tracked));
  if (trk.length) console.log(`  tracked, not ranked: ${trk.map(r => `${r.handle} (${r.tracked})`).join('; ')}`);
  if (out.failed.length) console.log(`  failed: ${out.failed.map(f => `${f.handle} (${f.reason})`).join(', ')}`);
})();
