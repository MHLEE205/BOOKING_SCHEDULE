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
  Object.defineProperty(window, '__simMasterFetch', {value:async function(key, url, init){
    var m = String((init && init.method) || 'GET').toUpperCase();
    if(!key || key !== MKEY || m !== 'PUT' || !masterPathOk(url)) throw block('master', m, url);
    if(!(await adminOk())) throw block('master(not admin)', m, url);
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
