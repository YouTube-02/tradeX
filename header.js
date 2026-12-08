/*#=============================================================
   header.js  -  everything that makes the HEADER buttons work
   Load order in the HTML:  main <script>  ->  header.js  ->  history.js ... init.js
   (header.js must come after the main script and before init.js)

   Moved here unchanged from the HTML:
     refreshBal(), setMode(), the #mode change handler, the #todemo click handler
   Added (these had no JS before):
     - balance dropdown: pick Live / Demo, currency switch, daily $100 bonus (Get $100), refill / edit demo balance
     - Deposit and Withdraw through Binance (Binance Pay ID, USDT TRC20, USDT BEP20)
     - Trophy Balance row of the dropdown (tournaments): NOT here. Its HTML, styles, click handling and every rule are all in Trophy.js.
       This file only calls Trophy.renderRow() from render() and offers TradeXHeader.pick / selected / fmt / closeMenu to it.

   NOT in this file on purpose:
     - header navigation links + bottom nav : handled by route()/go() in the main script (shared by the whole app)
     - notification bell / counter          : handled by renderN() (already separate)

   Globals read from the main script: $, esc, money, r2, toast, addN, bal, mode
=============================================================#*/
(function(){

/* ==================== CONFIG: edit this block ==================== */
var CONFIG={
  binance:{
    payId:'',      /* your Binance Pay ID / UID that receives deposits, e.g. '123456789' */
    payName:'',    /* name shown next to the Pay ID (optional) */
    trc20:'',      /* your USDT TRC20 deposit address (starts with T) */
    bep20:'',      /* your USDT BEP20 / BSC deposit address (starts with 0x) */
    qr:{pay:'',trc20:'',bep20:''}   /* optional QR code image for each method: a file next to the HTML, e.g. 'qr-pay.png' (save it from your Binance app).
                                       A method is listed only when its ID / address above is also filled in. */
  },
  minDeposit:10, maxDeposit:50000,      /* USDT */
  minWithdraw:10, maxWithdraw:50000,    /* USDT */
  withdrawFee:0,                        /* flat fee in USDT taken from each withdrawal */
  api:'',   /* e.g. '/api/v1/payments/binance'. Empty = no server: requests are only recorded locally as Pending.
               With a server the page calls:  POST {api}/deposits  POST {api}/withdrawals  GET {api}/balance
               (JSON, with an Idempotency-Key header). Credit/debit must happen on the server. */
  rates:{USD:1,USDT:1,BDT:120},         /* display only. BDT rate is a placeholder - set your own */
  bonusStart:0,                         /* bonus balance a new browser starts with */
  bonusDaily:100,                       /* "Get $100": bonus added once per day per signed-in user */
  bonusPer:1000,                        /* bonus -> live rate: this many bonus dollars = 1 live dollar ($1,000 = $1; $10,000 = $10) */
  bonusConvertMin:10000,                /* bonus balance needed before it can be converted to Live */
  demoDefault:10000, demoMax:1000000
};
var UC=window.TRADEX_HEADER_CONFIG;      /* optional: define window.TRADEX_HEADER_CONFIG before this file to override */
if(UC){for(var k in UC){if(UC.hasOwnProperty(k)){if(UC[k]&&typeof UC[k]==='object'&&!Array.isArray(UC[k])&&CONFIG[k]){for(var j in UC[k])CONFIG[k][j]=UC[k][j]}else CONFIG[k]=UC[k]}}}
var B=CONFIG.binance;

/* ==================== helpers ==================== */
var hb=document.querySelector('.hb');
if(!hb)return;
function q(s,r){return (r||document).querySelector(s)}
var LS={get:function(k,d){try{var v=localStorage.getItem(k);return v===null?d:JSON.parse(v)}catch(e){return d}},
        set:function(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};

var LIVE=0;                                        /* live balance (USD). Real money belongs to the server: use TradeXHeader.setLive() */
var BONUS=+LS.get('tradex_hdr_bonus',CONFIG.bonusStart)||0;
var BON=false,TR=null,DEMOBAL=0;                  /* TR = id of the selected Trophy (tournament) session, or null. While BON or TR, the trading engine's global bal holds that balance's money and DEMOBAL keeps the demo money */
function offD(){return BON||!!TR}                  /* true = demo money is parked in DEMOBAL (bal belongs to Bonus or a Trophy session) */
function conv(b){return Math.floor(Math.round(b*100)/CONFIG.bonusPer)/100}   /* live value of a bonus amount, whole cents (999 -> 0.99) */
var CUR=LS.get('tradex_hdr_cur','USD');if(!CONFIG.rates[CUR])CUR='USD';
var KEY='tradex_hdr_reqs',REQ=LS.get(KEY,[]);if(!Array.isArray(REQ))REQ=[];

function fmt(usd){
  var v=usd*(CONFIG.rates[CUR]||1),s=Math.abs(v).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}),sg=v<0?'-':'';
  return CUR==='USD'?sg+'$'+s:CUR==='BDT'?sg+'\u09F3'+s:sg+s+' USDT';
}
function closeMenu(){hb.removeAttribute('open');var a=document.activeElement;if(a&&a.classList&&a.classList.contains('hb-s')&&a.blur)a.blur()}

/* ==================== render ==================== */
function setT(sel,t){var e=q(sel,hb);if(e&&e.textContent!==t)e.textContent=t}
function render(){
  if(BON&&bal!==BONUS){BONUS=bal;LS.set('tradex_hdr_bonus',BONUS)}   /* trades change bal; keep the bonus balance in step */
  if(TR&&window.Trophy)Trophy.saveBal(TR,bal);                       /* trades change bal; keep the Trophy session balance in step */
  var d=offD()?DEMOBAL:(typeof bal==='number'?bal:0);
  setT('.hb-l .hb-t b',fmt(LIVE));setT('.hb-b .hb-t b',fmt(BONUS));setT('.hb-d .hb-t b',fmt(d));
  setT('.hb-ol>span:nth-child(2)',fmt(LIVE));setT('.hb-ob>span:nth-child(2)',fmt(BONUS));setT('.hb-od>span:nth-child(2)',fmt(d));
  setT('.hb-cvv',fmt(conv(BONUS)));var cb=q('.hb-cvb',hb);if(cb)cb.setAttribute('aria-disabled',BONUS>=CONFIG.bonusConvertMin?'false':'true');
  updClaim();
  setT('.hb-cur b',CUR);
  var sl=BON?'bonus':TR?'trophy':mode==='demo'?'demo':'live';
  hb.setAttribute('data-sel',sl);
  [['.hb-ol','live'],['.hb-ob','bonus'],['.hb-od','demo']].forEach(function(p){var r=q(p[0],hb);if(r){r.setAttribute('role','radio');r.setAttribute('aria-checked',sl===p[1]?'true':'false')}});
  if(TR&&window.Trophy&&Trophy.view&&!Trophy.view().entries.some(function(e){return e.id===TR})&&!(typeof openT!=='undefined'&&openT.length)){   /* the selected Trophy session is gone (another account) */
    swapBon(false,null);refreshBal();return;
  }
  if(window.Trophy&&Trophy.renderRow)Trophy.renderRow();   /* the Trophy Balance row is drawn by Trophy.js */
}

/* ==================== moved from the HTML (same behaviour) ==================== */
function refreshBal(){$('bal').textContent=mode==='demo'?money(bal):'Unavailable';render()}
/* switch the balance used by the trading engine to / from the Bonus balance (not while positions are open, they settle into the balance they were opened with) */
function swapBon(to,tid){
  tid=tid||null;
  if(to===BON&&tid===TR)return true;
  if(typeof openT!=='undefined'&&openT.length){toast((TR||tid)?'Close open positions before switching to or from a Trophy balance':'Close open positions before switching to or from the Bonus balance','r');return false}
  if(tid&&!(window.Trophy&&Trophy.getBal)){return false}
  /* park the money of the balance being left */
  if(BON){BONUS=bal;LS.set('tradex_hdr_bonus',BONUS)}else if(TR){if(window.Trophy)Trophy.saveBal(TR,bal)}else DEMOBAL=bal;
  /* load the money of the balance being entered */
  if(to)bal=BONUS;else if(tid)bal=Trophy.getBal(tid);else bal=DEMOBAL;
  BON=to;TR=tid;return true;
}
function setMode(m,b,t){if(!swapBon(!!b,t))return;mode=m;$('mode').value=m;$('liveb').hidden=true;refreshBal();if(m==='demo')toast(b?'Bonus balance selected':t?'Trophy balance selected':'Demo balance is virtual','g');closeMenu()}
$('mode').onchange=function(){setMode(this.value)};
$('todemo').onclick=function(){setMode('demo')};
window.refreshBal=refreshBal;window.setMode=setMode;

/* ==================== styles used by the dropdown rows and the dialogs ==================== */
var st=document.createElement('style');
st.textContent=
'.hb-pick{cursor:pointer}.hb-pick:hover{background:var(--p2)}.hb-pick:focus-visible{outline:2px solid var(--ac);outline-offset:-2px}'+
'.hm-ov{position:fixed;inset:0;z-index:45;display:flex;align-items:center;justify-content:center;padding:12px;background:rgba(0,0,0,.6)}'+
'.hm{width:min(440px,100%);max-height:calc(100vh - 24px);overflow:auto;background:var(--p);border:1px solid var(--ln);border-radius:12px;box-shadow:0 14px 40px rgba(0,0,0,.5)}'+
'.hm-h{display:flex;align-items:center;justify-content:space-between;padding:12px 14px;border-bottom:1px solid var(--ln)}'+
'.hm-c{background:none;border:0;color:var(--mu);font-size:1rem;cursor:pointer;padding:2px 6px}'+
'.hm-b{padding:14px;display:grid;gap:8px}.hm-b label{font-size:.8rem;color:var(--mu);margin-top:4px}'+
'.hm-addr{display:flex;gap:8px;align-items:center;background:var(--bg);border:1px solid var(--ln);border-radius:6px;padding:8px 10px}'+
'.hm-addr code{flex:1;min-width:0;word-break:break-all;font-size:.85rem}'+
'.hm-e{color:var(--dn);font-size:.85rem;min-height:1.1em}'+
'.hm-w{background:var(--p2);border:1px solid var(--ac);border-radius:8px;padding:8px 12px;font-size:.88rem}'+
'.hm-s{background:var(--p2);border:1px solid var(--ln);border-radius:8px;padding:8px 12px;font-size:.88rem;display:grid;gap:4px}'+
'.hm-s div{display:flex;justify-content:space-between;gap:12px}.hm-s span:first-child{color:var(--mu)}.hm-s span:last-child{word-break:break-all;text-align:right}'+
'.hm-p{width:100%;margin-top:4px;cursor:pointer}.hm-row{display:flex;gap:8px}.hm-row>*{flex:1}'+
'.hm-opt{display:flex;justify-content:space-between;align-items:center;width:100%;padding:10px 12px;background:var(--p2);border:1px solid var(--ln);border-radius:8px;cursor:pointer;text-align:left}'+
'.hm-opt.on{border-color:var(--ac)}.hm-opt:hover{border-color:var(--mu)}'+
/* dropdown panel: bordered option cards. clickable = blue border, selected = gold border + tint; Add / Convert = green */
'.hb .hb-m{--hb-bd:rgba(79,156,249,.3);--hb-bdh:rgba(79,156,249,.65);width:min(288px,calc(100vw - 16px));padding:10px;border:3px solid #8fa9c9;border-radius:14px;box-shadow:none}'+
'.hb .hb-m>*+*{margin-top:8px}'+
'.hb .hb-m .hb-cur{grid-template-columns:minmax(0,1fr) auto;min-height:26px;margin:0;padding:0 2px;border:0;border-radius:0;font-size:.8rem}'+
'.hb-m .hb-cur .hb-x{height:22px;padding:0 9px;font-size:.7rem;letter-spacing:0;text-transform:none}'+
'.hb-m .hb-o,.hb-bg{border:1px solid var(--hb-bd);border-radius:10px;background:none;box-shadow:none;transition:border-color .15s,background .15s,box-shadow .15s}'+
'.hb-m .hb-o{grid-template-columns:minmax(0,1fr) auto;grid-template-areas:"l k" "a k";column-gap:8px;row-gap:2px;align-content:center;min-height:60px;padding:8px 10px}'+
'.hb-m .hb-o>span:nth-child(1){grid-area:l}.hb-m .hb-o>span:nth-child(2){grid-area:a}.hb-m .hb-o>.hb-k{grid-area:k;align-self:center;align-items:center;gap:6px}'+
'.hb-m .hb-o>span:first-child{color:var(--mu);font-size:.8rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.hb-m .hb-o>span:nth-child(2){padding-left:23px;font-size:1rem;font-weight:700;text-align:left;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'+
'.hb-bg{cursor:pointer}'+
'.hb[data-sel] .hb-m .hb-ol,.hb[data-sel] .hb-m .hb-od{background:none;box-shadow:none}'+
'.hb[data-sel] .hb-m .hb-ol:hover,.hb[data-sel] .hb-m .hb-od:hover,.hb[data-sel] .hb-bg:hover{border-color:var(--hb-bdh);background:rgba(79,156,249,.07)}'+
/* radio button before each balance label; filled = selected balance */
'.hb-m .hb-o>span:first-child::before{content:"";display:inline-block;vertical-align:-3px;box-sizing:border-box;width:15px;height:15px;margin-right:8px;border:2px solid var(--mu);border-radius:50%;transition:border-color .15s,background .15s}'+
'.hb[data-sel=live] .hb-ol>span:first-child::before,.hb[data-sel=demo] .hb-od>span:first-child::before,.hb[data-sel=bonus] .hb-ob>span:first-child::before{border-color:#3d8bf5;background:radial-gradient(circle,#3d8bf5 0 36%,transparent 40%)}'+
'.hb .hb-m .hb-bg .hb-ob{margin:0;border:0;border-radius:0;background:none;box-shadow:none}'+
'.hb-cv{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:38px;padding:0 10px;border-top:1px solid rgba(139,152,165,.28);font-size:.8rem;color:var(--mu)}'+
'.hb-cv b{margin-left:6px;font-weight:700;font-variant-numeric:tabular-nums;color:var(--tx)}'+
'.hb-m .hb-ob .hb-x,.hb-m .hb-cvb{height:22px;padding:0 10px;border:1px solid var(--up);border-radius:6px;background:var(--up);color:#fff;font-size:.7rem;font-weight:700;letter-spacing:.02em;text-transform:none;white-space:nowrap}'+
'.hb-m .hb-ob .hb-x:hover,.hb-m .hb-cvb:hover{border-color:var(--up);background:var(--up);filter:brightness(1.1)}'+
'.hb-m .hb-cvb[aria-disabled=true]{cursor:default}'+
'.hb-m .hb-ob .hb-gb{height:30px;padding:0;font-size:.92rem}'+
'.hb-m .hb-ob .hb-gb:not(:disabled){border-color:#f97316;background:#f97316}'+
'.hb-m .hb-ob .hb-gb:not(:disabled):hover{border-color:#f97316;background:#f97316;filter:brightness(1.1)}'+
'.hb-m .hb-i{width:24px;height:24px}'+
'.hb-rf{flex:none;width:24px;height:24px;padding:0;display:inline-flex;align-items:center;justify-content:center;background:none;border:1px solid var(--ln);border-radius:50%;color:var(--tx);cursor:pointer}.hb-rf svg{width:14px;height:14px}.hb-rf:hover{border-color:var(--mu);background:var(--p2)}'+
'.hb-m .hb-ob .hb-x:disabled{border-color:var(--ln);background:var(--p2);color:var(--mu);filter:none;opacity:1;cursor:not-allowed}'+
'@media (hover:none){.hb:not([open])>.hb-s:hover{border-color:var(--ln)}}';/* touch screens keep :hover after a tap: once the panel is closed the header balance button must lose its highlight border */
document.head.appendChild(st);

/* "Live value / Convert to Live" lives inside the Bonus row's own container (menu only, not in the header summary) */
(function(){
  var ob=q('.hb-ob',hb);if(!ob||!ob.parentNode)return;
  [['.hb-ol','Live Balance'],['.hb-ob','Bonus Balance'],['.hb-od','Demo Balance']].forEach(function(p){var r=q(p[0],hb),l=r&&q('span:first-child',r);if(l)l.textContent=p[1]});
  var gb=q('.hb-x',ob);if(gb){gb.classList.add('hb-gb');gb.textContent='Get $'+CONFIG.bonusDaily}
  var kd=q('.hb-k',q('.hb-od',hb)||hb);
  if(kd)kd.insertAdjacentHTML('afterbegin','<button type="button" class="hb-rf" aria-label="Refill demo balance" title="Refill demo balance"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/></svg></button>');
  var g=document.createElement('div');g.className='hb-bg';
  ob.parentNode.insertBefore(g,ob);g.appendChild(ob);
  g.insertAdjacentHTML('beforeend','<div class="hb-cv"><span>Live value:<b class="hb-cvv"></b></span><button type="button" class="hb-x hb-cvb" aria-disabled="true">Convert to Live</button></div>');
  g.addEventListener('click',function(e){var t=e.target;if(!t||!t.closest||ob.contains(t)||t.closest('button'))return;pick('bonus')});
})();

/* ==================== dialog helper ==================== */
var M=null;
function closeModal(){
  if(!M)return;
  document.removeEventListener('keydown',M.k,true);
  M.el.parentNode&&M.el.parentNode.removeChild(M.el);
  var f=M.from;M=null;
  if(f&&f.focus){try{f.focus()}catch(e){}}
}
function modal(title,html,mount){
  closeModal();closeMenu();
  var from=document.activeElement,ov=document.createElement('div');
  ov.className='hm-ov';
  ov.innerHTML='<div class="hm" role="dialog" aria-modal="true" aria-label="'+esc(title)+'"><div class="hm-h"><b>'+esc(title)+'</b><button type="button" class="hm-c" aria-label="Close">\u2715</button></div><div class="hm-b">'+html+'</div></div>';
  document.body.appendChild(ov);
  var k=function(e){if(e.key==='Escape'){e.stopPropagation();closeModal()}};
  document.addEventListener('keydown',k,true);
  M={el:ov,k:k,from:from};
  ov.addEventListener('mousedown',function(e){if(e.target===ov)closeModal()});
  q('.hm-c',ov).onclick=closeModal;
  var box=q('.hm',ov);
  if(mount)mount(box);
  var f=q('input,select',box);if(f){try{f.focus()}catch(e){}}
  return box;
}
function copy(t){
  function ok(){toast('Copied')}
  function fb(){var a=document.createElement('textarea');a.value=t;a.style.cssText='position:fixed;opacity:0';document.body.appendChild(a);a.select();try{document.execCommand('copy');ok()}catch(e){toast('Copy failed','r')}document.body.removeChild(a)}
  try{navigator.clipboard.writeText(t).then(ok,fb)}catch(e){fb()}
}

/* ==================== balance dropdown ==================== */
function pick(kind,id){
  if(kind==='bonus'){setMode('demo',true);return}
  if(kind==='trophy'){
    var T=window.Trophy;if(!T)return;
    var tv=T.view();id=id||(tv.shown&&tv.shown.joined?tv.shown.id:null);
    if(!id){toast('Join the tournament first to use its Trophy balance');return}
    setMode('demo',false,id);
    if(TR===id)T.show(id);
    return;
  }
  setMode(kind);
}
[['ol','live'],['ob','bonus'],['od','demo']].forEach(function(p){
  var r=q('.hb-'+p[0],hb);if(!r)return;
  r.tabIndex=0;r.setAttribute('role','button');r.classList.add('hb-pick');
  r.addEventListener('click',function(e){if(e.target.closest('button'))return;pick(p[1])});
  r.addEventListener('keydown',function(e){if((e.key==='Enter'||e.key===' ')&&e.target===r){e.preventDefault();pick(p[1])}});
});

/* ---- currency (display only) ---- */
function currencyModal(){
  var names={USD:'US Dollar ($)',USDT:'Tether (USDT)',BDT:'Bangladeshi Taka (\u09F3)'};
  var h='';Object.keys(CONFIG.rates).forEach(function(c){
    h+='<button type="button" class="hm-opt'+(c===CUR?' on':'')+'" data-c="'+c+'"><span>'+esc(names[c]||c)+'</span><span class="note">'+(c===CUR?'Selected':'1 USD = '+CONFIG.rates[c]+' '+c)+'</span></button>';
  });
  modal('Display currency',h+'<p class="note">Only changes how balances are shown in the header. Trading stays in USD.</p>',function(box){
    box.addEventListener('click',function(e){var b=e.target.closest('[data-c]');if(!b)return;CUR=b.dataset.c;LS.set('tradex_hdr_cur',CUR);render();closeModal()});
  });
}

/* ---- daily bonus: Get $100 (once per day per signed-in user) ---- */
function dayKey(){function z(x){return ('0'+x).slice(-2)}var d=new Date();return d.getFullYear()+'-'+z(d.getMonth()+1)+'-'+z(d.getDate())}
function uid(){var u=(typeof user!=='undefined'&&user)||null;if(!u)return null;return typeof u==='string'?u:(u.id||u.un||u.username||u.email||'user')}
function claimKey(){var u=uid();return u?'tradex_hdr_claim_'+u:null}
function claimedToday(){var k=claimKey();return !!k&&LS.get(k,'')===dayKey()}
function updClaim(){var b=q('.hb-gb',hb);if(!b)return;var c=claimedToday();if(b.disabled!==c)b.disabled=c;b.title=c?'Already claimed today. Come back tomorrow.':''}
function accountModal(){
  modal('Account required',
    '<div class="hm-w">To get the $'+CONFIG.bonusDaily+' bonus, you need to create an account first and log in.</div>'+
    '<div class="hm-row"><button type="button" class="btn o" id="ha_in">Log in</button><button type="button" class="btn" id="ha_up">Create account</button></div>',
    function(box){
      function to(k){closeModal();if(typeof go==='function')go('account');else location.hash='#account';setTimeout(function(){var t=document.querySelector('#at [data-k="'+k+'"]');if(t)t.click()},0)}
      q('#ha_in',box).onclick=function(){to('in')};
      q('#ha_up',box).onclick=function(){to('up')};
    });
}
function claimBonus(){
  if(claimedToday())return;
  if(!uid()){accountModal();return}
  var amt=CONFIG.bonusDaily,b=q('.hb-gb',hb);
  function fin(v){
    BONUS=r2(v);if(BON)bal=BONUS;LS.set('tradex_hdr_bonus',BONUS);LS.set(claimKey(),dayKey());render();updClaim();
    toast('Bonus added: '+fmt(amt),'g');
    if(typeof addN==='function'){try{addN('Account','Daily bonus claimed',fmt(amt)+' was added to your bonus balance.')}catch(e){}}
  }
  if(!CONFIG.api){fin((BON?bal:BONUS)+amt);return}
  if(b)b.disabled=true;
  try{
    fetch(CONFIG.api.replace(/\/$/,'')+'/bonus/claim',{method:'POST',credentials:'include',
      headers:{'Content-Type':'application/json','Idempotency-Key':'BG-'+dayKey()+'-'+uid()},body:JSON.stringify({amount:amt})
    }).then(function(r){if(!r.ok)throw new Error('HTTP '+r.status);return r.json().catch(function(){return {}})})
    .then(function(j){fin(typeof j.bonus==='number'?j.bonus:(BON?bal:BONUS)+amt)},function(){updClaim();toast('Could not reach the server. Bonus not added.','r')});
  }catch(e){updClaim();toast('Could not reach the server. Bonus not added.','r')}
}

/* ---- refill demo balance (round refresh button) ---- */
function refillDemo(){
  var d=offD()?DEMOBAL:bal;
  if(!(d<CONFIG.demoDefault)){toast('Demo balance is already full');return}
  if(offD())DEMOBAL=CONFIG.demoDefault;else bal=CONFIG.demoDefault;
  refreshBal();toast('Demo balance refilled to '+money(CONFIG.demoDefault),'g');
}

/* ---- edit demo balance ---- */
function demoModal(){
  modal('Edit demo balance',
    '<label for="hd_v">Virtual balance (USD)</label><input id="hd_v" type="number" inputmode="decimal" min="1" step="0.01" value="'+((offD()?DEMOBAL:+bal)||0)+'">'+
    '<p class="note">Demo money is virtual. Allowed range: $1 to '+money(CONFIG.demoMax)+'.</p><div class="hm-e" id="hd_e" role="alert"></div>'+
    '<div class="hm-row"><button type="button" class="btn o" id="hd_r">Reset to '+money(CONFIG.demoDefault)+'</button><button type="button" class="btn" id="hd_ok">Apply</button></div>',
    function(box){
      var inp=q('#hd_v',box),er=q('#hd_e',box);
      function set(v){if(offD())DEMOBAL=r2(v);else bal=r2(v);refreshBal();toast('Demo balance set to '+money(r2(v)),'g');closeModal()}
      q('#hd_ok',box).onclick=function(){var v=+inp.value;if(!(v>=1)||v>CONFIG.demoMax){er.textContent='Enter an amount from $1 to '+money(CONFIG.demoMax)+'.';return}set(v)};
      q('#hd_r',box).onclick=function(){set(CONFIG.demoDefault)};
      inp.onkeydown=function(e){if(e.key==='Enter'){e.preventDefault();q('#hd_ok',box).click()}};
    });
}

/* ---- convert Bonus -> Live ---- */
function convertBonus(){
  var B=BON?bal:BONUS;
  if(!(B>=CONFIG.bonusConvertMin)){toast('Bonus can be converted to Live once it reaches '+money(CONFIG.bonusConvertMin));return}
  if(BON&&typeof openT!=='undefined'&&openT.length){toast('Close open positions before converting','r');return}
  var c0=conv(B);if(!(c0>0))return;
  modal('Convert bonus to Live',
    '<div class="hm-s"><div><span>Bonus balance</span><span>'+fmt(B)+'</span></div><div><span>You receive (Live)</span><span>'+fmt(c0)+'</span></div></div>'+
    '<p class="note">Rate: '+money(CONFIG.bonusPer)+' bonus = '+money(1)+' Live. The whole bonus balance is converted and this cannot be undone.</p>'+
    '<div class="hm-e" id="hc_e" role="alert"></div>'+
    '<div class="hm-row"><button type="button" class="btn o" id="hc_n">Cancel</button><button type="button" class="btn" id="hc_y">Convert</button></div>',
    function(box){
      var er=q('#hc_e',box),go=q('#hc_y',box);
      q('#hc_n',box).onclick=closeModal;
      function fin(live,bonus){
        LIVE=r2(live);BONUS=r2(bonus);if(BON)bal=BONUS;LS.set('tradex_hdr_bonus',BONUS);refreshBal();
        toast('Converted '+fmt(c0)+' to your Live balance','g');
        if(typeof addN==='function'){try{addN('Account','Bonus converted',fmt(B)+' bonus was converted to '+fmt(c0)+' Live balance.')}catch(e){}}
        closeModal();
      }
      go.onclick=function(){
        er.textContent='';
        if((BON?bal:BONUS)!==B){er.textContent='Your bonus balance changed. Close this window and try again.';return}
        if(BON&&typeof openT!=='undefined'&&openT.length){er.textContent='Close open positions first.';return}
        if(!CONFIG.api){fin(LIVE+c0,0);return}
        go.disabled=true;
        try{
          fetch(CONFIG.api.replace(/\/$/,'')+'/bonus/convert',{method:'POST',credentials:'include',
            headers:{'Content-Type':'application/json','Idempotency-Key':'BC-'+Date.now().toString(36)+Math.floor(Math.random()*900+100)},
            body:JSON.stringify({amount:B})
          }).then(function(r){if(!r.ok)throw new Error('HTTP '+r.status);return r.json().catch(function(){return {}})})
          .then(function(j){fin(typeof j.live==='number'?j.live:LIVE+c0,typeof j.bonus==='number'?j.bonus:0)},function(){go.disabled=false;er.textContent='Could not reach the payment server. Nothing was converted.'});
        }catch(e){go.disabled=false;er.textContent='Could not reach the payment server. Nothing was converted.'}
      };
    });
}

/* ==================== Binance deposit / withdraw ==================== */
var NET={
  pay:  {name:'Binance Pay',      addr:/^\d{6,15}$/,                   tx:/^[A-Za-z0-9\-]{6,64}$/,  addrHint:'Binance Pay ID / UID (digits only, 6-15)', txLabel:'Binance Pay Order ID', txHint:'Order ID from the Binance Pay receipt (6-64 letters/digits)'},
  trc20:{name:'USDT \u00B7 TRC20',addr:/^T[1-9A-HJ-NP-Za-km-z]{33}$/,tx:/^[0-9a-fA-F]{64}$/,      addrHint:'TRC20 address (starts with T, 34 characters)', txLabel:'Transaction hash (TXID)', txHint:'64-character hex TXID'},
  bep20:{name:'USDT \u00B7 BEP20',addr:/^0x[0-9a-fA-F]{40}$/,         tx:/^0x[0-9a-fA-F]{64}$/,    addrHint:'BEP20 address (starts with 0x, 42 characters)', txLabel:'Transaction hash (TXID)', txHint:'TXID starting with 0x (66 characters)'}
};

/* one place that records a request and (optionally) talks to your server */
function send(rec,btn,done){
  rec.id=(rec.type==='Deposit'?'DP-':'WD-')+Date.now().toString(36).toUpperCase()+Math.floor(Math.random()*900+100);
  rec.status='Pending';rec.ts=Date.now();
  var t0=btn.textContent;btn.disabled=true;btn.textContent='Please wait\u2026';
  function ok(srv){
    if(srv&&srv.id)rec.id=String(srv.id);
    if(srv&&srv.status)rec.status=String(srv.status);
    REQ.unshift(rec);if(REQ.length>50)REQ.length=50;LS.set(KEY,REQ);
    try{document.dispatchEvent(new CustomEvent('tradex:payment',{detail:rec}))}catch(e){}
    if(typeof addN==='function'){try{addN('Account',rec.type+' request submitted',rec.id+' \u00B7 '+rec.amount+' USDT via '+NET[rec.net].name+' \u00B7 '+rec.status)}catch(e){}}
    done(rec,srv);
  }
  function fail(m){btn.disabled=false;btn.textContent=t0;done(null,m)}
  if(!CONFIG.api){ok(null);return}
  var fetched=false;
  try{
    fetch(CONFIG.api.replace(/\/$/,'')+(rec.type==='Deposit'?'/deposits':'/withdrawals'),{
      method:'POST',credentials:'include',
      headers:{'Content-Type':'application/json','Idempotency-Key':rec.id},
      body:JSON.stringify(rec)
    }).then(function(r){
      if(!r.ok)throw new Error('HTTP '+r.status);
      return r.json().catch(function(){return {}});
    }).then(function(j){fetched=true;ok(j)},function(){fail('Could not reach the payment server. Nothing was submitted.')});
  }catch(e){if(!fetched)fail('Could not reach the payment server. Nothing was submitted.')}
}

function doneView(box,rec,title,extra){
  q('.hm-b',box).innerHTML=
    '<div class="hm-s"><div><span>Request</span><span>'+esc(rec.id)+'</span></div><div><span>Type</span><span>'+esc(rec.type)+'</span></div>'+
    '<div><span>Amount</span><span>'+rec.amount+' USDT</span></div><div><span>Method</span><span>'+esc(NET[rec.net].name)+'</span></div>'+
    '<div><span>Status</span><span>'+esc(rec.status)+'</span></div></div>'+
    '<p class="note">'+extra+'</p><button type="button" class="btn hm-p" id="hd_x">Close</button>';
  q('#hd_x',box).onclick=closeModal;
  try{q('#hd_x',box).focus()}catch(e){}
  var h=q('.hm-h b',box);if(h)h.textContent=title;
}
var NOSRV='No payment server is connected, so this is only recorded on this device as Pending. No money has moved and your balance is unchanged.';

/* ---- Deposit ---- */
function depositModal(){
  /* a receiving ID / address counts only when it has the right format */
  var real={pay:B.payId,trc20:B.trc20,bep20:B.bep20},opts=['pay','trc20','bep20'].filter(function(n){return NET[n].addr.test(real[n]||'')});
  var test=!opts.length;   /* nothing filled in yet: TEST mode with sample values that no wallet accepts */
  if(test){
    try{console.warn('header.js: set CONFIG.binance (payId / trc20 / bep20) to leave test mode')}catch(e){}
    opts=['pay','trc20','bep20'];real={pay:'TEST-PAY-ID',trc20:'TEST-TRC20-ADDRESS',bep20:'TEST-BEP20-ADDRESS'};
  }
  var TQR='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="184" height="184"><rect x="2" y="2" width="180" height="180" fill="#fff" stroke="#888" stroke-width="3" stroke-dasharray="8 6"/><text x="92" y="88" text-anchor="middle" font-family="Arial" font-size="26" font-weight="700" fill="#333">TEST QR</text><text x="92" y="114" text-anchor="middle" font-family="Arial" font-size="13" fill="#666">not scannable</text></svg>');
  var o='';opts.forEach(function(n){o+='<option value="'+n+'">'+esc(NET[n].name)+'</option>'});
  modal('Deposit with Binance',
    (test?'<div class="hm-w">Test mode: these are sample details. Do not send money.</div>':CONFIG.api?'':'<div class="hm-w">Automatic confirmation is not connected yet. Please do not send money: it will not be credited to your balance.</div>')+
    '<label for="hd_m">Method</label><select id="hd_m">'+o+'</select>'+
    '<label id="hd_l">Send to</label><div class="hm-addr"><code id="hd_a"></code><button type="button" class="btn o s" id="hd_cp">Copy</button></div>'+
    '<div id="hd_qr" style="text-align:center" hidden><img alt="Deposit QR code" style="width:200px;max-width:100%;background:#fff;padding:8px;border-radius:8px"><div class="note">Scan with the Binance app</div></div>'+
    '<div class="note" id="hd_n"></div>'+
    '<label for="hd_amt">Amount sent (USDT)</label><input id="hd_amt" type="number" inputmode="decimal" min="'+CONFIG.minDeposit+'" step="0.01" placeholder="Min '+CONFIG.minDeposit+'">'+
    '<label for="hd_ref" id="hd_rl"></label><input id="hd_ref" autocomplete="off" spellcheck="false">'+
    '<div class="hm-e" id="hd_e" role="alert"></div>'+
    '<button type="button" class="btn hm-p" id="hd_go">I have paid \u2013 submit</button>'+
    '<p class="note">Send the exact amount first, then paste the reference here. A deposit is credited to your Live balance only after it is confirmed.</p>',
    function(box){
      var sel=q('#hd_m',box),addr=q('#hd_a',box),ref=q('#hd_ref',box),amt=q('#hd_amt',box),er=q('#hd_e',box),go=q('#hd_go',box);
      function dest(n){return real[n]||''}
      function upd(){
        var n=sel.value;
        q('#hd_l',box).textContent=n==='pay'?'Binance Pay ID':'Deposit address ('+NET[n].name+')';
        addr.textContent=dest(n);
        var qb=q('#hd_qr',box),im=q('img',qb),src=test?TQR:(B.qr&&B.qr[n])||'';qb.hidden=!src;
        im.onerror=function(){qb.hidden=true};if(src)im.src=src;else im.removeAttribute('src');
        q('#hd_n',box).textContent=n==='pay'?(B.payName?'Account name: '+B.payName+'. ':'')+'Open Binance \u2192 Pay \u2192 Send, and enter this Pay ID.':'Send only USDT on the '+NET[n].name.split('\u00B7')[1].trim()+' network to this address. Other coins or networks are lost.';
        q('#hd_rl',box).textContent=NET[n].txLabel;ref.placeholder=NET[n].txHint;er.textContent='';
      }
      sel.onchange=upd;upd();
      q('#hd_cp',box).onclick=function(){copy(dest(sel.value))};
      go.onclick=function(){
        var n=sel.value,a=+amt.value,r=ref.value.trim();er.textContent='';
        if(!(a>=CONFIG.minDeposit)){er.textContent='Minimum deposit is '+CONFIG.minDeposit+' USDT.';return}
        if(a>CONFIG.maxDeposit){er.textContent='Maximum deposit is '+CONFIG.maxDeposit+' USDT.';return}
        if(!NET[n].tx.test(r)){er.textContent='Invalid reference. Expected: '+NET[n].txHint+'.';return}
        if(REQ.some(function(x){return x.type==='Deposit'&&x.ref===r})){er.textContent='This reference was already submitted.';return}
        send({type:'Deposit',net:n,amount:r2(a),ref:r,to:dest(n)},go,function(rec,srv){
          if(!rec){er.textContent=srv;return}
          if(srv&&typeof srv.live==='number'){LIVE=srv.live;render()}
          doneView(box,rec,'Deposit submitted',CONFIG.api?'We will credit your Live balance once the payment is confirmed.':NOSRV);
        });
      };
    });
}

