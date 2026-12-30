
// ═══ ONE-PAGE REPORT ═══════════════════════════════════════════
// A 1920x1080 slide a social manager can put in front of their boss: how we compare, what changed, what worked, what to try.
// Same rule as insights.js: only this account's and its rivals' own numbers. The words, the slide and the text version all come from reportFacts.
const REP = { W: 1920, H: 1080, M: 90, bg: '#F5F3EA', ink: '#161713', mid: '#45443C', dim: '#6B6A60', line: '#D9D5C7', up: '#4B7000', soft: 'rgba(126,184,1,.18)' };
const wordNum = n => ['zero', 'one', 'two', 'three', 'four', 'five', 'six'][n] || String(n);
const darkLogo = () => new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null);
  i.src = URL.createObjectURL(new Blob([LOGO.replace(/currentColor/g, REP.ink).replace('<svg ', '<svg width="800" height="125" ')], { type: 'image/svg+xml' })); });

// The words on the report. Kept apart from the drawing so the text version and the slide always match.
function reportFacts(b) {
  const riv = rivalsFor(b), L = [b, ...riv], ch = change(b), kind = b.btype === 'creator' ? 'accounts' : b.btype === 'media' ? 'outlets' : 'brands';
  const comp = riv.map(r => [r, change(r).likes]).filter(x => x[1] != null);
  // Lead with the best true thing. Anything that slipped is still on the slide, in the table and as a target, never spun as a win.
  const sub = [], post = b.top && b.top[0], x = post && b.avgLikes ? post.l / b.avgLikes : 0;
  const by = L.slice().sort((p, q) => vsSize(q) - vsSize(p)), pos = by.indexOf(b) + 1, folR = riv.map(r => change(r).followers).filter(v => v != null);
  const A = attentionFor(b), att = A.find(a => a.a === b), apos = A.indexOf(att) + 1, r = rateOf(b), others = riv.map(rateOf).filter(v => v != null);
  const cands = [
    [ch.likes >= 5, `Likes per post are up ${Math.abs(ch.likes || 0).toFixed(0)}% since the ${hasPrev() ? prevDate() : ''} scan.`, 'likes'],
    [riv.length >= 2 && pos === 1, `Number one of ${wordNum(L.length)} for likes at its size.`, 'size'],
    [riv.length >= 2 && apos === 1, `${Math.round(att.all)}% of the attention in this set, the biggest share.`, 'att'],
    [ch.followers >= 2, `Followers are up ${Math.abs(ch.followers || 0).toFixed(1)}% since the ${hasPrev() ? prevDate() : ''} scan.`, 'followers'],
    [x >= 2, `The best post earned ${ratioTxt(x)} the usual likes.`, 'post'],
    [true, `A typical post earns ${fmtN(b.avgLikes)} likes.`, 'typical']];
  const [, head, led] = cands.find(c => c[0]);
  if (led === 'likes' && comp.length >= 2 && ch.likes === Math.max(ch.likes, ...comp.map(c => c[1]))) sub.push(`That’s the biggest rise of the ${wordNum(comp.length + 1)} ${kind} we can compare.`);
  if (led !== 'size' && riv.length >= 2 && pos <= Math.ceil(L.length / 2)) sub.push(`Number ${pos} of ${L.length} for likes at its size.`);
  if (led !== 'att' && riv.length >= 2 && apos <= Math.ceil(A.length / 2)) sub.push(`Number ${apos} for share of attention, with ${Math.round(att.all)}%.`);
  if (r != null && others.length >= 2 && r > Math.max(...others)) sub.push('Reels here get passed on at the best rate of the set.');
  if (ch.likes <= -10) sub.push(`A typical post earns ${fmtN(b.avgLikes)} likes, from ${fmtN(ch.wasLikes)} at the ${prevDate()} scan, so that’s the number to win back.`);
  else if (vsSize(b) < 0.9) sub.push(`Normal for this size is about ${fmtN(b.avgLikes / b.x.likes)} likes a post, so there’s room to grow from ${fmtN(b.avgLikes)}.`);
  if (led !== 'followers' && ch.followers >= 0.5) sub.push(`Followers grew ${ch.followers.toFixed(1)}%.`);
  else if (ch.followers < -0.05 && folR.length >= 2 && folR.every(v => v < 0)) sub.push(`Followers eased ${Math.abs(ch.followers).toFixed(1)}%. Every rival here eased too.`);
  const mine = b.top && b.top[0], th = theme(b), hit = rivalHit(b, riv), f = formatFinding(b);
  const worked = mine ? { p: mine, line: `${fmtK(mine.l)} likes${b.avgLikes ? `, ${ratioTxt(mine.l / b.avgLikes)} the usual` : ''} · ${FMT_NAME[mine.f] || 'Post'}, ${shortDate(mine.d)}` } : null;
  const rival = hit ? { r: hit.r, p: hit.p, line: `${fmtK(hit.p.l)} likes${hit.x >= 1.5 ? `, ${ratioTxt(hit.x)} their usual` : ''} · ${FMT_NAME[hit.p.f] || 'Post'}, ${shortDate(hit.p.d)}` } : null;
  let next = null;
  if (th) next = `${th.n === 3 ? 'All three' : 'Two'} of the top three posts mention “${th.w}”. Plan another like them before the next report and see if it holds up.`;
  else if (f && !f.even) next = `${postsWord(f.hi).replace(/^./, m => m.toUpperCase())} earn ${ratioTxt(f.x)} what ${postsWord(f.hi === 'reel' ? 'carousel' : 'reel')} do here. Shift the mix that way for a month.`;
  else if (worked && mine.l / b.avgLikes >= 5 && capLine(mine, 60)) next = `“${capLine(mine, 60)}” did ${ratioTxt(mine.l / b.avgLikes)} the usual. Follow it up and see if the idea works twice.`;
  return { riv, att: Object.fromEntries(A.map(a => [a.a.hd, a])), L: L.slice().sort((p, q) => q.avgLikes - p.avgLikes), head, sub: sub.join(' '), worked, rival, next };
}

