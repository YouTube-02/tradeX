/*#=============================================================
   storage.js  -  keeps the account, balances, trade history and open trades after a page reload (this browser only)
   Load order:  ... settings.js  ->  storage.js  ->  init.js
   Open trades whose time ran out while the page was closed are settled by the normal settle() loop,
   using the price at their own expiry time (px() is a pure function of the clock).
=============================================================#*/
(function(){
'use strict';
var KEY='tradex_state_v1',MAX=1000,last='',off=false;
var F=['w','dir','amt','entry','ts','exp','res','close','pl','dv','tid','att'];
function pack(t){var o={aid:t.a.id};F.forEach(function(k){if(t[k]!==undefined)o[k]=t[k]});return o}
function unpack(o){var a=o&&byId(o.aid);if(!a||!(o.amt>0)||!(o.exp>0))return null;var t={a:a,res:null};F.forEach(function(k){if(o[k]!==undefined)t[k]=o[k]});return t}
function save(){
  if(off)return;
  var H=window.TradeXHeader;if(!H)return;
  var sel=H.selected(),n=0;
  var s=JSON.stringify({acct:acct,in:!!user,w:sel.src,tid:sel.id||null,demo:H.demo(),live:H.getLive(),
    trades:trades.filter(function(t){return !t.res||++n<=MAX}).map(pack)});
  if(s===last)return;
  try{localStorage.setItem(KEY,s);last=s}catch(e){}
}
function load(){
  var o=null,H=window.TradeXHeader;try{o=JSON.parse(localStorage.getItem(KEY))}catch(e){}
  if(!o||!H)return;
  if(o.acct){acct=o.acct;acct.reg=new Date(acct.reg);user=o.in?acct:null;renderProf()}   /* signed in until "Sign out" */
  if(!H.config.api&&o.live>0)H.setLive(o.live);                                        /* with a server, the server owns Live */
  H.restore(o.w,o.tid,typeof o.demo==='number'?o.demo:bal);
  var sel=H.selected();
  (Array.isArray(o.trades)?o.trades:[]).forEach(function(x){
    var t=unpack(x);if(!t)return;
    if(!t.res){
      /* an open trade must pay back into the balance it came from */
      var w=t.w==='demo'&&sel.src==='live'?'demo':sel.src;
      if(t.w!==w||(w==='trophy'&&t.tid!==sel.id))return;
      openT.push(t);if(t.exp<NX)NX=t.exp;
    }
    trades.push(t);
  });
  refreshBal();
}
load();
/* save right after a trade opens or closes, once a second for everything else, and when the page is left */
var rb=window.refreshBal;
window.refreshBal=function(){var r=rb.apply(this,arguments);Promise.resolve().then(save);return r};
setInterval(save,1000);
window.addEventListener('pagehide',save);
document.addEventListener('visibilitychange',function(){if(document.hidden)save()});
window.TradeXStore={save:save,stop:function(){off=true}};
})();