/* ---- "not enough Live balance" popup with a Deposit button (used by Trophy.js before an entry fee is taken) ---- */
function needDeposit(text){
  modal('Insufficient Live balance',
    '<div class="hm-w">'+esc(text)+'</div>'+
    '<div class="hm-row"><button type="button" class="btn o" id="nd_c">Cancel</button><button type="button" class="btn" id="nd_d">Deposit</button></div>',
    function(box){
      q('#nd_c',box).onclick=closeModal;
      q('#nd_d',box).onclick=function(){closeModal();depositModal()};
    });
}

/* ---- Withdraw ---- */
function withdrawModal(){
  var o='';['pay','trc20','bep20'].forEach(function(n){o+='<option value="'+n+'">'+esc(NET[n].name)+'</option>'});
  var fee=+CONFIG.withdrawFee||0;
  modal('Withdraw with Binance',
    '<div class="hm-s"><div><span>Withdrawable (Live balance)</span><span id="hw_av"></span></div></div>'+
    '<p class="note" style="margin:0">Only the Live balance can be withdrawn. Demo and bonus money cannot.</p>'+
    '<label for="hw_m">Method</label><select id="hw_m">'+o+'</select>'+
    '<label for="hw_to" id="hw_tl"></label><input id="hw_to" autocomplete="off" spellcheck="false">'+
    '<label for="hw_amt">Amount (USDT)</label><div class="hm-row"><input id="hw_amt" type="number" inputmode="decimal" min="'+CONFIG.minWithdraw+'" step="0.01" placeholder="Min '+CONFIG.minWithdraw+'"><button type="button" class="btn o s" id="hw_max" style="flex:none">Max</button></div>'+
    '<div class="note" id="hw_net"></div><div class="hm-e" id="hw_e" role="alert"></div>'+
    '<button type="button" class="btn hm-p" id="hw_go">Review withdrawal</button>',
    function(box){
      var sel=q('#hw_m',box),to=q('#hw_to',box),amt=q('#hw_amt',box),er=q('#hw_e',box),go=q('#hw_go',box),step=1;
      function av(){q('#hw_av',box).textContent=r2(LIVE)+' USDT'}
      function reset(){step=1;go.textContent='Review withdrawal';er.textContent='';
        var a=+amt.value;q('#hw_net',box).textContent=a>0?(fee?'Fee: '+fee+' USDT \u00B7 ':'')+'You receive: '+(a-fee>0?r2(a-fee):0)+' USDT':(fee?'Fee: '+fee+' USDT per withdrawal.':'')}
      function upd(){var n=sel.value;q('#hw_tl',box).textContent=n==='pay'?'Binance Pay ID / UID':'Wallet address ('+NET[n].name+')';to.placeholder=NET[n].addrHint;reset()}
      sel.onchange=upd;to.oninput=reset;amt.oninput=reset;av();upd();
      q('#hw_max',box).onclick=function(){amt.value=Math.max(0,Math.min(LIVE,CONFIG.maxWithdraw));reset()};
      go.onclick=function(){
        var n=sel.value,a=+amt.value,t=to.value.trim();er.textContent='';
        if(LIVE<CONFIG.minWithdraw){er.textContent='Insufficient Live balance. Minimum withdrawal is '+CONFIG.minWithdraw+' USDT.';return}
        if(!NET[n].addr.test(t)){er.textContent='Invalid destination. Expected: '+NET[n].addrHint+'.';return}
        if(!(a>=CONFIG.minWithdraw)){er.textContent='Minimum withdrawal is '+CONFIG.minWithdraw+' USDT.';return}
        if(a>CONFIG.maxWithdraw){er.textContent='Maximum withdrawal is '+CONFIG.maxWithdraw+' USDT.';return}
        if(a>LIVE){er.textContent='Amount is more than your Live balance.';return}
        if(!(a-fee>0)){er.textContent='Amount must be higher than the fee ('+fee+' USDT).';return}
        if(step===1){
          step=2;go.textContent='Confirm withdrawal';
          q('#hw_net',box).textContent='Check carefully: '+r2(a-fee)+' USDT will be sent to '+t+' ('+NET[n].name+'). Transfers cannot be reversed.';
          return;
        }
        send({type:'Withdrawal',net:n,amount:r2(a),fee:fee,to:t},go,function(rec,srv){
          if(!rec){er.textContent=srv;step=1;go.textContent='Review withdrawal';return}
          LIVE=(srv&&typeof srv.live==='number')?srv.live:r2(LIVE-a);render();
          doneView(box,rec,'Withdrawal submitted',CONFIG.api?'Your withdrawal is being processed. The amount is held until it completes.':NOSRV);
        });
      };
    });
}

