/* SIM v2.3 (B-06 v4.48 · 2026-12-28): 🔗 の 小窓は 強調中の 同じ ブッキングの 項目も 隠さない 所に 出す (tipSpot)
   v2.2 (B-06 v4.46 · 2026-12-28): 🔗・「未」 の 説明 = 自前の 小窓 (#sim-tip)。その 日の 枠の 外の 横に 出して 予定の 行を 隠さない
   v2.1 (v4.45): 🔗 番号を クリック → B-06 の 窓で その ブッキングを 選択 (下の goB06 — 番号を 知らせる だけ)
   v2.0 (v4.44): 🔗 番号に マウスを のせると この月の 同じ ブッキングを 強調 (下の hover)
   v1.9 (v4.43): Booking 番号 検索 (見た目 だけ・書き込み なし)。
   カレンダーの 行 (sim-layer.js が 付けた data-b = その 行の Booking no.) の うち 合う もの = 赤い 太字・ほかは 薄く。
   比べ方は B-06 の 検索と 同じ cpNorm (全角・大小文字・記号・空白を 無視)・部分一致。ほかの 月は B-06 の QTY の 日付で 前後 3 か月を 調べる (読む だけ) */
(function(){
  'use strict';
  const SIM = window.SIM;
  if(!SIM || typeof renderCalendar !== 'function') return;
  const str = v => v == null ? '' : String(v);
  const cpNorm = s => str(s).normalize('NFKC').toUpperCase().replace(/[^A-Z0-9\u3040-\u30ff\u4e00-\u9fff]/g, '');
  const p2 = n => String(n).padStart(2, '0');
  const curYm = () => S.currentYear + '-' + p2(S.currentMonth);
  const shift = (ym, n) => { const d = new Date(+ym.slice(0, 4), +ym.slice(5, 7) - 1 + n, 1); return d.getFullYear() + '-' + p2(d.getMonth() + 1); };
  const box = () => document.getElementById('sim-q');
  const q = () => cpNorm(box() ? box().value : '');
  const hit = (b, k) => str(b).split('\n').some(x => cpNorm(x).includes(k));
  let wide = null, seq = 0, timer = 0, others = '';   /* wide = {ym, at, p}: 前後 3 か月の B-06 スロット */

  function paint(){
    const grid = document.getElementById('calGrid'), k = q(); if(!grid) return;
    grid.classList.toggle('sim-find', !!k);
    let n = 0;
    grid.querySelectorAll('.sched-item, .sim-ln, .sim-unarr').forEach(e => { const on = !!k && hit(e.dataset.b, k); e.classList.toggle('sim-hit', on); if(on && !e.classList.contains('sim-ln')) n++; });
    const x = document.getElementById('sim-q-x'), r = document.getElementById('sim-q-r'); if(x) x.style.display = box() && box().value ? '' : 'none';
    if(r) r.innerHTML = k ? '<span>この月 <b>' + n + '</b>件</span>' + others : '';
  }
  async function far(){
    const k = q(), my = ++seq, ym = curYm(); if(!k){ others = ''; paint(); return; }
    let h = '';
    try{
      const api = SIM.opener && !SIM.opener.closed ? SIM.opener.B6SIM : null; if(!api) throw new Error('B-06');
      if(!wide || wide.ym !== ym || Date.now() - wide.at > 300e3){
        const a = shift(ym, -3), b = shift(ym, 3), last = new Date(+b.slice(0, 4), +b.slice(5, 7), 0).getDate();
        wide = {ym:ym, at:Date.now(), p:SIM.net.cap(api.slots(a + '-01', b + '-' + p2(last)), 60e3, 'B-06 の 応答が ありません')};
      }
      const L = await wide.p, C = new Map();
      if(my !== seq) return;
      L.forEach(x => { const m = str(x.d).slice(0, 7); if(m === ym || Math.abs((+m.slice(0, 4) - +ym.slice(0, 4)) * 12 + +m.slice(5) - +ym.slice(5)) > 3 || !SIM.portOk(x.port) || !hit(x.bkgRaw, k)) return; C.set(m, (C.get(m) || 0) + 1); });
      h = Array.from(C.keys()).sort().map(m => '<button type="button" class="sim-q-go" data-ym="' + m + '" title="押すと その 月へ（B-06 の QTY の 日付）">→ ' + (+m.slice(0, 4)) + '年' + (+m.slice(5)) + '月 ' + C.get(m) + '件</button>').join('');
    }catch(e){ if(my !== seq) return; wide = null; h = '<span title="B-06 の タブを 確かめて ください">ほかの 月は 調べられません</span>'; }
    others = h; paint();
  }
  const soon = ms => { clearTimeout(timer); seq++; others = ''; timer = setTimeout(far, ms); };
  function clear(){ const b = box(); if(!b) return; b.value = ''; soon(0); paint(); }
  function go(ym){ S.currentYear = +ym.slice(0, 4); S.currentMonth = +ym.slice(5) - 1; changeMonth(1); }   /* 元の 月移動 (読み込み も) を 使う */

  function setup(){
    const bar = document.getElementById('ctrlBar'), bk = document.getElementById('bkgFilter'); if(!bar || !bk || box()) return;
    const w = document.createElement('span'); w.id = 'sim-q-w';
    w.innerHTML = '<span class="sim-q-b"><input type="text" id="sim-q" name="simq' + Date.now() + '" autocomplete="off" spellcheck="false" placeholder="🔍 BKG 番号" title="Booking 番号の 一部で 検索（Esc = 消す）"><button type="button" id="sim-q-x" title="消す (Esc)" style="display:none">✕</button></span><span id="sim-q-r"></span>';
    bk.after(w);
    box().addEventListener('input', () => { soon(400); paint(); });
    document.getElementById('sim-q-x').addEventListener('click', () => { clear(); box().focus(); });
    w.addEventListener('click', ev => { const b = ev.target.closest('.sim-q-go'); if(b) go(b.dataset.ym); });
    document.addEventListener('keydown', ev => { if(ev.key !== 'Escape' || ev.isComposing || !box().value || document.querySelector('.modal-overlay.open, #sim-pick')) return; ev.preventDefault(); clear(); });
  }

  /* 🔗 番号 (COMPASS の 行・SIM の 一覧) に マウス → 同じ 番号の 項目 = 枠 + 地の 色・ほかは 少し 薄く。検索中は 枠 だけ (検索の 見た目が 先) */
  let hov = null;
  function hoverOff(){ const g = document.getElementById('calGrid'); hov = null; if(!g) return; g.classList.remove('sim-hovon'); g.querySelectorAll('.sim-hov').forEach(e => e.classList.remove('sim-hov')); }
  function hoverOn(el){
    const g = document.getElementById('calGrid'), it = el.closest('.sched-item, .sim-ln'), K = new Set(str(it && it.dataset.b).split('\n').map(cpNorm).filter(Boolean)); hoverOff(); hov = el; if(!K.size) return;
    const same = b => K.has(cpNorm(b));
    g.querySelectorAll('.sched-item, .sim-ln, .sim-unarr').forEach(e => { if(str(e.dataset.b).split('\n').some(same)) e.classList.add('sim-hov'); });
    g.classList.add('sim-hovon');
  }
  /* 説明の 小窓: 右 → 左 → 下 → 上 の 順に 入る 所。窓の 外には 出さない。マウスが 小窓へ 移る 間 (少し) は 消さない */
  let tipEl = null, tipT = 0;
  const tEsc = s => str(s).replace(/[&<>"]/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;'}[c]));
  function tipText(el){
    const L = [el.dataset.tip || ''];
    el.querySelectorAll('[title]').forEach(e => { if(!e.classList.contains('sim-cand') && e.title) L.push('⚠ ' + e.title); });
    if(!el.classList.contains('sim-db')){
      const it = el.closest('.sched-item, .sim-ln'), K = new Set(str(it && it.dataset.b).split('\n').map(cpNorm).filter(Boolean));
      if(K.size){ const T = SIM.bkTrucks(b => K.has(cpNorm(b))); L.push('この月 ' + T.n + '台' + (T.days.length ? ' (' + T.days.slice(0, 8).join('·') + (T.days.length > 8 ? '…' : '') + ')' : '')); }
      if(el.dataset.go) L.push('クリック: B-06 で 選択');
    }
    return L.filter(Boolean).join('\n');
  }
  /* 🔗 の 小窓の 場所: 強調中の 項目 (画面に 見える 分)・マウスの 行・その 日の 行 を 1 つも 隠さない 最初の 所。
     順番 = 枠の 右 → 左 (高さは マウスの 行に 近い 順) → 下 → 上 → 枠の 中の 余白 (下・上) → 画面の 四隅。どこも だめ = 隠す 強調の 数が いちばん 少ない 所 (マウスの 行は 隠さない) */
  function tipSpot(el, c, e, w, h, W, H, G, M){
    const grid = document.getElementById('calGrid'), P = 3, cl = (v, hi) => Math.max(M, Math.min(v, hi));
    let V = {l:0, t:0, r:W, b:H};   /* 見える 範囲 = 窓 と スクロールする 枠 */
    for(let p = grid; p && p !== document.body && p !== document.documentElement; p = p.parentElement) if(/auto|scroll|hidden|clip/.test(getComputedStyle(p).overflow)){ const r = p.getBoundingClientRect(); V = {l:Math.max(V.l, r.left), t:Math.max(V.t, r.top), r:Math.min(V.r, r.right), b:Math.min(V.b, r.bottom)}; }
    const line = el.closest('.sched-item, .sim-ln') || el, cell = el.closest('.cal-cell') || grid, K = new Map();
    const put = (x, k) => { const r = x.getBoundingClientRect(), o = {l:Math.max(r.left, V.l) - P, t:Math.max(r.top, V.t) - P, r:Math.min(r.right, V.r) + P, b:Math.min(r.bottom, V.b) + P, k:k}; if(o.r - o.l > 2*P && o.b - o.t > 2*P) K.set(x, o); };
    cell.querySelectorAll('.sched-item, .sim-ln, .sim-unarr').forEach(x => put(x, 1));
    grid.querySelectorAll('.sim-hov').forEach(x => put(x, 1000));
    put(line, 1e6);
    const B = Array.from(K.values()), cost = (x, y, q) => B.reduce((t, o) => t + (x < o.r - q && x + w > o.l + q && y < o.b - q && y + h > o.t + q ? o.k : 0), 0);   /* q = 余白 P を 引く 分 */
    const yM = H - h - M, xM = W - w - M, y0 = cl(e.top - 4, yM), L = [];
    const side = (x, s) => { if(x < M || x > xM) return;
      const ys = [y0]; B.forEach(o => { if(x < o.r && x + w > o.l) ys.push(o.b + 1, o.t - h - 1); });
      ys.filter(y => y >= M && y <= yM && y + h > c.top && y < c.bottom).sort((a, b) => Math.abs(a - y0) - Math.abs(b - y0)).forEach(y => L.push([x, y, s])); };
    side(c.right + G, 'right'); side(c.left - G - w, 'left');
    const xs = [cl(e.left, xM), cl(c.right - w, xM), cl(c.left, xM)];
    if(c.bottom + G + h <= H - M) xs.forEach(x => L.push([x, c.bottom + G, 'below']));
    if(c.top - G - h >= M) xs.forEach(x => L.push([x, c.top - G - h, 'above']));
    [c.bottom - h - 2, c.top + 2].forEach(y => { if(y >= M && y <= yM) xs.forEach(x => L.push([x, y, 'inside'])); });
    [[xM, M], [xM, yM], [M, M], [M, yM]].forEach(([x, y]) => L.push([cl(x, xM), cl(y, yM), 'corner']));
    const free = L.find(p => !cost(p[0], p[1], 0)); if(free) return free;
    let best = null, bc = Infinity;
    for(const p of L){ const k = cost(p[0], p[1], P); if(k < bc){ best = p; bc = k; if(!k) break; } }   /* 余白 なしで 本当に 重なる 数 */
    return best;
  }
  function tipShow(el){
    let d = document.getElementById('sim-tip'); if(!d){ d = document.createElement('div'); d.id = 'sim-tip'; d.setAttribute('role', 'tooltip'); document.body.appendChild(d); }
    d.innerHTML = tipText(el).split('\n').map(x => '<div>' + tEsc(x) + '</div>').join('');
    d.style.left = d.style.top = '0px'; d.style.display = 'block';
    const c = (el.closest('.cal-cell') || el).getBoundingClientRect(), e = el.getBoundingClientRect(), w = d.offsetWidth, h = d.offsetHeight, W = document.documentElement.clientWidth, H = window.innerHeight, G = 6, M = 4;
    const cl = (v, hi) => Math.max(M, Math.min(v, hi));
    let x, y, s;
    if(!el.classList.contains('sim-db')) [x, y, s] = tipSpot(el, c, e, w, h, W, H, G, M);
    else if(c.right + G + w <= W - M){ s = 'right'; x = c.right + G; } else if(c.left - G - w >= M){ s = 'left'; x = c.left - G - w; }
    if(y != null){}
    else if(s) y = cl(e.top - 4, H - h - M);
    else { x = cl(e.left, W - w - M); if(c.bottom + G + h <= H - M){ s = 'below'; y = c.bottom + G; } else { s = 'above'; y = cl(c.top - G - h, H - h - M); } }
    d.style.left = Math.round(x) + 'px'; d.style.top = Math.round(y) + 'px'; d.dataset.side = s;
  }
  function tipOff(){ clearTimeout(tipT); tipT = 0; tipEl = null; const d = document.getElementById('sim-tip'); if(d) d.style.display = 'none'; if(hov) hoverOff(); }
  const tipSoon = () => { if(tipEl && !tipT) tipT = setTimeout(tipOff, 220); };
  const tipOver = ev => { const t = ev.target.closest ? ev.target : null; if(!t) return;
    if(t.closest('#sim-tip')){ clearTimeout(tipT); tipT = 0; return; }
    const el = t.closest('#calGrid .sim-cpb, #calGrid .sim-lk, #calGrid .sim-db'); if(!el){ tipSoon(); return; }
    clearTimeout(tipT); tipT = 0; if(el === tipEl) return;
    if(hov) hoverOff(); tipEl = el; if(!el.classList.contains('sim-db')) hoverOn(el); tipShow(el); };
  document.addEventListener('mouseover', tipOver); document.addEventListener('mousemove', tipOver);   /* mousemove = スクロールで 消えた 後 同じ 行の 上で 動かした 時 */
  document.addEventListener('mouseleave', tipSoon);
  document.addEventListener('scroll', ev => { if(tipEl && !(ev.target.closest && ev.target.closest('#sim-tip'))) tipOff(); }, true);
  window.addEventListener('resize', tipOff); window.addEventListener('blur', tipSoon);

  /* 🔗 番号を クリック → この SIM を 開いた B-06 に 番号だけ 知らせる (postMessage)。B-06 の 窓は 前に 出さない・予定の 窓も 開かない。
     番号が 2 つ以上の 行は 押す たびに 次の 番号。B-06 は 結果を 返す (state) — 返事が なければ 古い 版 */
  let goId = 0, goT = 0, goLast = '', goIx = 0;
  const say = (m, t) => toast(m, t || 'info');
  function goB06(el){
    const L = str(el.dataset.go).split('\n').filter(Boolean); if(!L.length){ say('Booking 番号が まだ ないので B-06 で 選べません'); return; }
    goIx = goLast === el.dataset.go ? (goIx + 1) % L.length : 0; goLast = el.dataset.go;
    const w = SIM.opener; let ok = false; try{ ok = !!w && !w.closed && !!w.B6SIM; }catch(e){}
    if(!ok){ say('B-06 が 開いていません — 上の「← B-06」で 開けます'); return; }
    const id = ++goId; clearTimeout(goT);
    try{ w.postMessage({type:'b05sim-select', id:id, bkg:L[goIx]}, location.origin); }catch(e){ say('B-06 に 知らせられません', 'err'); return; }
    goT = setTimeout(() => { if(id === goId) say('B-06 から 返事が ありません — B-06 を 再読み込み してください'); }, 10e3);
  }
  const GO_TX = {hidden:'B-06 の 絞り込みで 見えません — B-06 の 案内の「解除」で 表示', range:'B-06 の Cut の 期間の 外です — B-06 の 案内の「解除」で 表示', none:'B-06 に この 番号は ありません',
    editing:'B-06 で 入力中です — 入力を 終えてから もう一度', wait:'B-06 は 読み込み中です — 少し 待って もう一度', err:'B-06 で 探せませんでした — もう一度 押してください'};
  window.addEventListener('message', ev => {
    const d = ev.data; if(ev.origin !== location.origin || ev.source !== SIM.opener || !d || d.type !== 'b05sim-select-r' || d.id !== goId) return;
    clearTimeout(goT); if(Object.prototype.hasOwnProperty.call(GO_TX, d.state)) say(GO_TX[d.state]);
  });
  document.addEventListener('click', ev => {
    const t = ev.target.closest ? ev.target : null, el = t && !t.closest('.sim-cand') && t.closest('#calGrid .sim-cpb, #calGrid .sim-lk'); if(!el) return;
    ev.stopPropagation(); ev.preventDefault(); goB06(el);
  }, true);

  const _rc = renderCalendar;
  let ym0 = '';
  renderCalendar = function(){
    tipOff();
    const r = _rc.apply(this, arguments);
    try{ setup(); const ym = curYm(); if(ym !== ym0){ ym0 = ym; if(q()) soon(0); } paint(); }catch(e){ console.warn('[B-05 SIM] 検索', e); }
    return r;
  };

  const css = document.createElement('style');
  css.textContent = '#sim-q-w{display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap}.sim-q-b{position:relative;display:inline-block}'
    + '#sim-q{background:var(--surface2);border:1px solid var(--border);color:var(--text);padding:6px 24px 6px 10px;border-radius:8px;font-size:12px;width:150px;font-family:inherit}#sim-q:focus{outline:none;border-color:var(--accent)}'
    + '#sim-q-x{position:absolute;right:4px;top:50%;transform:translateY(-50%);border:0;background:none;color:var(--text3);cursor:pointer;font-size:12px;padding:2px 4px}'
    + '#sim-q-r{display:inline-flex;align-items:center;gap:6px;font-size:11px;color:var(--text2);flex-wrap:wrap}'
    + '.sim-q-go{border:1px solid var(--accent);background:none;color:var(--accent);border-radius:6px;font-size:11px;font-weight:700;padding:2px 7px;cursor:pointer;font-family:inherit}.sim-q-go:hover{background:var(--accent);color:#fff}'
    + '.sim-find .sched-item:not(.sim-hit),.sim-find .sim-ln:not(.sim-hit),.sim-find .sim-unarr:not(.sim-hit),.sim-find .kari-section,.sim-find .sim-unreg{opacity:.3;filter:grayscale(1)}'
    + '#sim-tip{position:fixed;display:none;z-index:900;box-sizing:border-box;width:max-content;max-width:280px;padding:7px 10px;border-radius:7px;background:#fff;color:#212529;border:1px solid #ced4da;box-shadow:0 4px 16px rgba(0,0,0,.35);font-size:12px;line-height:1.5;font-weight:400;overflow-wrap:anywhere}#sim-tip div+div{margin-top:1px}.sim-db{cursor:help}'
    + '.sim-cpb,.sim-lk{cursor:pointer}.sim-cpb:hover,.sim-lk:hover{text-decoration:underline}.sim-hov{outline:2px solid #f59f00;outline-offset:-1px;border-radius:3px}#calGrid.sim-hovon:not(.sim-find) .sim-hov{background:rgba(245,159,0,.28)!important}'
    + '#calGrid.sim-hovon:not(.sim-find) :is(.sched-item,.sim-ln,.sim-unarr):not(.sim-hov){opacity:.5}'
    + '.sim-hit,.sim-hit *:not(.sim-bd):not(.match-badge){color:#ff6b6b!important;font-weight:700!important}[data-theme]:not([data-theme="dark"]) .sim-hit,[data-theme]:not([data-theme="dark"]) .sim-hit *:not(.sim-bd):not(.match-badge){color:#d6121f!important}';
  document.head.appendChild(css);
})();