function renderReport(b, F, media) {
  const { W, H, M, bg, ink, mid, dim, line, up, soft } = REP, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d'); x.textBaseline = 'alphabetic'; x.fillStyle = bg; x.fillRect(0, 0, W, H);
  const put = (t, X, Y, font, col, al) => { x.font = font; x.fillStyle = col; x.textAlign = al || 'left'; x.fillText(t, X, Y); x.textAlign = 'left'; };
  // header
  let nx = M; if (media.avatar) nx += brandMark(x, media.avatar, M, 62, 56, 56, true) + 18;
  put(b.name, nx, 102, '600 38px ' + CARD_SERIF, ink);
  if (media.nw) x.drawImage(media.nw, W - M - 200, 66, 200, 200 * 125 / 800);
  put(`Instagram, ${LB.days} days to ${dateLabel}`, W - M, 128, '400 20px ' + CARD_SANS, dim, 'right');
  // headline
  let hs = 72; for (; hs > 46; hs -= 2) { x.font = '600 ' + hs + 'px ' + CARD_SERIF; if (x.measureText(F.head).width <= W - 2 * M) break; }
  put(F.head, M, 236, '600 ' + hs + 'px ' + CARD_SERIF, ink);
  x.font = '400 27px ' + CARD_SANS; const sl = lines(x, F.sub, 1480, 2); sl.forEach((l, i) => put(l, M, 292 + i * 38, '400 27px ' + CARD_SANS, mid));
  // table
  const T = 420, TW = 1040, rh = Math.min(74, 470 / Math.max(F.L.length, 1)), prev = hasPrev();
  const cols = prev ? [[345, 'Likes', 'per post'], [455, 'Since', prevDate()], [565, 'For its', 'size'], [700, 'Share of', 'attention'], [815, 'Shares per', '1K views'], [930, 'Followers', ''], [1040, 'Since', prevDate()]]
    : [[400, 'Likes', 'per post'], [560, 'For its', 'size'], [730, 'Share of', 'attention'], [890, 'Shares per', '1K views'], [1040, 'Followers', '']];
  cols.forEach(([cx, t, t2]) => { put(t, M + cx, t2 ? T - 22 : T, '700 18px ' + CARD_SANS, dim, 'right'); if (t2) put(t2, M + cx, T, '700 18px ' + CARD_SANS, dim, 'right'); });
  F.L.forEach((a, i) => {
    const y = T + 22 + i * rh, me = a === b, k = change(a), by = y + rh / 2 + 9;
    if (me) { x.fillStyle = soft; rr(x, M - 18, y + 3, TW + 26, rh - 6, 10); x.fill(); }
    else { x.fillStyle = line; x.fillRect(M, y, TW - 10, 1); }
    let nm = a.name; x.font = (me ? '700' : '400') + ' 26px ' + CARD_SANS; while (x.measureText(nm).width > 225 && nm.length > 3) nm = nm.slice(0, -2) + '…'; 
    put(nm, M, by, (me ? '700' : '400') + ' 26px ' + CARD_SANS, ink);
    const mv = (v, dp) => k.isNew ? ['New', dim] : [moveTxt(v, dp), v == null || Math.abs(v) < (dp ? 0.05 : 0.5) ? dim : v > 0 ? up : mid];
    const extra = [[F.L.length > 1 ? Math.round(F.att[a.hd].all) + '%' : 'n/a', ink], [rateTxt(rateOf(a)), rateOf(a) == null ? dim : ink]];
    const vals = prev ? [[fmtN(a.avgLikes), ink], mv(k.likes), [ratioTxt(vsSize(a)), ink], ...extra, [fmtK(a.followers), ink], mv(k.followers, 1)] : [[fmtN(a.avgLikes), ink], [ratioTxt(vsSize(a)), ink], ...extra, [fmtK(a.followers), ink]];
    vals.forEach(([t, col], j) => put(t, M + cols[j][0], by, (me || j === 0 ? '700' : '400') + ' 24px ' + CARD_SANS, col, 'right'));
    if (F.L.length > 1) put(F.att[a.hd].posts + ' posts', M + cols[prev ? 3 : 2][0], by + 19, '400 14px ' + CARD_SANS, dim, 'right');
  });
  // right column
  const R = 1240, RW = W - M - R; let y = T;
  const post = (title, o, img) => {
    put(title, R, y, '700 24px ' + CARD_SANS, ink); y += 18;
    const tw = 150, th = 112; x.save(); rr(x, R, y, tw, th, 10); x.clip(); x.fillStyle = line; x.fillRect(R, y, tw, th);
    if (img) { const r = Math.max(tw / img.width, th / img.height); x.drawImage(img, R + (tw - img.width * r) / 2, y + (th - img.height * r) / 2, img.width * r, img.height * r); } x.restore();
    x.font = '400 21px ' + CARD_SANS; const ls = lines(x, capLine(o.p, 110) || (FMT_NAME[o.p.f] || 'Post') + ' from ' + shortDate(o.p.d), RW - tw - 24, 3);
    ls.forEach((l, i) => put(l, R + tw + 24, y + 20 + i * 28, '400 21px ' + CARD_SANS, mid));
    x.font = '700 19px ' + CARD_SANS; put(o.line, R + tw + 24, y + 20 + ls.length * 28 + 2, fitFont(x, o.line, RW - tw - 24, 19), ink);
    y += th + 52;
  };
  if (F.worked) post('Our best post', F.worked, media.thumb);
  if (F.rival) post(`Biggest rival post: ${F.rival.r.name}`, F.rival, media.rthumb);
  if (F.next) { put('One thing to try', R, y, '700 24px ' + CARD_SANS, ink); x.font = '400 23px ' + CARD_SANS; lines(x, F.next, RW, 4).forEach((l, i) => put(l, R, y + 36 + i * 31, '400 23px ' + CARD_SANS, mid)); }
  // footer
  x.fillStyle = line; x.fillRect(M, H - 122, W - 2 * M, 1);
  const overlap = prev ? Math.max(0, Math.round(LB.days - (GEN - new Date(PREV_LB.generatedAt)) / 864e5)) : 0;
  put(`Likes per post is a typical post. For its size: 1.0× is normal. Share of attention: all likes and Reel views in this set. Shares: a typical Reel, latest 30.`, M, H - 86, '400 18px ' + CARD_SANS, dim);
  put(`${prev ? `The two scans share about ${overlap} days, so read changes as a signal. n/a: not a fair match. New: joined since. ` : ''}Public posts only: no paid reach, saves or Stories.`, M, H - 58, '400 18px ' + CARD_SANS, dim);
  put(`Brand Heat ${b.heatScore}, #${b.rank} of ${b.pn} ${groupNoun(b)}`, W - M, H - 86, '700 18px ' + CARD_SANS, ink, 'right');
  put('leaderboard.thisisneverwork.com', W - M, H - 58, '400 18px ' + CARD_SANS, dim, 'right');
  return c;
}
function fitFont(x, t, w, s) { for (; s > 15; s--) { x.font = '700 ' + s + 'px ' + CARD_SANS; if (x.measureText(t).width <= w) break; } return '700 ' + s + 'px ' + CARD_SANS; }