/* ==================== wire the header buttons ==================== */
function on(sel,fn){var b=q(sel);if(b)b.addEventListener('click',function(e){e.preventDefault();fn()})}
on('.hb-cur .hb-x',currencyModal);
on('.hb-ob .hb-x',claimBonus);
on('.hb-rf',refillDemo);
on('.hb-i',demoModal);
on('.hb-dp',depositModal);
on('.hb-w',withdrawModal);
on('.hb-cvb',convertBonus);
/* Get $100 button: same width as the Convert to Live button (measured when the panel opens) */
function syncGb(){var g=q('.hb-gb',hb),c=q('.hb-cvb',hb);if(!g||!c||!hb.open)return;var w=c.getBoundingClientRect().width;if(w>0)g.style.width=w+'px'}
hb.addEventListener('toggle',syncGb);

/* ==================== small public API (for your server code / wallet.js) ==================== */
window.TradeXHeader={
  setLive:function(n){LIVE=r2(+n||0);render()},
  getLive:function(){return LIVE},
  setBonus:function(n){BONUS=r2(+n||0);if(BON)bal=BONUS;LS.set('tradex_hdr_bonus',BONUS);render()},
  requests:function(){return REQ.slice()},
  refresh:render,
  fmt:fmt,                                                                                                     /* amount in the selected display currency (read by Trophy.js) */
  needDeposit:needDeposit,                                                                                     /* popup: not enough Live balance, with a Deposit button */
  selected:function(){return BON?{src:'bonus'}:TR?{src:'trophy',id:TR}:{src:mode==='demo'?'demo':'live'}},   /* which balance trades use now (read by Trophy.js) */
  reload:function(){if(TR&&window.Trophy){bal=Trophy.getBal(TR);refreshBal()}},                                /* Trophy.js changed the selected session's balance (re-entry) */
  demo:function(){return offD()?DEMOBAL:bal},                                                                  /* demo money, whichever balance is selected (storage.js) */
  restore:function(w,tid,demo){mode=w==='live'?'live':'demo';$('mode').value=mode;BON=w==='bonus';TR=w==='trophy'?tid:null;DEMOBAL=demo;bal=BON?BONUS:TR?(window.Trophy?Trophy.getBal(TR):0):demo;refreshBal()},
  pick:pick,closeMenu:closeMenu,                                                                               /* used by the Trophy Balance row in Trophy.js */
  config:CONFIG
};

