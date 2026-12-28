/* B-05 SIM(TEST) — 차단층 (sim-guard.js). index.html 의 맨 앞 (LEENAI_COMMON 보다 먼저) 에서 읽는다.
   ★ 실 B-05 (leenai_b05_*)·COMPASS·공통 MASTER 에 쓰기 0 건 — 쓰기 요청은 네트워크로 나가기 전에 여기서 막는다.
   허용: GET/HEAD/OPTIONS 전부 (읽기) + SharePoint B-06_MEMO/sim/b05/ 에 대한 PUT·DELETE (SIM 저장소) 만.
   그 밖 (POST·PATCH·PUT·DELETE·MERGE … → *.dynamics.com · Graph MASTER · 그 외 어디든) = throw + console 기록 (window.__SIM_BLOCKED).
   localStorage: 실 B-05 의 키 (b05_*) 는 읽지도 쓰지도 않는다 — b05sim_* 로 바꿔 쓴다 (같은 출처라 그대로면 실 B-05 의 값을 덮는다). */
(function(){
  'use strict';
  var BLOCKED = [];
  Object.defineProperty(window, '__SIM_BLOCKED', {value:BLOCKED, writable:false, configurable:false});
  var SIM_DIR = '/B-06_MEMO/sim/b05/';
  var READ = {GET:1, HEAD:1, OPTIONS:1};

  function urlOf(u){ try{ return new URL(String(u), location.href); }catch(e){ return null; } }
  function allowed(method, url){
    var m = String(method || 'GET').toUpperCase();
    if(READ[m]) return true;
    var u = urlOf(url); if(!u) return false;
    var path = ''; try{ path = decodeURIComponent(u.pathname); }catch(e){ path = u.pathname; }
    /* SIM 저장소: graph.microsoft.com …/root:/<…>/B-06_MEMO/sim/b05/<파일>.json(:/content) 의 PUT·DELETE 만 */
    return u.hostname === 'graph.microsoft.com' && (m === 'PUT' || m === 'DELETE') && path.indexOf(SIM_DIR) >= 0
      && path.indexOf('/../') < 0 && path.indexOf('/./') < 0;
  }
  function block(kind, method, url){
    var rec = {at:new Date().toISOString(), kind:kind, method:String(method || '').toUpperCase(), url:String(url)};
    BLOCKED.push(rec);
    try{ console.warn('[B-05 SIM] 書き込みを 止めました:', rec.kind, rec.method, rec.url); }catch(e){}
    var er = new Error('SIM(TEST): 書き込みは 止められました (' + rec.method + ')'); er.simBlocked = true; return er;
  }

  /* ① fetch */
  var _fetch = window.fetch.bind(window);
  function simFetch(input, init){
    var method = (init && init.method) || (input && typeof input === 'object' && input.method) || 'GET';
    var url = (input && typeof input === 'object' && 'url' in input) ? input.url : input;
    if(!allowed(method, url)) return Promise.reject(block('fetch', method, url));
    return _fetch(input, init);
  }
  Object.defineProperty(window, 'fetch', {value:simFetch, writable:false, configurable:false});

  /* ② XMLHttpRequest — open で 覚え、send で 判定 */
  var XO = XMLHttpRequest.prototype.open, XS = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function(method, url){ this.__simM = method; this.__simU = url; return XO.apply(this, arguments); };
  XMLHttpRequest.prototype.send = function(){
    if(!allowed(this.__simM, this.__simU)) throw block('xhr', this.__simM, this.__simU);
    return XS.apply(this, arguments);
  };

  /* ③ sendBeacon — いつも POST なので 全部 止める */
  if(navigator.sendBeacon){
    try{ Object.defineProperty(navigator, 'sendBeacon', {value:function(url){ block('beacon', 'POST', url); return false; }, configurable:false}); }catch(e){}
  }

  /* ④ フォーム送信 (B-05 には 無いが 念のため) */
  document.addEventListener('submit', function(ev){ var f = ev.target; if(f && !allowed(f.method || 'GET', f.action)){ ev.preventDefault(); block('form', f.method, f.action); } }, true);

  /* ⑥ MASTER への 書き込み (マスター登録 — 管理者 だけ): ふつうの fetch では 止めたまま。
     鍵 (最初に 取った 1 人 = sim-master.js) を 持つ 関数 経由で、MASTER/master_*.json と MASTER/_backup/ への PUT だけ、
     ログインの メール (小文字) の SHA-256 が 管理者 (B-06 ⚙設定 と 同じ) の 時だけ 通す */
  var ADMIN_H = ['e35d4fdc28f1595af68def58ee18b3888800b3ae2f808cca728c0ba74eb36a53'];
  var MKEY = null, mTaken = false, MLOG = [];
  Object.defineProperty(window, '__SIM_MASTER_WRITES', {value:MLOG, writable:false, configurable:false});
  Object.defineProperty(window, '__simTakeMasterKey', {value:function(){ if(mTaken) return null; mTaken = true; MKEY = {}; return MKEY; }, writable:false, configurable:false});
  function masterPathOk(url){
    var u = urlOf(url); if(!u || u.hostname !== 'graph.microsoft.com') return false;
    var p = ''; try{ p = decodeURIComponent(u.pathname); }catch(e){ return false; }
    if(p.indexOf('/../') >= 0 || p.indexOf('/./') >= 0) return false;
    return /\/MASTER\/master_[a-z_]+\.json:\/content$/.test(p) || /\/MASTER\/_backup\/master_[a-z_]+_[0-9A-Za-z_-]+\.json:\/content$/.test(p);
  }
  async function adminOk(){
    try{
      var em = String((window.LEENAI && LEENAI.user && LEENAI.user.email) || '').trim().toLowerCase(); if(!em || !(window.crypto && crypto.subtle)) return false;
      var d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(em));
      return ADMIN_H.indexOf(Array.from(new Uint8Array(d)).map(function(x){ return x.toString(16).padStart(2, '0'); }).join('')) >= 0;
    }catch(e){ return false; }
  }
  Object.defineProperty(window, '__simAdminOk', {value:adminOk, writable:false, configurable:false});
  /* ⑦ 担当の 狭い 通り道 (v4.49・ユーザー 承認 2026-12-28): 管理者 で ない 人は、TOKYO・YOKOHAMA の pol_staff 担当・補助 の 時だけ、
     master_dray の 既存の 行の 空の b05_short を 埋める 保存 (と その 前の 写し) だけ 通す。権限も 今の 中身も この 場で SharePoint から 読み直す (画面の 値は 信じない)。読めない = 通さない。
     返す: '' = 通す・文 = 止める 理由・Response(412) = ほかの 人が 先に 保存 */
  var PORTS = ['TOKYO', 'YOKOHAMA'];
  function s0(v){ return v == null ? '' : String(v).trim(); }
  function same(a, b){   /* 中身が 同じか (欄の 順番は 問わない) */
    if(a === b) return true; if(!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
    var x = Object.keys(a), y = Object.keys(b); return x.length === y.length && x.every(function(k){ return Object.prototype.hasOwnProperty.call(b, k) && same(a[k], b[k]); });
  }
  function without(o, ks){ var r = {}; Object.keys(o).forEach(function(k){ if(ks.indexOf(k) < 0) r[k] = o[k]; }); return r; }
  function fillOnly(a, b, by){   /* a = 今の マスター・b = 送る もの */
    if(!a || !b || !Array.isArray(a.items) || !Array.isArray(b.items) || a.edit_admin === true) return false;
    var X = ['items', 'fields', 'history', 'updated_at', 'updated_by'], fa = a.fields || [], fb = b.fields || [], ha = a.history || [], hb = b.history;
    if(!same(without(a, X), without(b, X))) return false;
    if(!Array.isArray(fa) || !Array.isArray(fb) || !same(fa, fb.slice(0, fa.length)) || fb.length > fa.length + 1) return false;
    if(fb.length > fa.length && (fa.some(function(f){ return f && f.key === 'b05_short'; }) || !same(fb[fa.length], {key:'b05_short', label:'B-05略称'}))) return false;
    if(!Array.isArray(ha) || !Array.isArray(hb) || !same(hb.slice(1), ha.slice(0, 49)) || !hb[0] || Object.keys(hb[0]).sort().join() !== 'at,by,summary') return false;
    if(!by || hb[0].by !== by || b.updated_by !== by || typeof hb[0].at !== 'string' || typeof hb[0].summary !== 'string' || hb[0].summary.length > 2000 || b.updated_at !== hb[0].at) return false;
    if(a.items.length !== b.items.length) return false;
    var n = 0, ok = a.items.every(function(r, i){ var t = b.items[i]; if(same(r, t)) return true;
      if(!r || !t || typeof t !== 'object' || s0(r.b05_short) || typeof t.b05_short !== 'string' || !s0(t.b05_short) || t.b05_short.length > 20 || !same(without(r, ['b05_short']), without(t, ['b05_short']))) return false;
      n++; return b.items.filter(function(x){ return s0(x && x.b05_short) === s0(t.b05_short); }).length === 1; });
    return ok && n > 0;
  }
  async function staffCheck(url, init){
    var NO = '管理者 だけ 登録 できます', p = decodeURIComponent(urlOf(url).pathname), bak = /\/MASTER\/_backup\/master_dray_\d[0-9A-Za-z_]*\.json:\/content$/.test(p);
    if(!bak && !/\/MASTER\/master_dray\.json:\/content$/.test(p)) return NO;
    var h = (init && init.headers) || {}, full = urlOf(url).href, base = full.slice(0, full.lastIndexOf('/MASTER/') + 8), body = init && init.body;
    if(/[?#]/.test(full) || typeof body !== 'string' || base.length < 9 || !h.Authorization) return NO;
    async function get(f){ var r = await _fetch(base + f, {cache:'no-store', signal:init.signal, headers:{Authorization:h.Authorization}}); if(!r.ok) throw new Error(f + ' ' + r.status); return r; }
    try{
      var u = (window.LEENAI && LEENAI.user) || {}, em = s0(u.email).toLowerCase(); if(!em) return NO;
      var R = await Promise.all([get('master_staff.json:/content').then(function(r){ return r.json(); }), get('master_pol_staff.json:/content').then(function(r){ return r.json(); })]);
      var me = (R[0].items || []).filter(function(r){ return s0(r.code) && s0(r.email).toLowerCase() === em; })[0], P = R[1].items || []; if(!me) return NO;
      var of = function(k){ return P.filter(function(r){ return s0(r.pol).toUpperCase() === k; })[0]; };
      if(!PORTS.some(function(k){ var r = of(k) || of('*'); return !!r && (s0(r.staff) === s0(me.code) || s0(r.assist) === s0(me.code)); })) return NO;
      var tag = (await (await get('master_dray.json')).json()).eTag, now = await (await get('master_dray.json:/content')).text();
      if(bak) return h['If-None-Match'] === '*' && body === now ? '' : '写しの 中身が 今の マスターと 違います — もう 一度 登録して ください';
      if(!h['If-Match']) return NO;
      if(h['If-Match'] !== tag) return new Response('{}', {status:412});
      return fillOnly(JSON.parse(now), JSON.parse(body), u.name || u.email) ? '' : '担当が 登録 できるのは 既存 会社の B-05略称 の 空欄 だけ です';
    }catch(e){ return '権限を 確認 できません — 少し 待って もう 一度（' + (e && e.message || e) + '）'; }
  }
  Object.defineProperty(window, '__simMasterFetch', {value:async function(key, url, init){
    var m = String((init && init.method) || 'GET').toUpperCase();
    if(!key || key !== MKEY || m !== 'PUT' || !masterPathOk(url)) throw block('master', m, url);
    if(!(await adminOk())){ var no = await staffCheck(url, init); if(no && no.status) return no; if(no){ var er = block('master(not admin)', m, url); er.message = no; throw er; } }
    MLOG.push({at:new Date().toISOString(), method:m, url:String(url)});
    return _fetch(url, init);
  }, writable:false, configurable:false});

  /* ⑤ localStorage: b05_* → b05sim_* (実 B-05 の キーは 触らない) */
  var LS = window.localStorage;
  function mapKey(k){ k = String(k); return k.indexOf('b05_') === 0 ? 'b05sim_' + k.slice(4) : k; }
  var SP = Storage.prototype, G = SP.getItem, St = SP.setItem, R = SP.removeItem;
  SP.getItem = function(k){ return G.call(this, this === LS ? mapKey(k) : k); };
  SP.setItem = function(k, v){ return St.call(this, this === LS ? mapKey(k) : k, v); };
  SP.removeItem = function(k){ return R.call(this, this === LS ? mapKey(k) : k); };
})();
