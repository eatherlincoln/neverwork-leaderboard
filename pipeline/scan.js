/* ============================================================================
   scan.js — talks to Apify directly (no Vercel middleman, no 60s limit).
   Needs APIFY_TOKEN in the environment (GitHub Actions secret, or your shell).

   scanProfiles(handles, days)       profile scraper: followers + latest ~12 posts per account. It returns NO Reel plays,
                                     so its posts only decide who gets a deep scan.
   deepScan(rows, days)              post scraper: EVERY post inside the window. Runs for every account, because it is
                                     the only source of Reel plays.
   postsCheck(handles, days)         post scraper: why an account has no scorable posts
                                     (likes hidden / inactive / grid is other people's collabs).
   ========================================================================== */
const IGEngine = require('./engine.js');
const APIFY = 'https://api.apify.com/v2';
const TOKEN = (process.env.APIFY_TOKEN || '').replace(/\s+/g, '');   // strip stray spaces / line breaks from a pasted secret
const sleep = ms => new Promise(r => setTimeout(r, ms));

function need() { if (!TOKEN) throw new Error('APIFY_TOKEN is not set'); }

async function api(url, opts, tries = 4) {
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, opts);
      if (r.ok) return r;
      last = new Error(`HTTP ${r.status}`);
      if (r.status < 429 && r.status !== 408) break;          // 4xx other than 408/429: no point retrying
    } catch (e) { last = e; }
    await sleep(3000 * (i + 1));
  }
  throw last;
}
async function startActor(actor, input) {
  const r = await api(`${APIFY}/acts/${actor}/runs?token=${TOKEN}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
  return (await r.json()).data;
}
async function waitRun(id, maxSec = 900) {
  const t0 = Date.now();
  while ((Date.now() - t0) / 1000 < maxSec) {
    await sleep(4000);
    const d = (await (await api(`${APIFY}/actor-runs/${id}?token=${TOKEN}`)).json()).data;
    if (['SUCCEEDED', 'FAILED', 'ABORTED', 'TIMED-OUT'].includes(d.status)) return d;
  }
  return null;
}
async function dataset(id, fields) {
  if (!id) return [];
  const out = [];
  for (let offset = 0; ; offset += 1000) {
    const r = await api(`${APIFY}/datasets/${id}/items?clean=true&limit=1000&offset=${offset}&fields=${fields.join(',')}&token=${TOKEN}`);
    const page = await r.json();
    out.push(...page);
    if (page.length < 1000) break;
  }
  return out;
}

// One scored row from computeMetrics output (shared by the normal and deep scans).
function rowFrom(h, m, profile) {
  const cls = m.classification || {};
  return { handle: h, ok: true, followers: m.followers, er: +m.er.toFixed(3),
    engIndex: +m.engIndex.toFixed(3), typ: m.accountType, disc: cls.discipline || '', cat: cls.category || '',
    own: m.erCount, conf: m.confidence, score: IGEngine.absoluteScore(m).score, grade: IGEngine.absoluteScore(m).grade,
    pic: (profile && profile.profilePicUrl) || '',
    avgLikes: +m.avgLikes.toFixed(1), avgComments: +m.avgComments.toFixed(1),
    avgReelViews: +(m.avgReelViews || 0).toFixed(0), posts: m.postCount,
    reels: (m.byFmt && m.byFmt.reel && m.byFmt.reel.count) || 0, reelsPlays: m.reelsPlays || 0,   // coverage: Reels seen, and how many came with a play count
    perMonth: +m.perMonth.toFixed(1), convoIndex: +m.convoIndex.toFixed(3),
    reachIndex: m.reachIndex == null ? null : +m.reachIndex.toFixed(3),
    cadenceIndex: +m.cadenceIndex.toFixed(3), tier: m.tier, expER: +(m.expER || 0).toFixed(3),
    typLikes: +(m.typLikes || 0).toFixed(1), typComments: +(m.typComments || 0).toFixed(1), hidden: m.hiddenCount || 0,
    fmt: Object.fromEntries(Object.entries(m.byFmt || {}).map(([k, v]) => [k, { n: v.count, er: +(v.er || 0).toFixed(3) }])),
    top: (m.top5 || []).slice(0, 3).map(p => ({ url: p.url, f: p.format, l: p.likes, c: p.comments, v: p.views || 0,
      d: p.ts ? p.ts.toISOString().slice(0, 10) : '', cap: String(p.caption || '').replace(/\s+/g, ' ').slice(0, 140), th: p.thumb || '' })) };
}

async function scanProfiles(handles, days) {
  need();
  const run = await startActor('apify~instagram-profile-scraper', { usernames: handles });
  const done = await waitRun(run.id);
  if (!done) throw new Error('profile scrape timed out');
  const profs = done.defaultDatasetId ? await dataset(done.defaultDatasetId,
    ['username', 'followersCount', 'verified', 'biography', 'fullName', 'latestPosts', 'profilePicUrl']) : [];
  const byHandle = {};
  profs.forEach(p => { if (p.username) byHandle[p.username.toLowerCase()] = p; });
  const cutoffMs = Date.now() - days * 864e5;
  return handles.map(h => {
    const profile = byHandle[h];
    if (!profile || profile.followersCount == null || profile.followersCount < 50)
      return { handle: h, ok: false, reason: 'no profile / rate-limited' };
    const posts = Array.isArray(profile.latestPosts) ? profile.latestPosts : [];
    const m = IGEngine.computeMetrics(profile, posts, days, 'auto');
    if (!m.erCount) return { handle: h, ok: false, reason: 'no recent own posts', followers: profile.followersCount, pic: profile.profilePicUrl || '' };
    const stamps = posts.filter(p => !p.isPinned && p.timestamp).map(p => new Date(p.timestamp).getTime());
    // Profile scraper hands back at most ~12 posts. If the oldest one it showed is still inside the window,
    // there may be more we never saw. Threshold is deliberately low (8) so a short return still triggers a deep scan.
    const truncated = stamps.length >= 8 && Math.min(...stamps) >= cutoffMs;
    return { ...rowFrom(h, m, profile), truncated };
  });
}

// Returns [{handle, ok, ...row, deep:true, seen, capped, cover, keep}]
// `limit` = most posts to pull per account. Accounts that post more than that inside the window are topped up from `prior`,
// the posts we saved at the last scan, so regular monthly scans add up to the full 90 days without paying for them again.
const slimPost = p => ({ ownerUsername: p.ownerUsername, timestamp: p.timestamp, likesCount: p.likesCount, commentsCount: p.commentsCount,
  videoPlayCount: p.videoPlayCount, type: p.type, productType: p.productType, shortCode: p.shortCode, url: p.url, isPinned: p.isPinned,
  caption: String(p.caption || '').slice(0, 160) });
const tms = p => new Date(p.timestamp).getTime();
function stitch(posts, prior, days) {
  const dated = posts.filter(p => p.timestamp && !p.isPinned); if (!dated.length || !(prior || []).length) return posts;
  const oldest = Math.min(...dated.map(tms)), cutoff = Date.now() - days * 864e5, have = new Set(posts.map(p => p.shortCode));
  const old = prior.filter(p => p.timestamp && tms(p) < oldest && tms(p) >= cutoff && !have.has(p.shortCode));
  // Only join them if the saved posts reach the new ones. A hole in the middle would make the account look quieter than it is.
  if (!old.length || oldest - Math.max(...prior.filter(p => p.timestamp).map(tms)) > 3 * 864e5) return posts;
  return posts.concat(old);
}
async function deepScan(rows, days, limit = 200, prior = {}) {
  need();
  const handles = rows.map(r => r.handle);
  const fol = {}; rows.forEach(r => { fol[r.handle] = r.followers; });
  const run = await startActor('apify~instagram-post-scraper', { username: handles, resultsLimit: limit,
    onlyPostsNewerThan: days + ' days', dataDetailLevel: 'detailedData' });
  const done = await waitRun(run.id, 1500);
  if (!done || done.status !== 'SUCCEEDED') throw new Error('deep scrape ' + (done ? done.status : 'timed out'));
  const items = await dataset(done.defaultDatasetId, ['ownerUsername', 'timestamp', 'likesCount', 'commentsCount',
    'videoPlayCount', 'type', 'productType', 'displayUrl', 'url', 'shortCode', 'caption', 'isPinned', 'paidPartnership',
    'coauthorProducers', 'taggedUsers', 'mentions', 'inputUrl']);
  return handles.map(h => {
    const pulled = items.filter(p => (p.inputUrl || '').toLowerCase().replace(/\/+$/, '').endsWith('/' + h));
    const capped = pulled.length >= limit - 5, posts = capped ? stitch(pulled, prior[h], days) : pulled;
    if (!posts.length) return { handle: h, ok: false, reason: 'deep scan found no posts' };
    const oldest = Math.min(...posts.filter(p => p.timestamp && !p.isPinned).map(tms));
    const cover = capped && isFinite(oldest) ? Math.min(days, Math.max(1, (Date.now() - oldest) / 864e5)) : days;
    const m = IGEngine.computeMetrics({ username: h, followersCount: fol[h], biography: '', fullName: '', coverDays: cover }, posts, days, 'auto');
    if (!m.erCount) return { handle: h, ok: false, reason: 'no recent own posts' };
    return { ...rowFrom(h, m, null), truncated: false, deep: true, seen: pulled.length, capped, cover: Math.round(cover), rate: +(posts.filter(p => !p.isPinned).length / cover).toFixed(2),
      keep: capped || pulled.length >= 195 ? posts.map(slimPost) : null };
  });
}

async function postsCheck(handles, days) {
  need();
  const run = await startActor('apify~instagram-post-scraper', { username: handles, resultsLimit: 12 });
  const done = await waitRun(run.id, 600);
  const items = done && done.defaultDatasetId ? await dataset(done.defaultDatasetId,
    ['ownerUsername', 'timestamp', 'likesCount', 'commentsCount', 'videoPlayCount', 'type', 'inputUrl']) : [];
  const cutoff = Date.now() - days * 864e5;
  return handles.map(h => {
    const own = items.filter(p => (p.ownerUsername || '').toLowerCase() === h && p.timestamp);
    if (!own.length) {
      const grid = items.filter(p => (p.inputUrl || '').toLowerCase().replace(/\/+$/, '').endsWith('/' + h) && p.timestamp
        && (p.ownerUsername || '').toLowerCase() !== h && new Date(p.timestamp).getTime() >= cutoff);
      if (grid.length) {
        const cnt = {}; grid.forEach(p => { cnt[p.ownerUsername] = (cnt[p.ownerUsername] || 0) + 1; });
        const top = Object.entries(cnt).sort((x, y) => y[1] - x[1])[0][0];
        return { handle: h, ok: false, tracked: `Recent posts are collabs owned by @${top}, so none count as its own` };
      }
      return { handle: h, ok: false, reason: 'no recent own posts' };
    }
    const recent = own.filter(p => new Date(p.timestamp).getTime() >= cutoff);
    if (!recent.length) {
      const last = own.map(p => p.timestamp).sort().pop().slice(0, 10);
      return { handle: h, ok: false, tracked: `Inactive. Last post ${last}` };
    }
    const hid = recent.filter(p => (p.likesCount || 0) < 0).length;
    const vids = recent.filter(p => p.videoPlayCount > 0);
    const span = recent.length < 12 ? days : Math.max(14, (Date.now() - Math.min(...recent.map(p => new Date(p.timestamp).getTime()))) / 864e5);
    const base = { handle: h, ok: false, own: recent.length,
      avgComments: +(recent.reduce((t, p) => t + (p.commentsCount || 0), 0) / recent.length).toFixed(1),
      avgReelViews: vids.length ? Math.round(vids.reduce((t, p) => t + p.videoPlayCount, 0) / vids.length) : 0,
      perMonth: +(recent.length / span * 30).toFixed(1) };
    if (hid / recent.length >= 0.5) return { ...base, hidden: hid, own: recent.length - hid, tracked: 'Likes are hidden, so there is no public number to score' };
    return { ...base, reason: 'post scraper found posts but profile scraper did not' };
  });
}

// Quick sanity check before spending anything. Prints facts about the token, never the token itself.
async function checkToken() {
  need();
  const shape = `token length ${TOKEN.length}, starts "${TOKEN.slice(0, 9)}"`;
  const r = await fetch(`${APIFY}/users/me?token=${TOKEN}`);
  if (!r.ok) throw new Error(`HTTP ${r.status} from Apify (${shape}). Expected a ~46 character token starting "apify_api_".`);
  const u = (await r.json()).data || {};
  return `Apify token OK for "${u.username}" (${shape})`;
}

module.exports = { scanProfiles, deepScan, postsCheck, checkToken };
