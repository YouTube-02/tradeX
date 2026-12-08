/* MARKET: asset registry, price provider px(), market list/selector functions. Plain script, shares globals. Must load BEFORE script30.js (it needs byId/ASSETS at start-up). Code is unchanged, only moved. The 4 click/change handler lines for the list stay in script30.js because they need $ at load time. */
/*#=============================================================
   SECTION 2: MARKET DATA
   asset registry and the deterministic price provider px()
   Functions: byId, comps, rnd, dev, mOpen, ft, vn, otc, px, fmt
=============================================================#*/
/* ===== central registries ===== */
var BASE=[['EUR/USD','Major',1.085,5,.00005],['GBP/USD','Major',1.271,5,.00007],['USD/JPY','Major',151.2,3,.007],['EUR/GBP','Minor',.854,5,.00004],['AUD/CAD','Minor',.905,5,.00005],['USD/TRY','Exotic',32.1,4,.015],['USD/ZAR','Exotic',18.7,4,.01]];
var ASSETS=[];
['Forex','OTC'].forEach(function(m){BASE.forEach(function(b,i){var o={id:m+i,name:b[0]+(m==='OTC'?' OTC':''),mkt:m,tier:b[1],p:b[2]*(m==='OTC'?1.0004:1),d:b[3],v:b[4],pay:m==='OTC'?.85:.8,fav:false,status:'Open',sd:(m==='OTC'?7000:1000)+i*131};o.cp=comps(o);ASSETS.push(o)})});
function byId(id){return ASSETS.filter(function(x){return x.id===id})[0]}
/* market-data provider: px(asset, ms) is a pure function of the clock, so every user sees the same price and any history can be rebuilt. Replace px with a real server feed in production; the chart engine only calls px/cndl. */
function comps(a){var s=a.sd,r=function(){s=(s+0x6D2B79F5)|0;var t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296},k=a.tier==='Exotic'?.4:1,L=[];for(var j=0;j<17;j++){var T=6*Math.pow(2,j)*(.9+.2*r());L.push([2*Math.PI/T,a.v*k*.35*Math.sqrt(Math.min(T,21600)),r()*6.2832])}return L}
function rnd(a,k){var h=(Math.imul(a.sd,0x9E3779B1)+Math.imul(k,0x85EBCA6B))|0;h^=h>>>16;h=Math.imul(h,0x85EBCA6B);h^=h>>>13;h=Math.imul(h,0xC2B2AE35);h^=h>>>16;return(h>>>0)/4294967296-.5}
function dev(a,sec){var q=0,L=a.cp;for(var j=0;j<L.length;j++)q+=L[j][1]*Math.sin(L[j][0]*sec+L[j][2]);return q+a.v*.8*rnd(a,sec)}
function mOpen(a,t){if(a.mkt==='OTC')return true;var d=new Date(t),w=d.getUTCDay(),h=d.getUTCHours();return !((w===5&&h>=22)||w===6||(w===0&&h<22))}
function ft(t){var d=new Date(t),w=d.getUTCDay(),bk=w===5?0:w===6?1:2;return Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()-bk,22)}
function vn(a,sec,P,z){var k=Math.floor(sec/P),f=sec/P-k;return rnd(a,k*7919+z)*(1-f)+rnd(a,(k+1)*7919+z)*f}
function otc(a,sec){var K=a.tier==='Exotic'?.4:1,W=[[20,6,11],[75,14,23],[300,30,37],[1200,60,41],[7200,110,43],[43200,200,47],[259200,300,53]],z=0,i,w,j;
for(i=0;i<W.length;i++)z+=vn(a,sec,W[i][0],W[i][2])*W[i][1];
var reg=.3+1.7*(vn(a,sec,90,67)+.5),n=rnd(a,sec)*1.6*reg,sp=0;
w=Math.floor(sec/9);if(Math.abs(rnd(a,w*131+71))>.46){j=Math.floor((rnd(a,w*17+3)+.5)*7);j=sec-w*9-j;if(j>=0&&j<3)sp=(rnd(a,w*131+71)>0?1:-1)*(3+7*(rnd(a,w*29+5)+.5))*(j===1?1:.55)}
return K*a.v*(z+n+sp)}
function px(a,t){if(a.mkt!=='OTC'&&!mOpen(a,t))t=ft(t);var q=Math.floor(t/1000);return +(a.p+(a.mkt==='OTC'?otc(a,q):dev(a,q))).toFixed(a.d)}
ASSETS.forEach(function(a){a.last=px(a,Date.now())});
function fmt(a,x){return x.toFixed(a.d)}
/* ===== market list ===== */
function flt(){var q=$('q').value.toLowerCase(),m=$('fm').value,t=$('ft').value;return ASSETS.filter(function(a){return a.mkt===m&&(!t||a.tier===t)&&a.name.toLowerCase().indexOf(q)>-1})}
function buildList(){var h='',L=flt();L.forEach(function(a){h+='<div class="ar'+(a===cur?' on':'')+'" data-i="'+a.id+'"><button class="st'+(a.fav?' f':'')+'" data-f="'+a.id+'" aria-label="Favorite">'+(a.fav?'★':'☆')+'</button><span>'+a.name+'<small>'+a.tier+' · '+a.status+'</small></span><span id="l_'+a.id+'">'+fmt(a,a.last)+'</span></div>'});
$('al').innerHTML=h||'<div class="pad note">No assets match.</div>';
var o='';ASSETS.filter(function(a){return a.mkt===$('fm').value}).forEach(function(a){o+='<option value="'+a.id+'"'+(a===cur?' selected':'')+'>'+a.name+'</option>'});$('as').innerHTML=o;
var r='';recent.forEach(function(a){r+='<button data-i="'+a.id+'">'+a.name+'</button>'});$('rec').innerHTML=r?'<span class="note">Recent:</span>'+r:'';if(window.mktsel)mktsel.sync()/* keeps the full-screen selector panel (end of this file) in step */}
function pick(id){var a=byId(id);if(!a)return;cur=a;recent=[a].concat(recent.filter(function(x){return x!==a})).slice(0,4);OFF=0;VA=true;buildList()}

