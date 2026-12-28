/* SIM v2.2 (B-06 v4.46 · 2026-12-28): この 窓を 人が 動かした・大きさを 変えた 時だけ 場所を 覚える (この PC だけ・localStorage b6.simWin)。
   次に B-06 の 「B-05 SIM(TEST)」 で 開く 時 そこに 出す (index.html の openB05Sim)。データは 何も 書かない */
(function(){
  'use strict';
  let popup = false; try{ popup = !!window.locationbar && !window.locationbar.visible; }catch(e){}
  if(!popup) return;   /* ふつうの タブで 開いた 時は 覚えない */
  const now = () => ({x:window.screenX, y:window.screenY, w:window.outerWidth, h:window.outerHeight});
  const far = (a, b) => ['x', 'y', 'w', 'h'].some(k => Math.abs(a[k] - b[k]) > 8);
  const sane = p => p.w >= 300 && p.h >= 200 && p.x > -30000 && p.y > -30000;   /* 最小化は 除く */
  let base = null, last = null;
  function tick(){
    if(document.hidden) return;
    const p = now(); if(!sane(p)) return;
    if(!base){ base = last = p; return; }
    if(far(p, last)){ last = p; return; }   /* 動かして いる 途中 */
    if(!far(p, base)) return;
    base = p; try{ localStorage.setItem('b6.simWin', JSON.stringify(p)); }catch(e){}
  }
  setTimeout(() => { tick(); setInterval(tick, 700); }, 1500);   /* B-06 が 置いた 場所 = 基準 */
  addEventListener('pagehide', () => { if(base){ last = now(); tick(); } });
})();
