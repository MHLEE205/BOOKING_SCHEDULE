/* SIM v1.9 (B-06 v4.43 · 2026-12-28): Booking 番号 検索 (見た目 だけ・書き込み なし)。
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

  const _rc = renderCalendar;
  let ym0 = '';
  renderCalendar = function(){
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
    + '.sim-hit,.sim-hit *:not(.sim-bd):not(.match-badge){color:#ff6b6b!important;font-weight:700!important}[data-theme]:not([data-theme="dark"]) .sim-hit,[data-theme]:not([data-theme="dark"]) .sim-hit *:not(.sim-bd):not(.match-badge){color:#d6121f!important}';
  document.head.appendChild(css);
})();
