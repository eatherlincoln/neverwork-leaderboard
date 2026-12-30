/* ============================================================================
   shares.js — share counts for Reels. Shown on the site, never part of Heat.   node pipeline/shares.js
   1. Finds the Reels the post scraper pulled in the last SHARES_HOURS (default 36), so run it after a scan.
   2. Fetches shares for each account's latest 30 own Reels that are at least 3 days old (about $0.0018 a Reel).
   3. Writes pipeline/shares.json: { handle: { r: shares per 1,000 views on a typical Reel, n, at, best: most shared Reel } }
   Stops without writing if more than 10% of Reels come back with no share count. The site then keeps last month's figures.
   Views are Instagram plays only (ig_play_count): the headline play count can include Facebook.
   Saves come back from this scraper too. They aren't public on Instagram, so they are never stored: this repo is public.
   ========================================================================== */
const fs = require('fs'), path = require('path');
const API = 'https://api.apify.com/v2', TOKEN = (process.env.APIFY_TOKEN || '').replace(/\s+/g, '');
const PER = 30, MIN_AGE = 3, MAX_USD = 12, CHUNK = 800, HOURS = +(process.env.SHARES_HOURS || 36), DRY = process.env.SHARES_DRY === '1';
const file = f => path.join(__dirname, f), sleep = ms => new Promise(r => setTimeout(r, ms));
async function get(url, opts) {
  for (let i = 0; ; i++) {
    let r = null; try { r = await fetch(url + (url.includes('?') ? '&' : '?') + 'token=' + TOKEN, opts); } catch (e) {}
    if (r && r.ok) return r.json();
    // Starting a run is paid, so a failed start is never sent twice.
    if (i >= 3 || opts || (r && r.status < 429 && r.status !== 408)) throw new Error('Apify answered ' + (r ? r.status : 'nothing'));
    await sleep(4000 * (i + 1));
  }
}
async function items(id, fields) {
  const out = [];
  for (let o = 0; ; o += 1000) { const p = await get(`${API}/datasets/${id}/items?clean=true&limit=1000&offset=${o}&fields=${fields}`); out.push(...p); if (p.length < 1000) return out; }
}
const median = a => { a = [...a].sort((x, y) => x - y); const m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };

async function main() {
  if (!TOKEN) throw new Error('APIFY_TOKEN is not set');
  const lb = JSON.parse(fs.readFileSync(file('leaderboard.json'))), want = new Set(), cut = Date.now() - lb.days * 864e5;
  lb.buckets.forEach(b => b.rows.forEach(r => { if (!r.tracked && r.followers >= 5000 && r.own >= 5) want.add(r.handle); }));
  const runs = (await get(`${API}/acts/apify~instagram-post-scraper/runs?desc=1&limit=100`)).data.items
    .filter(r => r.status === 'SUCCEEDED' && Date.now() - new Date(r.startedAt) < HOURS * 36e5);
  const reels = {};
  for (const r of runs) for (const p of await items(r.defaultDatasetId, 'ownerUsername,timestamp,productType,shortCode,isPinned,videoPlayCount,caption')) {
    const h = (p.ownerUsername || '').toLowerCase(), t = +new Date(p.timestamp);
    if (!want.has(h) || p.productType !== 'clips' || !p.shortCode || p.isPinned || !(t >= cut) || Date.now() - t < MIN_AGE * 864e5) continue;
    (reels[h] = reels[h] || {})[p.shortCode] = { code: p.shortCode, t, cap: String(p.caption || '').replace(/\s+/g, ' ').slice(0, 140) };
  }
  const pick = Object.entries(reels).flatMap(([h, m]) => Object.values(m).sort((a, b) => b.t - a.t).slice(0, PER).map(p => ({ ...p, h })));
  console.log(`${runs.length} scans, ${Object.keys(reels).length} of ${want.size} accounts with Reels, ${pick.length} Reels, about $${(pick.length * 0.00183).toFixed(2)}`);
  if (DRY || !pick.length) return;
  if (pick.length * 0.0025 > MAX_USD * 1.3) throw new Error('More Reels than the budget allows');
  const by = Object.fromEntries(pick.map(p => [p.code, p])), codes = Object.keys(by), jobs = [];
  for (let i = 0; i < codes.length; i += CHUNK) jobs.push(codes.slice(i, i + CHUNK));
  const got = (await Promise.all(jobs.map(async postUrls => {
    let run = (await get(`${API}/acts/data-slayer~instagram-post-details/runs?maxTotalChargeUsd=${(MAX_USD / jobs.length).toFixed(2)}`,
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ postUrls, compactOutput: true }) })).data;
    for (let i = 0; i < 360 && !['SUCCEEDED', 'FAILED', 'ABORTED', 'TIMED-OUT'].includes(run.status); i++) { await sleep(10000); run = (await get(`${API}/actor-runs/${run.id}`)).data; }
    console.log(run.id, run.status, '$' + (run.usageTotalUsd || 0).toFixed(2));
    return items(run.defaultDatasetId, 'code,share_count,ig_play_count');
  }))).flat().filter(d => by[d.code]);
  const blank = got.filter(d => d.share_count == null).length;
  console.log(`${got.length} of ${codes.length} came back, ${blank} with no share count`);
  if (got.length < codes.length * 0.9 || blank > got.length * 0.1) throw new Error('Too many Reels came back without shares. Nothing written, last figures stay.');
  let old = {}; try { old = JSON.parse(fs.readFileSync(file('shares.json'))).accounts; } catch (e) {}
  const at = new Date().toISOString().slice(0, 10), acc = {};
  got.forEach(d => { const p = by[d.code]; if (d.ig_play_count > 0) (acc[p.h] = acc[p.h] || []).push({ ...p, s: d.share_count || 0, v: d.ig_play_count }); });   // a blank is a Reel nobody shared
  const out = {};
  want.forEach(h => {
    const L = acc[h]; if (!L) { if (old[h] && !reels[h]) out[h] = old[h]; return; }
    const top = L.reduce((a, b) => b.s > a.s ? b : a);
    out[h] = { n: L.length, at, ...(L.length >= 5 ? { r: +median(L.map(p => p.s / p.v * 1000)).toFixed(2) } : {}),
      ...(top.s > 0 ? { best: { url: `https://www.instagram.com/reel/${top.code}/`, s: top.s, v: top.v, d: new Date(top.t).toISOString().slice(0, 10), cap: top.cap } } : {}) };
  });
  fs.writeFileSync(file('shares.json'), JSON.stringify({ generatedAt: new Date().toISOString(), per: PER, accounts: out }));
  console.log(`shares.json: ${Object.keys(out).length} accounts, ${Object.values(out).filter(a => a.r != null).length} with a rate`);
}
main().catch(e => { console.error('::error::' + e.message); process.exit(1); });