/* optional: load the real live balance from your server */
if(CONFIG.api){
  try{fetch(CONFIG.api.replace(/\/$/,'')+'/balance',{credentials:'include'}).then(function(r){return r.ok?r.json():null}).then(function(j){
    if(j){if(typeof j.live==='number')LIVE=j.live;if(typeof j.bonus==='number'){BONUS=j.bonus;LS.set('tradex_hdr_bonus',BONUS)}render()}}).catch(function(){})}catch(e){}
}

/* ==================== trading amount / payout line (bottom of the order panel) ==================== */
/* percent stake in the Bonus balance: a % of a small bonus balance can fall under the $1 minimum (e.g. 1% of $99), which blocked the entry; it is raised to the $1 minimum instead (needs at least $1 in the balance) */
if(typeof window.amNow==='function'){var amNow0=window.amNow;window.amNow=function(){var a=amNow0.apply(this,arguments);if((BON||TR)&&typeof AM!=='undefined'&&AM.m==='pct'&&a<1&&bal>=1)a=1;return a}}
/* stake shown in the payout line: read-only copy of the amount logic (does not commit or rewrite the amount box) */
function stakeNow(){
  var i=$('amt'),v=i?parseFloat(i.value):NaN,pct=(typeof AM!=='undefined'&&AM.m==='pct'),a;
  if(!isFinite(v)||v<1)v=1;if(pct&&v>100)v=100;
  a=pct?r2(bal*v/100):r2(v);if(pct&&(BON||TR)&&a<1&&bal>=1)a=1;return a;
}
/* payout line: middle = payout % of the selected asset, right = total return if the position wins (stake + stake x payout %). Follows asset, amount, $/% mode and balance. */
function syncPay(){
  var p=$('pyp'),v=$('pyv');if(!p||!v||typeof cur==='undefined'||!cur||typeof cur.pay!=='number')return;
  var t=Math.round(cur.pay*100)+'%',m=money(r2(stakeNow()*(1+cur.pay)));
  if(p.textContent!==t)p.textContent=t;if(v.textContent!==m)v.textContent=m;
}
setInterval(syncPay,150);syncPay();setInterval(updClaim,1000);

render();
})();
