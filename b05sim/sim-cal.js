/* SIM v1.7 (B-06 v4.54 · 2026-12-28): 右の 「📦 購買契約 残量」 の 列を たたむ・開く (foldCol — 見た目 だけ・この PC に 覚える)
   v1.6 (B-06 v4.40 · 2026-12-28): 月間カレンダーの 土 = 薄い 空色・日/祝日 = 薄い 赤 (見た目 だけ・読み書き なし)。
   元 B-05 の renderCalendar の 後に 印を 付ける。祝日は 計算 (外へ 聞かない): 固定日・ハッピーマンデー・春分/秋分の 式・振替休日・国民の休日。
   今の 祝日法 (2022 年〜) が 前提。会社の 休み (年末年始 など) は 入れない */
(function(){
  'use strict';
  const SIM = window.SIM;
  if(!SIM || typeof renderCalendar !== 'function' || typeof getMonthDays !== 'function') return;
  const p2 = n => String(n).padStart(2, '0');
  const key = d => d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
  const memo = new Map();
  function holidays(y){   /* Map 'YYYY-MM-DD' → 名前 */
    if(memo.has(y)) return memo.get(y);
    const H = new Map(), set = (m, d, n) => H.set(y + '-' + p2(m) + '-' + p2(d), n);
    const mon = (m, k) => 1 + (8 - new Date(y, m - 1, 1).getDay()) % 7 + (k - 1) * 7;   /* m 月の 第 k 月曜 */
    const eq = a => Math.floor(a + 0.242194 * (y - 1980)) - Math.floor((y - 1980) / 4);   /* 1980〜2099 年 */
    set(1, 1, '元日'); set(1, mon(1, 2), '成人の日'); set(2, 11, '建国記念の日'); set(2, 23, '天皇誕生日'); set(3, eq(20.8431), '春分の日');
    set(4, 29, '昭和の日'); set(5, 3, '憲法記念日'); set(5, 4, 'みどりの日'); set(5, 5, 'こどもの日'); set(7, mon(7, 3), '海の日'); set(8, 11, '山の日');
    set(9, mon(9, 3), '敬老の日'); set(9, eq(23.2488), '秋分の日'); set(10, mon(10, 2), 'スポーツの日'); set(11, 3, '文化の日'); set(11, 23, '勤労感謝の日');
    const base = Array.from(H.keys()), add = (k, n) => { const d = new Date(+k.slice(0, 4), +k.slice(5, 7) - 1, +k.slice(8) + n); return d; };
    /* 国民の休日: 前の日も 次の日も 祝日 */
    base.forEach(k => { const m = add(k, 1); if(!H.has(key(m)) && base.includes(key(add(k, 2))) && m.getDay() !== 0) H.set(key(m), '国民の休日'); });
    /* 振替休日: 日曜の 祝日 → その 後の 最初の 祝日でない 日 */
    base.forEach(k => { if(add(k, 0).getDay() !== 0) return; let n = 1; while(base.includes(key(add(k, n)))) n++; H.set(key(add(k, n)), '振替休日'); });
    memo.set(y, H); return H;
  }
  SIM.holidays = holidays;

  const _rc = renderCalendar;
  renderCalendar = function(){
    const r = _rc.apply(this, arguments);
    try{
      const cells = document.getElementById('calGrid').children;
      getMonthDays(S.currentYear, S.currentMonth).forEach(({date}, i) => {
        const c = cells[i], n = c && holidays(date.getFullYear()).get(key(date)); if(!n) return;
        c.classList.add('sim-hol');
        const s = document.createElement('span'); s.className = 'sim-hn'; s.textContent = n; s.title = n;
        const h = c.querySelector('.cell-header'), d = h && h.querySelector('.cell-date'); if(!d) return;
        if(date.getDay() === 0) h.after(s); else d.after(s);   /* 日曜の 列は 細いので 見出しの 下に 縦書き */
      });
    }catch(e){ console.warn('[B-05 SIM] 祝日の 色を 付けられません', e); }
    return r;
  };

  /* 右の 列: たたむ = 細い 帯 だけ (中身は そのまま 動く)。初めは 開いた まま・localStorage b05_simPcol = '1' が たたんだ 状態 */
  const PK = 'b05_simPcol';
  function foldCol(){
    const col = document.querySelector('.purchase-col'), tt = col && col.querySelector('.purchase-header-title'); if(!tt || document.getElementById('sim-pc-x')) return;
    const x = document.createElement('button'), s = document.createElement('button'); x.type = s.type = 'button';
    x.id = 'sim-pc-x'; x.textContent = 'たたむ ▸'; x.title = 'この 列を たたんで カレンダーを 広くする'; s.id = 'sim-pc-s'; s.textContent = '📦 残量 ▸'; s.title = '購買契約 残量 を 開く';
    tt.appendChild(x); col.insertBefore(s, col.firstChild);
    const set = on => col.classList.toggle('sim-pc-off', on), go = on => { const f = () => set(on); if(SIM.relayout) SIM.relayout(f); else f(); try{ localStorage.setItem(PK, on ? '1' : '0'); }catch(e){} };
    x.addEventListener('click', () => go(true)); s.addEventListener('click', () => go(false));
    try{ if(localStorage.getItem(PK) === '1') set(true); }catch(e){}
  }
  try{ foldCol(); }catch(e){ console.warn('[B-05 SIM] 残量 の 列', e); }

  /* 地の 色に 少しだけ 混ぜる → 明るい 画面 = 薄い 色・暗い 画面 = 暗い 同じ 系統 */
  const css = document.createElement('style');
  css.textContent = '.cal-cell.sat{--simc:#0ea5e9}.cal-cell.sun,.cal-cell.sim-hol{--simc:#ef4444}'
    + '.cal-cell.sat,.cal-cell.sun,.cal-cell.sim-hol{background:color-mix(in srgb,var(--simc) 12%,var(--surface))}'
    + '.cal-cell.sat:not(.today) .cell-header,.cal-cell.sun:not(.today) .cell-header,.cal-cell.sim-hol:not(.today) .cell-header{background:color-mix(in srgb,var(--simc) 18%,var(--surface2))}'
    + '.cal-dow.sat{color:var(--info)}.cal-dow.sun{color:var(--danger)}'
    + '.sim-hn{font-size:9px;line-height:1.2;color:var(--danger);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
    + '.cell-header>.sim-hn{flex:1 1 0;min-width:0;margin:0 4px}.cal-cell.sun>.sim-hn{writing-mode:vertical-rl;align-self:center;margin-top:3px;max-height:74px}'
    + '#sim-pc-x{float:right;border:1px solid var(--border);background:none;color:var(--text2);border-radius:6px;font-size:11px;font-family:inherit;padding:1px 8px;cursor:pointer}#sim-pc-x:hover{color:var(--text);border-color:var(--accent)}'
    + '#sim-pc-s{display:none;flex:1;width:100%;border:0;background:none;color:var(--text2);font-size:12px;font-weight:700;font-family:inherit;cursor:pointer;writing-mode:vertical-rl;text-align:left;padding:12px 0;align-items:center;letter-spacing:1px}#sim-pc-s:hover{color:var(--text);background:var(--surface2)}'
    + '.purchase-col.sim-pc-off{width:30px;overflow:hidden}.purchase-col.sim-pc-off>*{display:none!important}.purchase-col.sim-pc-off>#sim-pc-s{display:flex!important}';
  document.head.appendChild(css);
})();