const reportText = (b, F) => [`${b.name} on Instagram, ${LB.days} days to ${dateLabel}`, '', F.head + (F.sub ? ' ' + F.sub : ''), '',
  ...F.L.map(a => { const k = change(a); return `${a.name}: ${fmtN(a.avgLikes)} likes per post${k.likes == null ? '' : ` (${moveTxt(k.likes)})`}, ${ratioTxt(vsSize(a))} for its size${F.L.length > 1 ? `, ${Math.round(F.att[a.hd].all)}% share of attention from ${F.att[a.hd].posts} posts` : ''}${rateOf(a) == null ? '' : `, ${rateTxt(rateOf(a))} shares per 1K views`}, ${fmtK(a.followers)} followers${k.followers == null ? '' : ` (${moveTxt(k.followers, 1)})`}`; }), '',
  F.worked && `Our best post: ${F.worked.line}. ${F.worked.p.url}`, F.rival && `Biggest rival post: ${F.rival.r.name}, ${F.rival.line}. ${F.rival.p.url}`, F.next && `One thing to try: ${F.next}`, '',
  `Source: leaderboard.thisisneverwork.com. Public posts only.`].filter(v => v != null && v !== false).join('\n');

let REPORT = null;
async function openReport(hd) {
  const b = ALLBY[hd]; if (!b || b.isMicro) return;
  if (st.you !== hd) setYou(hd);   // rivals are edited in the panel behind the report
  modalMode = 'report';
  const top = `<div class="mtop"><div><div class="hd">One-page report</div><h2>${esc(b.name)}</h2></div><button class="dx" data-act="closem" aria-label="Close">×</button></div>`;
  $('#mbody').innerHTML = top + '<p class="read">Building your report…</p>'; $('#modal').classList.add('on');
  await cardFonts();
  const F = reportFacts(b), T = h => MEDIA.thumbs[h] ? 'card-thumbs/' + MEDIA.thumbs[h] : null;
  const [nw, avatar, thumb, rthumb] = await Promise.all([darkLogo(), loadImg('instagram_avatars/images/' + avFile(hd) + '.jpg'), loadImg(T(hd)), loadImg(F.rival ? T(F.rival.r.hd) : null)]);
  if (modalMode !== 'report') return;
  const canvas = renderReport(b, F, { nw, avatar, thumb, rthumb }); REPORT = { b, F, canvas };
  $('#mbody').innerHTML = `${top}<img class="repimg" src="${canvas.toDataURL('image/png')}" alt="One-page Instagram report for ${esc(b.name)}: ${esc(F.head)}">
    <div class="dact"><button class="btn" data-rep="png">Download for slides (PNG)</button><button class="btn o" data-rep="text">Copy as text</button><button class="btn o" data-act="closem">Change rivals</button></div>
    <p class="note">Sized for a 16:9 slide. Rivals come from the list on your account panel, so change them there first.</p>`;
}
document.addEventListener('click', async e => {
  const el = e.target.closest('[data-rep]'); if (!el || !REPORT) return;
  const { b, F, canvas } = REPORT, kind = el.dataset.rep;
  try { window.va && window.va('pageview', { route: '/report/[account]/[format]', path: '/report/' + encodeURIComponent(b.hd) + '/' + kind }); } catch (x) {}
  if (kind === 'png') return savePng(canvas, 'neverwork-report-' + b.hd.replace(/[^a-z0-9_.-]/gi, '') + '-' + LB.generatedAt.slice(0, 7) + '.png');
  try { await navigator.clipboard.writeText(reportText(b, F)); el.textContent = 'Copied'; } catch (x) { el.textContent = 'Copy blocked by your browser'; }
});