/*#=============================================================
   MARKET SELECTOR PANEL: full-screen "Select trade pair"
   Opens from the existing Market selector button (#as). UI, CSS and logic live here only.
   - Rows call the existing pick(id); ASSETS, px(), cur, recent, OFF, VA and the chart/trade engine are untouched.
   - Old list/sidebar code above (flt, buildList, #q #fm #ft #rec #al #as) is unchanged and keeps working.
   - Categories: every asset is mapped to a category by MKT_CAT_MAP[asset.mkt] (or asset.cat). Forex and OTC are CURRENCIES.
     A future Crypto/Commodities/Stocks asset only needs mkt:'Crypto' | 'Commodities' | 'Stocks' (or cat:'CRYPTO' ...).
   - Payout line reads asset.pay1 (1+ min) and asset.pay5 (5+ min) when present. The registry today has only one value (asset.pay);
     it is shown once, in the 1+ min slot, never copied into 5+ min. Missing values show "--".
   - Percentage movement = real 24h change from px(): (px(now) - px(now - 24h)) / px(now - 24h).
   - Favorites: asset.fav stays the single source of truth (shared with the old sidebar); saved in localStorage 'tradex_fav'.
=============================================================#*/
var MKT_CAT_MAP={Forex:'CURRENCIES',OTC:'CURRENCIES',Currencies:'CURRENCIES',Crypto:'CRYPTO',Commodities:'COMMODITIES',Stocks:'STOCKS'};
var mktsel=(function(){
'use strict';
var KEY='tradex_fav',CATS=['CURRENCIES','CRYPTO','COMMODITIES','STOCKS'],
LAB={CURRENCIES:'Currencies',CRYPTO:'Crypto',COMMODITIES:'Commodities',STOCKS:'Stocks'},
st={cat:'CURRENCIES',q:'',fav:false,dir:'asc'},
root=null,sc=null,list=null,fvBtn=null,fvNum=null,qIn=null,sbBtn=null,sMenu=null,
isOpen=false,openAt=0,prevOv='',timer=0,refs={},lastSig='',byKbd=false;
function gid(i){return document.getElementById(i)}
function el(t,c,x){var e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e}
function norm(s){return String(s==null?'':s).toLowerCase().replace(/[^a-z0-9]/g,'')}
function curAsset(){return typeof cur!=='undefined'?cur:null}
function catOf(a){var c=a&&a.cat;if(typeof c==='string'){c=c.toUpperCase();if(CATS.indexOf(c)>-1)return c}var m=a&&MKT_CAT_MAP[a.mkt];return m&&CATS.indexOf(m)>-1?m:null}

/* ---------- icons (static markup, no dynamic data) ---------- */
var I={
x:'<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 5l14 14M19 5L5 19"/></svg>',
star:'<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 2.8l2.84 5.95 6.5.85-4.78 4.5 1.2 6.45L12 17.3l-5.76 3.25 1.2-6.45-4.78-4.5 6.5-.85z"/></svg>',
search:'<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/></svg>',
chev:'<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 9l6 6 6-6"/></svg>',
check:'<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
arrow:'<svg viewBox="0 0 20 20" aria-hidden="true" focusable="false"><circle cx="10" cy="10" r="10"/><path d="M10 14.6V6M6.2 9.7L10 5.9l3.8 3.8" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>'};

/* ---------- circular flags: inline SVG on a 40x40 canvas (no network, no external files) ---------- */
function starPath(cx,cy,R,r,n){var d='',i,a,q;for(i=0;i<n*2;i++){a=Math.PI*i/n-Math.PI/2;q=i%2?r:R;d+=(i?'L':'M')+(cx+q*Math.cos(a)).toFixed(2)+' '+(cy+q*Math.sin(a)).toFixed(2)}return d+'Z'}
var UJ='<rect width="40" height="40" fill="#012169"/><path d="M0 0L40 40M40 0L0 40" stroke="#fff" stroke-width="6"/><path d="M0 0L40 40M40 0L0 40" stroke="#C8102E" stroke-width="2"/><path d="M20 0V40M0 20H40" stroke="#fff" stroke-width="10"/><path d="M20 0V40M0 20H40" stroke="#C8102E" stroke-width="6"/>';
function jack(x,y,s){return '<g transform="translate('+x+' '+y+') scale('+s+')">'+UJ+'</g>'}
var FB={
USD:function(){var s='<rect width="40" height="40" fill="#fff"/>',i,x,y;for(i=0;i<13;i+=2)s+='<rect y="'+(i*40/13).toFixed(2)+'" width="40" height="'+(40/13+.05).toFixed(2)+'" fill="#B22234"/>';s+='<rect width="22" height="21.6" fill="#3C3B6E"/>';for(y=0;y<3;y++)for(x=0;x<3;x++)s+='<circle cx="'+(4.5+x*6.5)+'" cy="'+(4+y*6.5)+'" r="1.15" fill="#fff"/>';return s},
GBP:function(){return UJ},
EUR:function(){var s='<rect width="40" height="40" fill="#003399"/>',i;for(i=0;i<12;i++)s+='<circle cx="'+(20+11*Math.cos(i*Math.PI/6)).toFixed(2)+'" cy="'+(20+11*Math.sin(i*Math.PI/6)).toFixed(2)+'" r="1.7" fill="#FFCC00"/>';return s},
JPY:function(){return '<rect width="40" height="40" fill="#fff"/><circle cx="20" cy="20" r="11" fill="#BC002D"/>'},
CHF:function(){return '<rect width="40" height="40" fill="#D52B1E"/><rect x="16.3" y="8" width="7.4" height="24" fill="#fff"/><rect x="8" y="16.3" width="24" height="7.4" fill="#fff"/>'},
CAD:function(){return '<rect width="40" height="40" fill="#fff"/><rect width="10" height="40" fill="#D80621"/><rect x="30" width="10" height="40" fill="#D80621"/><path fill="#D80621" d="M20 9.5L22.3 14.2 24.6 13.2 24 18 27.5 16.3 26.7 19.2 30 20.5 26.2 23.8 27 25.8 21 25 21 30.5 19 30.5 19 25 13 25.8 13.8 23.8 10 20.5 13.3 19.2 12.5 16.3 16 18 15.4 13.2 17.7 14.2Z"/>'},
AUD:function(){var s='<rect width="40" height="40" fill="#012169"/>'+jack(1,1,.55)+'<path d="'+starPath(11.5,30,4.6,1.9,7)+'" fill="#fff"/>';[[30,8],[26,19],[34,16.5],[30,30]].forEach(function(p){s+='<path d="'+starPath(p[0],p[1],2.6,1.1,5)+'" fill="#fff"/>'});return s+'<circle cx="32" cy="23.5" r="1" fill="#fff"/>'},
NZD:function(){var s='<rect width="40" height="40" fill="#012169"/>'+jack(1,1,.55);[[29,9],[24,20],[34,19],[29,31]].forEach(function(p){s+='<path d="'+starPath(p[0],p[1],2.8,1.2,5)+'" fill="#CC142B" stroke="#fff" stroke-width=".7" stroke-linejoin="round"/>'});return s},
TRY:function(){return '<rect width="40" height="40" fill="#E30A17"/><circle cx="17" cy="20" r="9" fill="#fff"/><circle cx="19.6" cy="20" r="7.2" fill="#E30A17"/><path d="'+starPath(26.5,20,4.2,1.7,5)+'" fill="#fff"/>'},
ZAR:function(){return '<rect width="40" height="20" fill="#E03C31"/><rect y="20" width="40" height="20" fill="#001489"/><path d="M0 0L17 20L0 40M17 20H40" fill="none" stroke="#fff" stroke-width="11"/><path d="M0 0L17 20L0 40M17 20H40" fill="none" stroke="#007749" stroke-width="7"/><path d="M0 6.5L12.5 20L0 33.5Z" fill="#FFB612"/><path d="M0 10.5L7.2 20L0 29.5Z" fill="#000"/>'}};
var FC={};
function flagSvg(code){code=String(code||'').toUpperCase().replace(/[^A-Z0-9]/g,'');if(!FC.hasOwnProperty(code)){FC[code]='<svg viewBox="0 0 40 40" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">'+(FB.hasOwnProperty(code)?FB[code]():'<rect width="40" height="40" fill="#3a3a3a"/><text x="20" y="25.5" text-anchor="middle" font-family="Arial,sans-serif" font-weight="700" font-size="15" fill="#cfcfcf">'+code.slice(0,2)+'</text>')+'</svg>'}return FC[code]}
/* "EUR/USD" and "EUR/USD OTC" -> two flags; a name that is not a currency pair gets one neutral badge */
function flagsEl(a){var w=el('span','mkp-flags'),n=String(a.name),m=/^([A-Za-z0-9]{2,6})\/([A-Za-z0-9]{2,6})/.exec(n),codes=m?[m[1],m[2]]:[n.replace(/[^A-Za-z0-9]/g,'').slice(0,3)];codes.forEach(function(c){var f=el('span','mkp-fl');f.innerHTML=flagSvg(c);w.appendChild(f)});return w}

/* ---------- data helpers ---------- */
function favSig(){return ASSETS.filter(function(a){return a.fav}).map(function(a){return a.id}).join(',')}
function loadFavs(){try{var raw=localStorage.getItem(KEY),ids=raw?JSON.parse(raw):null;if(Array.isArray(ids))ASSETS.forEach(function(a){if(ids.indexOf(a.id)>-1)a.fav=true})}catch(e){}}
function saveFavs(){try{localStorage.setItem(KEY,JSON.stringify(ASSETS.filter(function(a){return a.fav}).map(function(a){return a.id})))}catch(e){}}
function payTxt(v){if(typeof v!=='number'||!isFinite(v)||v<=0)return '--';return Math.round(v<=1?v*100:v)+'%'}
/* real 24h change from the price provider; null when no valid previous price */
function pctOf(a){try{var n=Date.now(),c=px(a,n),p=px(a,n-864e5);if(!isFinite(c)||!isFinite(p)||p<=0)return null;return (c-p)/p*100}catch(e){return null}}
function setPct(node,v){var c,t,r;if(v===null||!isFinite(v)){c='mkp-na';t='--'}else{r=Math.round(v*100)/100;if(r===0){c='mkp-zero';t='0.00%'}else{c=r>0?'mkp-up':'mkp-dn';t=(r>0?'+':'-')+Math.abs(r).toFixed(2)+'%'}}
if(node._c!==c){node.className='mkp-pct '+c;node._c=c}var s=node.lastChild;if(s.textContent!==t)s.textContent=t}
function visible(){var q=norm(st.q),L=ASSETS.filter(function(a){return catOf(a)===st.cat&&(!st.fav||a.fav)&&(!q||norm(a.name).indexOf(q)>-1)});
L.sort(function(x,y){var c=String(x.name).localeCompare(String(y.name),'en',{numeric:true});return st.dir==='desc'?-c:c});return L}

/* ---------- rendering ---------- */
function profitEl(a){var p1=a.pay1,p5=a.pay5,d=el('div','mkp-pf');if(p1==null&&p5==null)p1=a.pay;d.appendChild(el('span','mkp-pl','Profit'));
[['1+ min',p1],['5+ min',p5]].forEach(function(x){var s=el('span','mkp-pr');s.appendChild(document.createTextNode(x[0]+' '));s.appendChild(el('b','',payTxt(x[1])));d.appendChild(s)});return d}
function mkRow(a,ca){var r=el('div','mkp-row'),s=el('button','mkp-star'+(a.fav?' mkp-on':'')),mid=el('div','mkp-mid'),end=el('div','mkp-end'),pc=el('span','mkp-pct'),sel=a===ca,t,ck;
r.setAttribute('role','option');r.tabIndex=0;r.setAttribute('data-id',a.id);r.setAttribute('aria-selected',sel?'true':'false');
s.type='button';s.setAttribute('data-fav',a.id);s.setAttribute('aria-pressed',a.fav?'true':'false');s.setAttribute('aria-label',(a.fav?'Remove ':'Add ')+a.name+(a.fav?' from favorites':' to favorites'));s.innerHTML=I.star;
r.appendChild(s);r.appendChild(flagsEl(a));
mid.appendChild(el('div','mkp-nm',a.name));mid.appendChild(profitEl(a));r.appendChild(mid);
if(sel){ck=el('span','mkp-ck');ck.setAttribute('aria-hidden','true');ck.innerHTML=I.check;end.appendChild(ck)}
pc.innerHTML=I.arrow;pc.appendChild(el('span','mkp-pt'));setPct(pc,pctOf(a));end.appendChild(pc);r.appendChild(end);
return {el:r,star:s,pct:pc,a:a}}
function emptyEl(){var total=ASSETS.filter(function(a){return catOf(a)===st.cat}).length,favs=ASSETS.some(function(a){return catOf(a)===st.cat&&a.fav}),e=el('div','mkp-em'),ic=el('span','mkp-emi'),t,s;
ic.innerHTML=I.search;
if(!total){t='No assets in '+LAB[st.cat];s='Markets in this category will appear here as soon as they are added.'}
else if(st.fav&&!favs){t='No favorites yet';s='Tap the star next to a market to add it to your favorites.'}
else{t='No markets found';s='Try a different search or filter.'}
e.appendChild(ic);e.appendChild(el('div','mkp-emt',t));e.appendChild(el('div','mkp-ems',s));return e}
function render(){var L=visible(),ca=curAsset(),fr=document.createDocumentFragment(),i,o;refs={};
for(i=0;i<L.length;i++){o=mkRow(L[i],ca);refs[L[i].id]=o;fr.appendChild(o.el)}
list.textContent='';list.appendChild(L.length?fr:emptyEl())}
function updatePcts(){var id;for(id in refs)if(refs.hasOwnProperty(id))setPct(refs[id].pct,pctOf(refs[id].a))}
function updateStars(){var id,o;for(id in refs)if(refs.hasOwnProperty(id)){o=refs[id];o.star.classList.toggle('mkp-on',!!o.a.fav);o.star.setAttribute('aria-pressed',o.a.fav?'true':'false');o.star.setAttribute('aria-label',(o.a.fav?'Remove ':'Add ')+o.a.name+(o.a.fav?' from favorites':' to favorites'))}}
function updateCount(){if(fvNum)fvNum.textContent=ASSETS.filter(function(a){return a.fav}).length}
function syncTabs(){[].forEach.call(root.querySelectorAll('.mkp-tab'),function(b){var on=b.getAttribute('data-cat')===st.cat;b.classList.toggle('mkp-on',on);b.setAttribute('aria-selected',on?'true':'false')})}
function syncSort(){[].forEach.call(sMenu.querySelectorAll('[data-sort]'),function(b){b.setAttribute('aria-selected',b.getAttribute('data-sort')===st.dir?'true':'false')})}
function toSelected(){var o=curAsset()&&refs[curAsset().id];if(o)sc.scrollTop=Math.max(0,o.el.offsetTop-(sc.clientHeight-o.el.offsetHeight)/2);else sc.scrollTop=0}

/* ---------- actions ---------- */
function closeSort(){if(sMenu&&!sMenu.hidden){sMenu.hidden=true;sbBtn.setAttribute('aria-expanded','false')}}
function setCat(c){if(CATS.indexOf(c)<0)return;st.cat=c;syncTabs();render();sc.scrollTop=0}
function setSort(d){st.dir=d==='desc'?'desc':'asc';syncSort();closeSort();render()}
function toggleFavFilter(){st.fav=!st.fav;fvBtn.classList.toggle('mkp-on',st.fav);fvBtn.setAttribute('aria-pressed',st.fav?'true':'false');render();sc.scrollTop=0}
function toggleFav(id){var a=byId(id);if(!a)return;a.fav=!a.fav;try{buildList()}catch(e){}sync()}
/* called from buildList() and after every favorite change: persists favorites, keeps the count and stars in step */
function sync(){var g=favSig();if(g===lastSig)return;lastSig=g;saveFavs();if(!root)return;updateCount();if(isOpen){if(st.fav)render();else updateStars()}}
function choose(id){if(Date.now()-openAt<300)return;var a=byId(id),ca=curAsset(),fm,i;if(!a)return;close();if(a===ca)return;
fm=gid('fm');if(fm&&fm.value!==a.mkt)for(i=0;i<fm.options.length;i++)if(fm.options[i].value===a.mkt){fm.value=a.mkt;break}/* keep the old market list/#as in step with the asset's market, as the old #fm change does */
pick(id)}
function open(){if(isOpen||!root)return;var host=document.fullscreenElement||document.webkitFullscreenElement||document.body,ca=curAsset();
if(root.parentNode!==host)host.appendChild(root);/* inside the fullscreen element while the chart is fullscreen, otherwise it would be invisible */
st.cat=(ca&&catOf(ca))||'CURRENCIES';st.q='';st.fav=false;qIn.value='';fvBtn.classList.remove('mkp-on');fvBtn.setAttribute('aria-pressed','false');
closeSort();syncTabs();syncSort();updateCount();prevOv=document.body.style.overflow;document.body.style.overflow='hidden';
root.hidden=false;isOpen=true;openAt=Date.now();render();toSelected();clearInterval(timer);timer=setInterval(updatePcts,1000);
try{root.focus({preventScroll:true})}catch(e){}}
function close(){if(!isOpen)return;isOpen=false;clearInterval(timer);timer=0;closeSort();root.hidden=true;document.body.style.overflow=prevOv;
if(root.parentNode!==document.body)document.body.appendChild(root);
if(byKbd){var b=gid('as');if(b)try{b.focus({preventScroll:true})}catch(e){}}}

/* ---------- styles ---------- */
var CSS=[
'.mkp-root{position:fixed;inset:0;width:100%;height:100vh;height:100dvh;z-index:2000;display:flex;justify-content:center;overflow:hidden;background:#171717;color:#fff;font-family:Inter,system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;font-size:16px;line-height:1.3;outline:0;-webkit-tap-highlight-color:transparent;--fl:clamp(30px,8.6vw,40px)}',
'.mkp-root[hidden]{display:none!important}.mkp-root *{box-sizing:border-box}',
'.mkp-in{width:100%;max-width:760px;height:100%;min-height:0;display:flex;flex-direction:column}',
'.mkp-hd{flex:none;display:flex;align-items:center;justify-content:space-between;min-height:64px;padding-top:env(safe-area-inset-top,0px)}',
'.mkp-ttl{margin:0;padding:0 0 0 18px;font-size:clamp(24px,7.6vw,28px);font-weight:700;line-height:1.2;color:#fff;letter-spacing:0}',
'.mkp-x{flex:none;width:48px;height:48px;margin:0 8px 0 0;padding:0;border:0;border-radius:50%;background:none;color:#8e8e8e;display:flex;align-items:center;justify-content:center;cursor:pointer}',
'.mkp-x:hover,.mkp-x:focus-visible{color:#fff}.mkp-x svg{width:25px;height:25px;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round}',
'.mkp-tabs{flex:none;display:flex;gap:4px;padding:2px 12px 0}',
'.mkp-tab{flex:1 1 0;min-width:0;height:40px;margin:0;padding:0 2px;border:0;border-radius:6px;background:transparent;color:#fff;font-family:inherit;font-size:clamp(9.5px,2.75vw,14px);font-weight:700;line-height:1;text-transform:uppercase;white-space:nowrap;cursor:pointer}',
'.mkp-tab:hover{background:rgba(255,255,255,.07)}.mkp-tab.mkp-on,.mkp-tab.mkp-on:hover{background:#0878DB}',
'.mkp-tools{flex:none;display:flex;gap:10px;padding:12px 12px}',
'.mkp-fv{flex:none;height:44px;margin:0;padding:0 14px;display:flex;align-items:center;gap:8px;border:1px solid #4a4a4a;border-radius:6px;background:#1f1f1f;color:#fff;font-family:inherit;font-size:16px;font-weight:600;cursor:pointer}',
'.mkp-fv svg{width:20px;height:20px;fill:none;stroke:#9a9a9a;stroke-width:1.9;stroke-linejoin:round}.mkp-fv.mkp-on{border-color:#FF991F}.mkp-fv.mkp-on svg{fill:#FF991F;stroke:#FF991F}',
'.mkp-sr{flex:1 1 auto;min-width:0;height:44px;display:flex;align-items:center;gap:9px;padding:0 12px;border-radius:8px;background:#383838;cursor:text}',
'.mkp-sr svg{flex:none;width:20px;height:20px;fill:none;stroke:#9a9a9a;stroke-width:2;stroke-linecap:round}',
'.mkp-q{flex:1 1 auto;min-width:0;width:100%;height:100%;margin:0;padding:0;border:0;border-radius:0;outline:0;background:transparent;color:#fff;font-family:inherit;font-size:16px;-webkit-appearance:none;appearance:none}',
'.mkp-q::placeholder{color:#9a9a9a;opacity:1}.mkp-q::-webkit-search-cancel-button{display:none}',
'.mkp-sc{flex:1 1 auto;min-height:0;position:relative;overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;scrollbar-width:thin;scrollbar-color:#454545 transparent;padding-bottom:calc(16px + env(safe-area-inset-bottom,0px))}',
'.mkp-dv{height:1px;margin:0 12px;background:#303030}',
'.mkp-sort{position:relative;display:flex;align-items:center;gap:8px;padding:12px 18px 10px;font-size:15px;color:#9a9a9a}',
'.mkp-sb{display:inline-flex;align-items:center;gap:6px;margin:0;padding:2px 0;border:0;background:none;color:#fff;font-family:inherit;font-size:15px;font-weight:600;cursor:pointer}',
'.mkp-sbt{border-bottom:1.5px dashed #8a8a8a;line-height:1.25}',
'.mkp-sb svg{width:14px;height:14px;fill:none;stroke:#bdbdbd;stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round;transition:transform .18s}.mkp-sb[aria-expanded=true] svg{transform:rotate(180deg)}',
'.mkp-sm{position:absolute;left:12px;top:calc(100% - 6px);z-index:5;min-width:170px;padding:6px;border:1px solid #3d3d3d;border-radius:10px;background:#262626;box-shadow:0 12px 28px rgba(0,0,0,.55)}.mkp-sm[hidden]{display:none}',
'.mkp-so{display:flex;width:100%;align-items:center;justify-content:space-between;gap:12px;margin:0;padding:10px 12px;border:0;border-radius:7px;background:none;color:#e0e0e0;font-family:inherit;font-size:15px;text-align:left;cursor:pointer}',
'.mkp-so:hover{background:#333}.mkp-so[aria-selected=true]{color:#fff;font-weight:700}',
'.mkp-so[aria-selected=true]::after{content:"";flex:none;width:12px;height:6px;border-left:2.4px solid #0878DB;border-bottom:2.4px solid #0878DB;transform:rotate(-45deg)}',
'.mkp-row{position:relative;display:flex;align-items:center;gap:clamp(6px,2.2vw,12px);min-height:68px;padding:8px 12px 8px 4px;border-top:1px solid #262626;cursor:pointer;outline:0}',
'.mkp-row:first-child{border-top:0}.mkp-row:hover{background:#1c1c1c}.mkp-row:active{background:#222}.mkp-row:focus-visible{box-shadow:inset 0 0 0 2px #0878DB}',
'.mkp-star{flex:none;width:32px;height:44px;margin:0;padding:0;border:0;background:none;display:flex;align-items:center;justify-content:center;color:#8f8f8f;cursor:pointer}',
'.mkp-star svg{width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linejoin:round}.mkp-star.mkp-on svg{fill:#FF991F;stroke:#FF991F}',
'.mkp-flags{flex:none;display:flex;align-items:center;width:calc(var(--fl)*1.72)}',
'.mkp-fl{position:relative;flex:none;display:block;width:var(--fl);height:var(--fl);border:1.5px solid #4a4a4a;border-radius:50%;overflow:hidden;background:#2a2a2a}',
'.mkp-fl+.mkp-fl{margin-left:calc(var(--fl)*-.28);z-index:1}.mkp-fl svg{display:block;width:100%;height:100%}',
'.mkp-mid{flex:1 1 auto;min-width:0}',
'.mkp-nm{font-size:clamp(15px,4.5vw,22px);font-weight:700;line-height:1.2;color:#fff;overflow-wrap:anywhere}',
'.mkp-pf{display:flex;flex-wrap:wrap;column-gap:.6em;margin-top:3px;font-size:clamp(11px,3vw,15px);line-height:1.35;color:#9a9a9a}',
'.mkp-pr{white-space:nowrap}.mkp-pr b{font-weight:600;color:#FF991F}',
'.mkp-end{flex:none;display:flex;align-items:center;gap:clamp(6px,2vw,10px)}',
'.mkp-ck{flex:none;width:clamp(18px,5.4vw,22px);height:clamp(18px,5.4vw,22px);border-radius:50%;background:#2c3a4e;display:flex;align-items:center;justify-content:center}',
'.mkp-ck svg{width:12px;height:12px;fill:none;stroke:#fff;stroke-width:2.8;stroke-linecap:round;stroke-linejoin:round}',
'.mkp-pct{display:inline-flex;align-items:center;gap:5px;font-size:clamp(13px,3.8vw,17px);font-weight:700;font-variant-numeric:tabular-nums;white-space:nowrap}',
'.mkp-pct svg{flex:none;width:clamp(18px,5.2vw,22px);height:clamp(18px,5.2vw,22px)}.mkp-pct circle{fill:currentColor}',
'.mkp-up{color:#00B879}.mkp-dn{color:#E64B43}.mkp-dn svg{transform:rotate(180deg)}.mkp-zero,.mkp-na{color:#8f8f8f}.mkp-zero svg,.mkp-na svg{display:none}',
'.mkp-em{display:flex;flex-direction:column;align-items:center;padding:56px 28px 32px;text-align:center;color:#9a9a9a}',
'.mkp-emi svg{width:56px;height:56px;margin-bottom:16px;fill:none;stroke:#555;stroke-width:1.5;stroke-linecap:round}',
'.mkp-emt{margin-bottom:6px;font-size:18px;font-weight:700;color:#fff}.mkp-ems{max-width:320px;font-size:14px;line-height:1.5}'
].join('\n');

/* ---------- build (once) ---------- */
function build(){if(root||!document.body)return;
var s=document.createElement('style'),tabs='';s.id='mkp-style';s.textContent=CSS;document.head.appendChild(s);
CATS.forEach(function(c){tabs+='<button type="button" class="mkp-tab" role="tab" data-cat="'+c+'" aria-selected="false">'+c+'</button>'});
root=el('div','mkp-root');root.id='mkp-root';root.hidden=true;root.tabIndex=-1;root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');root.setAttribute('aria-labelledby','mkp-ttl');
root.innerHTML='<div class="mkp-in"><div class="mkp-hd"><h2 class="mkp-ttl" id="mkp-ttl">Select trade pair</h2><button type="button" class="mkp-x" data-act="close" aria-label="Close">'+I.x+'</button></div>'+
'<div class="mkp-tabs" role="tablist" aria-label="Market categories">'+tabs+'</div>'+
'<div class="mkp-tools"><button type="button" class="mkp-fv" data-act="favs" aria-pressed="false" aria-label="Show favorites only">'+I.star+'<span class="mkp-fvn">0</span></button><label class="mkp-sr">'+I.search+'<input class="mkp-q" type="text" placeholder="Search" aria-label="Search markets" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search"></label></div>'+
'<div class="mkp-sc"><div class="mkp-dv"></div><div class="mkp-sort"><span>Sort by:</span><button type="button" class="mkp-sb" data-act="sort" aria-haspopup="listbox" aria-expanded="false"><span class="mkp-sbt">Name</span>'+I.chev+'</button>'+
'<div class="mkp-sm" role="listbox" aria-label="Sort by" hidden><button type="button" class="mkp-so" role="option" data-sort="asc" aria-selected="true">Name A-Z</button><button type="button" class="mkp-so" role="option" data-sort="desc" aria-selected="false">Name Z-A</button></div></div>'+
'<div class="mkp-list" role="listbox" aria-label="Markets"></div></div></div>';
sc=root.querySelector('.mkp-sc');list=root.querySelector('.mkp-list');fvBtn=root.querySelector('.mkp-fv');fvNum=root.querySelector('.mkp-fvn');qIn=root.querySelector('.mkp-q');sbBtn=root.querySelector('.mkp-sb');sMenu=root.querySelector('.mkp-sm');
root.addEventListener('click',function(e){var t=e.target,b,a;if(!t||!t.closest)return;if(!t.closest('.mkp-sort'))closeSort();
if((b=t.closest('[data-fav]'))){toggleFav(b.getAttribute('data-fav'));return}
if((b=t.closest('[data-cat]'))){setCat(b.getAttribute('data-cat'));return}
if((b=t.closest('[data-sort]'))){setSort(b.getAttribute('data-sort'));return}
if((b=t.closest('[data-act]'))){a=b.getAttribute('data-act');if(a==='close')close();else if(a==='favs')toggleFavFilter();else if(a==='sort'){sMenu.hidden=!sMenu.hidden;sbBtn.setAttribute('aria-expanded',sMenu.hidden?'false':'true')}return}
if((b=t.closest('.mkp-row')))choose(b.getAttribute('data-id'))});
root.addEventListener('keydown',function(e){var t=e.target,f,n,l,a;
if((e.key==='Enter'||e.key===' ')&&t&&t.classList&&t.classList.contains('mkp-row')){e.preventDefault();choose(t.getAttribute('data-id'));return}
if(e.key==='Tab'){f=[].filter.call(root.querySelectorAll('button,input,[tabindex="0"]'),function(x){return !x.disabled&&x.offsetParent!==null});if(!f.length)return;n=f[0];l=f[f.length-1];a=document.activeElement;
if(e.shiftKey&&(a===n||a===root)){e.preventDefault();l.focus()}else if(!e.shiftKey&&a===l){e.preventDefault();n.focus()}}});
qIn.addEventListener('input',function(){st.q=qIn.value;render();sc.scrollTop=0});
document.addEventListener('keydown',function(e){if(!isOpen||e.key!=='Escape')return;e.preventDefault();e.stopPropagation();if(!sMenu.hidden)closeSort();else close()},true);
document.body.appendChild(root);updateCount()}

/* ---------- the existing Market selector button (#as): same element, same look; its click now opens this panel instead of the native dropdown. Its change handler and options are untouched. ---------- */
function bindButton(){var b=gid('as'),tx=0,ty=0,mv=false;if(!b)return;
b.addEventListener('mousedown',function(e){if(e.button!==0)return;e.preventDefault();byKbd=false;open()});
b.addEventListener('touchstart',function(e){var t=e.touches[0];tx=t.clientX;ty=t.clientY;mv=e.touches.length>1},{passive:true});
b.addEventListener('touchmove',function(e){var t=e.touches[0];if(Math.abs(t.clientX-tx)>10||Math.abs(t.clientY-ty)>10)mv=true},{passive:true});
b.addEventListener('touchend',function(e){if(e.cancelable)e.preventDefault();if(!mv){byKbd=false;open()}mv=false},{passive:false});
b.addEventListener('keydown',function(e){var k=e.key;if(k==='Enter'||k===' '||k==='F4'||(e.altKey&&(k==='ArrowDown'||k==='ArrowUp'))){e.preventDefault();byKbd=true;open()}})}

function boot(){build();bindButton()}
loadFavs();lastSig=favSig();
if(document.body)boot();else document.addEventListener('DOMContentLoaded',boot);
return {open:open,close:close,sync:sync,isOpen:function(){return isOpen}}
})();
