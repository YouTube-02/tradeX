/*#=============================================================
   settings.js  -  SETTINGS PAGE (UI, styles, logic and storage: everything is in this one file)
   Load order in the HTML:  ... profile.js  ->  settings.js  ->  init.js
   (add   <script src="settings.js"></script>   right before init.js. No other HTML change is needed.)

   What this file does
   - Builds the page  <section id="v-settings">  inside <main class="wrap">  (route  #settings).
   - Opens from the bottom-nav "Settings" item (which showed "Not available in this demo") and from a new
     "Settings" link in the top nav.
   - Injects its own CSS (every class starts with  sx-).
   - Keeps all choices in localStorage  'tradex_settings_v1'  (this browser only) and applies them at start-up.

   Groups: Trading, Chart, Display, Sound and notifications, Risk controls, Account and data.

   Hooks into the other files (nothing in them is edited; this file wraps the globals at load time):
     open_()    wrapped: trade confirmation, stake / open-position / daily-loss / cool-off limits, sound
     resMsg()   wrapped: win / loss sound + vibration
     resMsg0()  wrapped: result box on the chart or a toast
     route()    wrapped: refreshes the page controls whenever #settings is shown
   Globals read:  EX, CT, TZ, TZL, cur, mode, trades, openT, acct
   Globals used:  $, esc, money, r2, cd, clk, toast, addN, go, amNow, renderTZ, renderBox, tzName, rowsAll
   Header button clicked from here (header.js owns it):  .hb-cur .hb-x (currency)
=============================================================#*/
(function(){
'use strict';

var KEY='tradex_settings_v1';
function q(s,r){return (r||document).querySelector(s)}
function qa(s,r){return Array.prototype.slice.call((r||document).querySelectorAll(s))}
function LSget(k){try{var v=localStorage.getItem(k);return v===null?null:JSON.parse(v)}catch(e){return null}}
function LSset(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}
function num(x){return typeof x==='number'&&isFinite(x)}

/* ==================== defaults ==================== */
var D={
  /* trading */
  confirm:false,maxStake:0,maxOpen:0,
  /* chart */
  chartType:'c',candle:'default',ohlc:true,chartResult:true,
  /* display */
  theme:'system',fontSize:'m',reduceMotion:false,
  /* sound and notifications */
  sound:true,soundOpen:false,soundWin:true,soundLoss:true,volume:60,vibrate:false,
  /* risk */
  dailyLoss:0,lossStreak:0,coolMin:5,reminderMin:0
};

var PAL={
  'default':{n:'Default',c:['#26c281','#ef4f5f'],v:null},
  'tv':{n:'Teal / Red',c:['#089981','#f23645'],v:['#089981','#f23645']},
  'cb':{n:'Blue / Orange',c:['#3b82f6','#f59e0b'],v:['#3b82f6','#f59e0b']},
  'rev':{n:'Red up / Green down',c:['#ef4f5f','#26c281'],v:['#ef4f5f','#26c281']}
};

/* ==================== page definition (one row = one setting) ==================== */
var IC={
  trading:'<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/></svg>',
  chart:'<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 20V11M12 20V4M19 20v-6"/></svg>',
  display:'<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/></svg>',
  sound:'<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 8a6 6 0 0112 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10 21a2 2 0 004 0"/></svg>',
  risk:'<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/></svg>',
  account:'<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/></svg>',
  ok:'<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>'
};
var G=[
{id:'trading',title:'Trading',ic:'trading',sub:'',items:[
  {k:'confirm',t:'tog',l:'Confirm every trade',d:'Review a summary and confirm before an Up or Down trade is placed. Helps prevent accidental taps.'},
  {k:'maxStake',t:'num',l:'Maximum amount per trade',d:'Trades above this amount are blocked. Set 0 for no limit.',min:0,max:1000000,step:1,u:'$'},
  {k:'maxOpen',t:'num',l:'Maximum open positions',d:'No new trade can be placed while this many positions are open. Set 0 for no limit.',min:0,max:1000,step:1},
  {k:'candle',t:'pal',l:'Up / down colors',d:'Applies to candles, the price line and the Up / Down buttons. Choose the pair that is easiest for you to tell apart.'},
  {k:'ohlc',t:'tog',l:'Show candle details',d:'Display the Open, High, Low and Close values when you point at a candle.'},
  {k:'chartResult',t:'tog',l:'Show win / loss box on the chart',d:'Turn off to receive a pop-up message instead.'},
  {id:'h_fb',t:'hd',l:'Feedback'},
  {k:'vibrate',t:'tog',l:'Vibration',d:'On supported phones: a short buzz when a trade opens and when it closes.'},
  {id:'a_help',t:'btn',l:'Help',d:'Open the FAQ and legal pages.',b:[['help','Open Help']]}
]},
{id:'display',title:'Display',ic:'display',sub:'Theme, text size, motion, time zone and currency.',items:[
  {id:'h_ap',t:'hd',l:'Appearance'},
  {k:'theme',t:'seg',l:'Theme',d:'System follows your device setting.',o:[['system','System'],['dark','Dark'],['light','Light']]},
  {k:'fontSize',t:'seg',l:'Text size',d:'Scales the text across the whole app.',o:[['s','Small'],['m','Medium'],['l','Large']]},
  {k:'reduceMotion',t:'tog',l:'Reduce animations',d:'Turns off fades and slides in the interface.'},
  {id:'h_rg',t:'hd',l:'Region'},
  {k:'tz',t:'tz',l:'Time zone',d:'Used for the chart axis, history and time-based expirations. Trade timers are not affected.'},
  {id:'cur',t:'cur',l:'Display currency',d:'Only changes how balances are shown. Trading stays in USD.'}
]},
{id:'sound',title:'Sound and notifications',ic:'sound',sub:'Sound effects, vibration and the notifications you receive.',items:[
  {id:'h_sd',t:'hd',l:'Sound effects'},
  {k:'sound',t:'tog',l:'Sounds',d:'Master switch for every sound below.'},
  {k:'soundOpen',t:'tog',l:'Sound when a trade opens',d:'A short click.'},
  {k:'soundWin',t:'tog',l:'Sound on a win',d:'A rising tone.'},
  {k:'soundLoss',t:'tog',l:'Sound on a loss',d:'A falling tone.'},
  {k:'volume',t:'rng',l:'Volume',d:'Loudness of all sound effects.',min:0,max:100,step:5},
  {id:'test',t:'btn',l:'Test sounds',d:'Plays at the volume above, even when sounds are off.',b:[['testOpen','Open'],['testWin','Win'],['testLoss','Loss']]},
  {id:'h_nt',t:'hd',l:'Notification types'},
  {k:'pf:Account',t:'pref',p:'Account',l:'Account notifications',d:'Sign in to change.'},
  {k:'pf:Security',t:'pref',p:'Security',l:'Security notifications',d:'Sign in to change.'},
  {k:'pf:Activity',t:'pref',p:'Activity',l:'Trade activity notifications',d:'Sign in to change.'}
]},
{id:'risk',title:'Risk controls',ic:'risk',sub:'Limits that help you stay in control of your trading.',items:[
  {id:'h_ls',t:'hd',l:'Loss protection'},
  {k:'dailyLoss',t:'num',l:'Daily loss limit',d:'Trading pauses for the rest of the day once today\u2019s net loss reaches this amount. Set 0 to turn off.',min:0,max:1000000,step:1,u:'$'},
  {k:'lossStreak',t:'num',l:'Cool-off after losses in a row',d:'Pause trading after this many losing trades in a row. Set 0 to turn off.',min:0,max:50,step:1,u:'losses'},
  {k:'coolMin',t:'num',l:'Cool-off length',d:'How long the pause lasts.',min:1,max:1440,step:1,u:'min'},
  {id:'h_ht',t:'hd',l:'Healthy trading'},
  {k:'reminderMin',t:'num',l:'Break reminder',d:'Get a reminder after this many minutes of trading, repeated at the same interval. Set 0 to turn off.',min:0,max:1440,step:5,u:'min'}
]},
{id:'account',title:'Account and data',ic:'account',sub:'Shortcuts, resetting and data stored in this browser.',items:[
  {id:'h_dz',t:'hd',l:'Reset and data'},
  {id:'a4',t:'btn',l:'Reset settings',d:'Put every setting on this page back to its default.',b:[['reset','Reset settings']]},
  {id:'a5',t:'btn',l:'Clear saved data',d:'Removes everything TradeX keeps in this browser: settings, favorites, bonus, tournament entries and time zone.',b:[['clear','Clear data','sx-danger']]}
]}
];
var IT={};G.forEach(function(g){g.items.forEach(function(it){IT[it.k||it.id]=it})});

/* ==================== state: load, validate, save ==================== */
function clean(o){var r={};Object.keys(D).forEach(function(k){var v=o&&o[k],d=D[k],it=IT[k];
  if(typeof v!==typeof d){r[k]=d;return}
  if(it&&it.o&&!it.o.some(function(x){return String(x[0])===String(v)})){r[k]=d;return}
  if(typeof d==='number'){if(!num(v)){r[k]=d;return}if(it&&it.min!=null)v=Math.max(it.min,v);if(it&&it.max!=null)v=Math.min(it.max,v)}
  r[k]=v});return r}
var S=clean(LSget(KEY));
function save(){LSset(KEY,S)}

/* ==================== styles (all classes start with sx-) ==================== */
var css=document.createElement('style');
css.textContent=[
/* forced light theme (the app's own CSS only has light via the system setting) */
':root[data-theme="light"]{--bg:#eef1f5;--p:#fff;--p2:#f3f5f8;--ln:#d9dee5;--tx:#18212b;--mu:#5d6b79;--up:#12915f;--dn:#d93a4a;--ac:#b7791f;color-scheme:light}',
'html[data-fs="s"]{font-size:14.4px}html[data-fs="s"] body{font-size:12.6px}',
'html[data-fs="l"]{font-size:18.4px}html[data-fs="l"] body{font-size:16.1px}',
'html[data-rm="1"] *,html[data-rm="1"] *:before,html[data-rm="1"] *:after{animation-duration:.001ms!important;animation-iteration-count:1!important;transition-duration:.001ms!important;scroll-behavior:auto!important}',
'html[data-ohlc="0"] #ohlc{display:none}',
/* ===== page frame (Arial everywhere on this page) ===== */
'.sx-wrap,.sx-ov{font-family:Arial,Helvetica,sans-serif}.sx-wrap *,.sx-ov *{font-family:inherit;box-sizing:border-box}',
'.sx-wrap{max-width:760px;margin:0 auto;padding:4px 0 28px;color:var(--tx)}',
'.sx-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:6px 0 16px}',
'.sx-head h2{margin:0;font-size:1.6rem;font-weight:700;letter-spacing:-.01em;line-height:1.2}',
'.sx-saved{display:inline-flex;align-items:center;gap:6px;flex:none;padding:6px 12px;border:1px solid var(--up);border-radius:999px;font-size:.78rem;font-weight:700;color:var(--up);opacity:0;transform:translateY(2px);transition:opacity .2s,transform .2s}',
'.sx-saved svg{width:14px;height:14px;fill:none;stroke:currentColor;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}',
'.sx-saved.on{opacity:1;transform:none}',
'.sx-body{display:block}',
'.sx-main{display:grid;gap:18px;min-width:0}',
/* ===== side navigation ===== */
/* ===== cards ===== */
'.sx-g{background:var(--p);border:1px solid var(--ln);border-radius:14px;overflow:hidden}',
'.sx-gh{display:flex;align-items:center;gap:12px;padding:14px 18px;border-bottom:1px solid var(--ln)}',
'.sx-gi{flex:none;width:34px;height:34px;display:flex;align-items:center;justify-content:center;border:1px solid var(--ln);border-radius:10px;background:var(--p2);color:var(--ac)}',
'.sx-gi svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}',
'.sx-gh h3{margin:0;padding:0;font-size:1.05rem;font-weight:700;line-height:1.25;color:var(--tx)}',
'.sx-sh{padding:18px 18px 6px;border-top:1px solid var(--ln);font-size:.7rem;font-weight:700;letter-spacing:.09em;text-transform:uppercase;color:var(--mu)}',
'.sx-rows>.sx-sh:first-child{border-top:0;padding-top:14px}',
'.sx-r{display:flex;align-items:center;justify-content:space-between;gap:18px;min-height:54px;padding:8px 18px}',
'.sx-r+.sx-r{border-top:1px solid var(--ln)}',
'.sx-t{min-width:0;flex:1}.sx-t b{display:block;font-size:.92rem;font-weight:700;line-height:1.3;color:var(--tx)}',
'.sx-t .note{display:block;margin-top:3px;font-size:.8rem;line-height:1.45;color:var(--mu)}',
'.sx-off .sx-t{opacity:.55}',
'.sx-c{flex:none;display:flex;align-items:center;gap:8px;flex-wrap:wrap;justify-content:flex-end}',
/* ===== controls ===== */
'.sx-c select{width:240px;max-width:100%;height:38px;padding:0 10px;border:1px solid var(--ln);border-radius:8px;background-color:var(--p2);color:var(--tx);font-size:.88rem;cursor:pointer}',
'.sx-c select:focus-visible,.sx-ig:focus-within{outline:2px solid var(--ac);outline-offset:1px}',
'.sx-c select:disabled{opacity:.5;cursor:not-allowed}',
'.sx-ig{display:inline-flex;align-items:stretch;width:150px;height:38px;border:1px solid var(--ln);border-radius:8px;background:var(--p2);overflow:hidden}',
'.sx-ig input[type=number]{flex:1;width:auto;min-width:0;height:100%;margin:0;padding:0 12px;border:0;border-radius:0;background:transparent;box-shadow:none;color:var(--tx);font-size:.9rem;font-weight:700;text-align:right;outline:0;-moz-appearance:textfield}',
'.sx-ig em{display:flex;align-items:center;justify-content:center;min-width:56px;padding:0 8px;border-left:1px solid var(--ln);background:var(--p);font-style:normal;font-size:.76rem;font-weight:700;color:var(--mu)}',
'.sx-chip{display:inline-flex;align-items:center;height:30px;padding:0 12px;border:1px solid var(--ln);border-radius:999px;background:var(--p2);font-size:.82rem;font-weight:700;color:var(--tx)}',
/* switch */
'.sx-sw{position:relative;display:inline-block;width:46px;height:26px;flex:none}',
'.sx-sw input{position:absolute;inset:0;width:100%;height:100%;margin:0;padding:0;border:0;opacity:0;cursor:pointer;z-index:1}',
'.sx-sw i{position:absolute;inset:0;background:var(--p2);border:1px solid var(--ln);border-radius:13px;transition:background .15s,border-color .15s}',
'.sx-sw i:after{content:"";position:absolute;top:3px;left:3px;width:18px;height:18px;border-radius:50%;background:var(--mu);transition:transform .15s,background .15s}',
'.sx-sw input:checked+i{background:var(--ac);border-color:var(--ac)}',
'.sx-sw input:checked+i:after{transform:translateX(20px);background:#fff}',
'.sx-sw input:focus-visible+i{outline:2px solid var(--ac);outline-offset:2px}',
'.sx-sw input:disabled{cursor:not-allowed}.sx-sw input:disabled+i{opacity:.5}',
/* slider */
'.sx-c input[type=range]{-webkit-appearance:none;appearance:none;--f:50%;width:160px;height:22px;margin:0;padding:0;border:0;background:transparent;cursor:pointer}',
'.sx-c input[type=range]::-webkit-slider-runnable-track{height:6px;border-radius:3px;background:linear-gradient(90deg,var(--ac) var(--f),var(--ln) var(--f))}',
'.sx-c input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:18px;height:18px;margin-top:-6px;border:2px solid var(--ac);border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.35)}',
'.sx-c input[type=range]::-moz-range-track{height:6px;border-radius:3px;background:var(--ln)}',
'.sx-c input[type=range]::-moz-range-progress{height:6px;border-radius:3px;background:var(--ac)}',
'.sx-c input[type=range]::-moz-range-thumb{width:14px;height:14px;border:2px solid var(--ac);border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.35)}',
'.sx-c input[type=range]:focus-visible{outline:2px solid var(--ac);outline-offset:3px;border-radius:4px}',
'.sx-c input[type=range]:disabled{opacity:.5;cursor:not-allowed}',
'.sx-c .sx-vo{min-width:3.4em;padding:5px 8px;border:1px solid var(--ln);border-radius:6px;background:var(--p2);font-size:.8rem;font-weight:700;text-align:center;color:var(--tx)}',
/* segmented control and color pairs */
'.sx-seg{display:flex;width:240px;gap:2px;padding:3px;border:1px solid var(--ln);border-radius:10px;background:var(--p2)}',
'.sx-seg button{flex:1;display:inline-flex;align-items:center;justify-content:center;gap:8px;height:30px;margin:0;padding:0 8px;border:0;border-radius:7px;background:none;color:var(--mu);font-size:.84rem;font-weight:700;cursor:pointer;transition:background .15s,color .15s}',
'.sx-seg button:hover{color:var(--tx)}',
'.sx-seg button.on{background:var(--ac);color:#1a1300;box-shadow:0 1px 2px rgba(0,0,0,.25)}',
'.sx-seg button:focus-visible{outline:2px solid var(--ac);outline-offset:1px}',
'.sx-dots{display:inline-flex;gap:3px}.sx-dots i{display:block;width:10px;height:18px;border-radius:2px}',
'.sx-seg.sx-pal{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;padding:0;border:0;border-radius:0;background:none}',
'.sx-pal button{height:38px;padding:0;border:1px solid var(--ln);border-radius:10px;background:var(--p2)}',
'.sx-pal button:hover{border-color:var(--mu)}',
'.sx-pal button.on{border-color:var(--ac);background:var(--p2);color:var(--tx);box-shadow:0 0 0 1px var(--ac)}',
/* buttons inside rows */
'.sx-c .btn{height:38px;margin:0;padding:0 16px;border-radius:8px;font-size:.84rem;font-weight:700;cursor:pointer}',
'.btn.sx-danger{border-color:var(--dn);color:var(--dn)}',
'.sx-c .btn.sx-danger:hover{background:var(--dn);color:#fff}',
/* ===== dialog ===== */
'.sx-ov{position:fixed;inset:0;z-index:70;display:flex;align-items:center;justify-content:center;padding:12px;background:rgba(0,0,0,.6)}',
'.sx-dg{width:min(400px,100%);max-height:calc(100vh - 24px);overflow:auto;display:grid;gap:14px;padding:20px;background:var(--p);color:var(--tx);border:1px solid var(--ln);border-radius:16px;box-shadow:0 14px 40px rgba(0,0,0,.5)}',
'.sx-dt{font-size:1.1rem;font-weight:700}.sx-db{font-size:.9rem;line-height:1.5;color:var(--mu)}.sx-db p{margin:0}',
'.sx-df{display:flex;gap:8px;justify-content:flex-end}.sx-df .btn{flex:1;height:40px;border-radius:9px;font-weight:700;cursor:pointer}',
'.sx-dg .btn.sx-danger{border-color:var(--dn);background:var(--dn);color:#fff}',
'.sx-sum{display:grid;gap:8px;padding:12px 14px;border:1px solid var(--ln);border-radius:10px;background:var(--p2);color:var(--tx)}',
'.sx-sum div{display:flex;justify-content:space-between;gap:12px}.sx-sum span{color:var(--mu)}',
/* ===== tablets and phones ===== */
'@media(max-width:560px){.sx-head h2{font-size:1.35rem}.sx-gh,.sx-r,.sx-sh{padding-left:14px;padding-right:14px}',
'.sx-r:not(.sx-in){flex-direction:column;align-items:stretch;gap:10px;padding-top:12px;padding-bottom:14px}.sx-r:not(.sx-in) .sx-c{justify-content:flex-start}',
'.sx-r:not(.sx-in) .sx-seg,.sx-r:not(.sx-in) select{width:100%}.sx-ig{width:130px}',
'.sx-c input[type=range]{flex:1;width:auto;min-width:120px}}'
].join('\n');
document.head.appendChild(css);

/* ==================== dialog helper (works inside native fullscreen too) ==================== */
function dlg(title,body,btns){
  var host=document.fullscreenElement||document.webkitFullscreenElement||document.body,at=Date.now(),main=null,ov=document.createElement('div');
  ov.className='sx-ov';
  ov.innerHTML='<div class="sx-dg" role="dialog" aria-modal="true" aria-label="'+esc(title)+'"><b class="sx-dt">'+esc(title)+'</b><div class="sx-db">'+body+'</div><div class="sx-df"></div></div>';
  var f=q('.sx-df',ov);
  function close(){document.removeEventListener('keydown',kd,true);if(ov.parentNode)ov.parentNode.removeChild(ov)}
  function kd(e){if(e.key==='Escape'){e.stopPropagation();close()}else if(e.key==='Enter'&&main){e.preventDefault();main.click()}}
  btns.forEach(function(b){var el=document.createElement('button');el.type='button';el.className='btn'+(b.o?' o':'')+(b.cls?' '+b.cls:'');el.textContent=b.t;
    /* ignore the click that follows the touch which opened the dialog */
    el.onclick=function(){if(Date.now()-at<350)return;close();if(b.f)b.f()};f.appendChild(el);if(b.main)main=el});
  ov.addEventListener('mousedown',function(e){if(e.target===ov&&Date.now()-at>350)close()});
  document.addEventListener('keydown',kd,true);host.appendChild(ov);
  if(main){try{main.focus()}catch(x){}}
  return close;
}

/* ==================== sound and vibration ==================== */
var AC=null;
function ac(){try{if(!AC){var C=window.AudioContext||window.webkitAudioContext;if(!C)return null;AC=new C()}if(AC.state==='suspended'&&AC.resume)AC.resume();return AC}catch(e){return null}}
function beep(c,f,t,d,v,ty){var o=c.createOscillator(),g=c.createGain();o.type=ty||'sine';o.frequency.value=f;
  g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(Math.max(.0002,v),t+.01);g.gain.exponentialRampToValueAtTime(.0001,t+d);
  o.connect(g);g.connect(c.destination);o.start(t);o.stop(t+d+.03)}
function play(k,force){
  if(!force){if(!S.sound)return;if(k==='open'&&!S.soundOpen)return;if(k==='win'&&!S.soundWin)return;if(k==='loss'&&!S.soundLoss)return}
  var c=ac();if(!c)return;var v=S.volume/100*.3,t=c.currentTime+.02;if(v<=0)return;
  if(k==='open')beep(c,700,t,.07,v,'square');
  else if(k==='win'){beep(c,523,t,.12,v);beep(c,659,t+.11,.12,v);beep(c,784,t+.22,.22,v)}
  else if(k==='loss'){beep(c,330,t,.16,v,'triangle');beep(c,247,t+.15,.28,v,'triangle')}
}
function buzz(p){if(S.vibrate&&navigator.vibrate){try{navigator.vibrate(p)}catch(e){}}}
/* browsers allow sound only after a user gesture: prepare the audio engine on the first tap / key */
function unlock(){ac();document.removeEventListener('pointerdown',unlock,true);document.removeEventListener('keydown',unlock,true)}
document.addEventListener('pointerdown',unlock,true);document.addEventListener('keydown',unlock,true);

/* ==================== risk checks (demo trades only: the app has no live trading) ==================== */
function dayStart(){var d=new Date();d.setHours(0,0,0,0);return d.getTime()}
function dayNet(){var s=dayStart(),n=0;trades.forEach(function(t){if(t.res&&wOf(t)===curW()&&t.exp>=s)n+=t.pl||0});return r2(n)}
function streak(){var c=trades.filter(function(t){return t.res&&t.res!=='t'&&wOf(t)===curW()}).sort(function(a,b){return b.exp-a.exp}),n=0,i;
  for(i=0;i<c.length;i++){if(c[i].res==='l')n++;else break}return {n:n,last:c.length?c[0].exp:0}}
function limitMsg(){
  var a,st,rem;
  if(S.maxOpen>0&&openT.length>=S.maxOpen)return 'Open position limit reached ('+S.maxOpen+'). Wait for one to close.';
  if(S.maxStake>0){a=amNow();if(a>S.maxStake)return 'Amount is above your limit of '+money(S.maxStake)+'.'}
  if(S.dailyLoss>0&&dayNet()<=-S.dailyLoss)return 'Daily loss limit of '+money(S.dailyLoss)+' reached. Trading resumes tomorrow.';
  if(S.lossStreak>0){st=streak();rem=st.last+S.coolMin*60000-Date.now();
    if(st.n>=S.lossStreak&&rem>0)return 'Cool-off after '+st.n+' losses in a row. Trading resumes in '+cd(Math.ceil(rem/1000))+'.'}
  return '';
}

/* ==================== wrap the trading engine ==================== */
var open0=window.open_;
function ask(d){
  var a=amNow(),x=cur,up=d>0,ex=EX.m==='timer'?cd(EX.s):clk(EX.at,true);
  dlg('Confirm trade',
    '<div class="sx-sum"><div><span>Asset</span><b>'+esc(x.name)+'</b></div><div><span>Direction</span><b class="'+(up?'w':'l')+'">'+(up?'\u25B2 Up':'\u25BC Down')+'</b></div>'+
    '<div><span>Amount</span><b>'+money(a)+'</b></div><div><span>Expiration</span><b>'+esc(ex)+'</b></div><div><span>Return if it wins</span><b>'+money(r2(a*(1+x.pay)))+'</b></div></div>',
    [{t:'Cancel',o:1},{t:up?'\u25B2 Up':'\u25BC Down',cls:up?'up':'dn',main:1,f:function(){attempt(d,true)}}]);
}
function attempt(d,confirmed){
  if(typeof mode!=='undefined'&&mode!=='demo')return open0(d);   /* live balance: the app's own message handles it */
  var m=limitMsg();if(m){toast(m,'r');return}
  if(S.confirm&&!confirmed){ask(d);return}
  var n=openT.length;open0(d);
  if(openT.length>n){play('open');buzz(25)}
}
if(typeof open0==='function')window.open_=function(d){return attempt(d,false)};

var rm0=window.resMsg;
if(typeof rm0==='function')window.resMsg=function(t){
  rm0.apply(this,arguments);
  if(t.res==='w'){play('win');buzz([40,40,40])}else if(t.res==='l'){play('loss');buzz(120)}
};
var rz0=window.resMsg0;
if(typeof rz0==='function')window.resMsg0=function(t){
  if(S.chartResult)return rz0.apply(this,arguments);
  var s=(t.n?t.n+' positions closed: ':'')+(t.res==='w'?'Won '+money(t.pl):t.res==='l'?'Lost '+money(-t.pl):t.n?'Even':'Tie, amount returned');
  toast(s,t.res==='w'?'g':t.res==='l'?'r':undefined);
};

/* ==================== apply: one function per setting (init = true at start-up) ==================== */
var A={};
A.chartType=function(v){CT=v;var e=$('ct');if(e)e.value=v};
A.candle=function(v){var p=PAL[v]||PAL['default'],r=document.documentElement.style;
  if(p.v){r.setProperty('--up',p.v[0]);r.setProperty('--dn',p.v[1])}else{r.removeProperty('--up');r.removeProperty('--dn')}};
A.ohlc=function(v){document.documentElement.setAttribute('data-ohlc',v?'1':'0')};
A.theme=function(v){if(v==='system')document.documentElement.removeAttribute('data-theme');else document.documentElement.setAttribute('data-theme',v)};
A.fontSize=function(v){if(v==='m')document.documentElement.removeAttribute('data-fs');else document.documentElement.setAttribute('data-fs',v)};
A.reduceMotion=function(v){if(v)document.documentElement.setAttribute('data-rm','1');else document.documentElement.removeAttribute('data-rm')};
var lastR=Date.now();
A.reminderMin=function(){lastR=Date.now()};
function applyAll(init){var done=[];Object.keys(A).forEach(function(k){var f=A[k];if(done.indexOf(f)>-1)return;done.push(f);try{f(S[k],init)}catch(e){}})}

/* ==================== build the page ==================== */
function row(it){
  var c='',k=it.k||it.id;
  if(it.t==='hd')return '<div class="sx-sh">'+esc(it.l)+'</div>';
  switch(it.t){
    case 'tog':case 'pref':c='<label class="sx-sw"><input type="checkbox" data-k="'+k+'" aria-label="'+esc(it.l)+'"><i></i></label>';break;
    case 'sel':c='<select data-k="'+k+'" aria-label="'+esc(it.l)+'">'+it.o.map(function(o){return '<option value="'+o[0]+'">'+esc(o[1])+'</option>'}).join('')+'</select>';break;
    case 'seg':c='<div class="sx-seg" role="group" aria-label="'+esc(it.l)+'">'+it.o.map(function(o){return '<button type="button" data-k="'+k+'" data-v="'+o[0]+'">'+esc(o[1])+'</button>'}).join('')+'</div>';break;
    case 'pal':c='<div class="sx-seg sx-pal" role="group" aria-label="'+esc(it.l)+'">'+Object.keys(PAL).map(function(p){return '<button type="button" data-k="'+k+'" data-v="'+p+'" title="'+esc(PAL[p].n)+'" aria-label="'+esc(PAL[p].n)+'"><span class="sx-dots"><i style="background:'+PAL[p].c[0]+'"></i><i style="background:'+PAL[p].c[1]+'"></i></span></button>'}).join('')+'</div>';break;
    case 'num':c='<span class="sx-ig"><input type="number" inputmode="decimal" data-k="'+k+'" min="'+it.min+'" max="'+it.max+'" step="'+it.step+'" aria-label="'+esc(it.l)+'">'+(it.u?'<em>'+esc(it.u)+'</em>':'')+'</span>';break;
    case 'rng':c='<input type="range" data-k="'+k+'" min="'+it.min+'" max="'+it.max+'" step="'+it.step+'" aria-label="'+esc(it.l)+'"><span class="sx-vo" data-vo="'+k+'"></span>';break;
    case 'tz':c='<select data-k="tz" aria-label="Time zone"><option value="auto">Auto (this device)</option>'+((typeof TZL!=='undefined')?TZL.map(function(m){return '<option value="'+m+'">'+esc(tzName(m))+'</option>'}).join(''):'')+'</select>';break;
    case 'cur':c='<span class="sx-chip" id="sx-cur">USD</span><button type="button" class="btn o s" data-act="cur">Change</button>';break;
    case 'btn':c=it.b.map(function(b){return '<button type="button" class="btn o s'+(b[2]?' '+b[2]:'')+'" data-act="'+b[0]+'">'+esc(b[1])+'</button>'}).join('');break;
  }
  return '<div class="sx-r'+(/^(seg|pal|rng|tz|sel)$/.test(it.t)?'':' sx-in')+'"><div class="sx-t"'+(it.d?' title="'+esc(it.d)+'"':'')+'><b>'+esc(it.l)+'</b></div><div class="sx-c">'+c+'</div></div>';
}
var sec=document.createElement('section');sec.className='v';sec.id='v-settings';
sec.innerHTML='<div class="sx-wrap"><div class="sx-head"><h2>Settings</h2><span class="sx-saved" id="sx-sv" role="status">'+IC.ok+'Saved</span></div>'+
  '<div class="sx-main">'+G.map(function(g){return '<section class="sx-g" id="sx-g-'+g.id+'" aria-label="'+esc(g.title)+'"><div class="sx-gh"><span class="sx-gi">'+IC[g.ic]+'</span><h3>'+esc(g.title)+'</h3></div><div class="sx-rows">'+g.items.map(row).join('')+'</div></section>'}).join('')+'</div></div>';
(q('main.wrap')||document.body).appendChild(sec);


/* top-nav link (desktop) and bottom-nav item (phones) */
(function(){
  var nav=$('nav');
  if(nav&&!q('a[href="#settings"]',nav)){var a=document.createElement('a');a.href='#settings';a.textContent='Settings';var h=q('a[href="#help"]',nav);if(h)nav.insertBefore(a,h);else nav.appendChild(a)}
  qa('.bn a').forEach(function(a){if(/Settings/.test(a.textContent)){a.onclick=null;a.setAttribute('href','#settings');a.removeAttribute('role')}});
})();

/* ==================== sync controls from state ==================== */
var svT=0;
function flash(){var e=$('sx-sv');if(!e)return;e.classList.add('on');clearTimeout(svT);svT=setTimeout(function(){e.classList.remove('on')},1400)}
function curName(){var v=LSget('tradex_hdr_cur');return typeof v==='string'?v:'USD'}
function sync(){
  qa('[data-k]',sec).forEach(function(el){var k=el.dataset.k,it=IT[k];if(!it)return;
    if(el.tagName==='BUTTON'){el.classList.toggle('on',String(S[k])===el.dataset.v);return}
    if(it.t==='tog')el.checked=!!S[k];
    else if(it.t==='pref'){el.checked=acct?acct.pref[it.p]!==false:true;el.disabled=!acct}
    else if(it.t==='tz')el.value=(typeof TZ==='undefined'||TZ===null)?'auto':String(TZ);
    else if(document.activeElement!==el)el.value=S[k];
  });
  qa('[data-vo]',sec).forEach(function(e){e.textContent=S[e.dataset.vo]+'%'});
  ['soundOpen','soundWin','soundLoss','volume'].forEach(function(k){var e=q('[data-k="'+k+'"]',sec),r=e&&e.closest('.sx-r');if(e)e.disabled=!S.sound;if(r)r.classList.toggle('sx-off',!S.sound)});
  qa('input[type=range]',sec).forEach(fillR);
  var c=$('sx-cur');if(c)c.textContent=curName();
  qa('.sx-r',sec).forEach(function(r){var e=q('[data-k^="pf:"]',r),t=e&&q('.sx-t',r);if(t)t.title=acct?'Show notifications of this type in the notification center.':'Sign in to change.'});
}
/* range fill (colored part of the slider track) */
function fillR(el){var mn=+el.min,mx=+el.max,p=mx>mn?(el.value-mn)/(mx-mn)*100:0;el.style.setProperty('--f',p+'%')}
function set(k,v){S[k]=v;save();flash();var f=A[k];if(f){try{f(v,false)}catch(e){}}sync()}

/* ==================== events ==================== */
sec.addEventListener('change',function(e){
  var el=e.target,k=el.dataset&&el.dataset.k,it=k&&IT[k],v;
  if(!it)return;
  if(it.t==='tog'){set(k,el.checked)}
  else if(it.t==='sel'){set(k,it.num?+el.value:el.value)}
  else if(it.t==='num'){v=parseFloat(el.value);if(!num(v)){el.value=S[k];return}v=r2(Math.max(it.min,Math.min(it.max,v)));el.value=v;set(k,v)}
  else if(it.t==='rng'){set(k,+el.value);play('win')}
  else if(it.t==='pref'){if(acct){acct.pref[it.p]=el.checked;flash()}else sync()}
  else if(it.t==='tz'){var z=el.value;TZ=z==='auto'?null:+z;try{localStorage.setItem('tradex_tz',z)}catch(x){}renderTZ();renderBox();rowsAll();var o=$('ohlc');if(o)o.textContent='';flash()}
});
sec.addEventListener('input',function(e){var el=e.target;if(el.type==='range'){var o=q('[data-vo="'+el.dataset.k+'"]',sec);if(o)o.textContent=el.value+'%';fillR(el)}});
function hdrClick(sel){var b=q(sel);if(b)b.click();else toast('Not available right now')}
var ACT={
  cur:function(){hdrClick('.hb-cur .hb-x')},
  notify:function(){go('notify')},help:function(){go('help')},
  testOpen:function(){play('open',true)},testWin:function(){play('win',true)},testLoss:function(){play('loss',true)},
  reset:function(){dlg('Reset settings','<p>Every setting on this page goes back to its default.</p>',[{t:'Cancel',o:1},{t:'Reset settings',main:1,f:function(){S=clean(null);save();applyAll(false);sync();toast('Settings reset','g')}}])},
  clear:function(){dlg('Clear saved data','<p>This removes settings, favorites, bonus balance, tournament entries, payment requests and the time zone from this browser, then reloads the page. Demo trades and your demo account are lost too.</p>',
    [{t:'Cancel',o:1},{t:'Clear data',main:1,cls:'sx-danger',f:function(){
      if(window.TradeXStore)TradeXStore.stop();
      try{var ks=[],i;for(i=0;i<localStorage.length;i++){var n=localStorage.key(i);if(n&&n.indexOf('tradex')===0)ks.push(n)}ks.forEach(function(n){localStorage.removeItem(n)});sessionStorage.removeItem('tradex_sel')}catch(e){}
      location.reload()}}])}
};
sec.addEventListener('click',function(e){
  var b=e.target.closest('button');if(!b||!sec.contains(b))return;
  if(b.dataset.act){var f=ACT[b.dataset.act];if(f)f();return}
  if(b.dataset.k&&b.dataset.v!==undefined){var it=IT[b.dataset.k];set(b.dataset.k,it&&it.num?+b.dataset.v:b.dataset.v)}
});

/* ==================== keep the page fresh when it is shown ==================== */
var rt0=window.route;
if(typeof rt0==='function')window.route=function(){var r=rt0.apply(this,arguments);if(sec.classList.contains('on'))sync();return r};
window.addEventListener('hashchange',function(){setTimeout(function(){if(sec.classList.contains('on'))sync()},0)});

/* ==================== break reminder ==================== */
var T0=Date.now();
setInterval(function(){
  var m=S.reminderMin;if(!(m>0))return;
  if(Date.now()-lastR>=m*60000){lastR=Date.now();
    var msg='You have been trading for '+Math.round((Date.now()-T0)/60000)+' minutes. Consider a short break.';
    toast(msg);try{addN('Activity','Session reminder',msg)}catch(e){}}
},15000);

/* ==================== start ==================== */
applyAll(true);
sync();

/* small public API (for other files / a server) */
window.TradeXSettings={
  get:function(k){return S[k]},
  set:function(k,v){if(D.hasOwnProperty(k))set(k,v)},
  all:function(){return JSON.parse(JSON.stringify(S))},
  reset:ACT.reset,
  open:function(){go('settings')}
};
})();
