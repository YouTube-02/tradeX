/*#=============================================================
   Trophy.js  -  everything about TOURNAMENTS and the TROPHY BALANCE
   Load order in the HTML:  main <script>  ->  header.js  ->  Trophy.js  ->  history.js ... init.js
   (Trophy.js must come after header.js)

   The "Trophy Balance" row of the header balance dropdown (its HTML, styles, clicks, entries list) is built and
   drawn HERE (Trophy.renderRow, called by header.js render()). header.js only holds the balance engine.
   Row: Join (only until the entry is taken) -> Re-join; a down arrow opens the other entries, each with a
   radio button (select its balance) and its own Re-join button.

   $1 HOURLY TOURNAMENT (CONFIG.hourly): always the FIRST tournament in every list. A new round starts every 2 hours,
   trades for 1 hour, then no round is Active for 1 hour. Entry AND re-entry stay open all the time (during the
   idle hour you enter / re-enter the next round, which is Pending). Only this tournament follows this schedule.
   Only ONE $1 round is listed at a time (running round, or the next one during the idle hour).
   Prizes ($1,200 pool): 1st $600, 2nd $300, 3rd $150, 4th $100, 5th $50 by highest Trophy balance at expiry (rank comes from the server: Trophy.setRank).

   RULES (one user, many independent tournaments)
   - every tournament AND every round is its own tournament record (own id). Joining one creates ONE
     session for that user: its own $100 Trophy balance, own trades, own attempt counter, own expiry.
   - joining before the start time = Pending. At the start time it becomes Active automatically.
     Trading is allowed only while the selected session is Active.
   - re-entering a tournament resets ONLY that session's balance to $100 (attempt number +1).
   - when a tournament ends only its own trading stops. Other sessions are not touched.
   - a later round is a different tournament id, so it is a brand-new session (nothing carried over).
   - every trade placed from a Trophy balance is tagged  trade.tid = session id,  trade.att = attempt.
     (history.js / stats can use Trophy.history(id) and Trophy.stats(id) to show them separately)
   - a Trophy trade must expire before its own tournament ends, so the final balance is settled when trading closes.
   - every entry has its own ranking data (Trophy.ranking(id): score = profit of the current attempt, rank set
     by the server with Trophy.setRank) and its own expiry (the end time of its tournament / round).
   - which entry the header row shows is kept here (Trophy.view / select / selected); header.js only draws it.
   - ENTRY FEE: Join and Re-enter take the tournament's fee from the LIVE balance (TradeXHeader.getLive / setLive).
     Not enough Live balance = a popup asks the user to deposit (TradeXHeader.needDeposit opens the deposit panel).
     Every entry / re-entry gives a fresh $100 Trophy balance; re-entering the same tournament never adds to the old one.
   - the "Join" button of the header row only opens the TOURNAMENTS PAGE. That page (section #v-trophy) is built here and
     is opened by the Trophy icon of the bottom navigation: every tournament with entry fee, prize, times, Join / Re-enter.

   Globals read from the main script: toast, addN, go, r2, trades, openT, acct, user, open_, EX
   Globals used from header.js:       window.TradeXHeader  (refresh, reload, selected, getLive, setLive, needDeposit, fmt)
=============================================================#*/
(function(){

/* ==================== CONFIG: edit this block ==================== */
var CONFIG={
  api:'',            /* e.g. '/api/v1/tournaments'. Empty = no server, everything is kept in this browser.
                        With a server the page calls:  POST {api}/{id}/join   POST {api}/{id}/reenter
                        (JSON, Idempotency-Key header). Entry, balance and ranking must be checked on the server. */
  startBalance:100,  /* Trophy balance every entry / re-entry starts with */
  reentry:true,      /* allow "Re-enter" (balance back to start) while a tournament is Active */
  hourly:{enabled:true,name:'$1 Hourly Tournament',fee:1,prizes:[600,300,150,100,50],period:2,active:1},   /* hours. Round k starts at k x period (UTC), ends after 'active' hours. prizes = 1st..5th winner (pool = sum = $100) */
  tz:6,              /* schedule time zone, hours from UTC (Bangladesh = 6). All schedules below follow it */
  schedules:[        /* repeating tournaments. day: 0=Sun..6=Sat, null = every day. hour = start hour (tz), hours = duration.
                        ONE occurrence is listed at a time (the running one, or the next one: entry / re-entry open until expiry).
                        refee = re-entry fee (omit = same as fee). prizes = 1st, 2nd, 3rd ... (pool = sum) */
    {key:'evening',  name:'Evening Tournament',     fee:5,  prizes:[1000,500,300],            day:null,hour:18,hours:12},
    {key:'saturday', name:'Saturday Tournament',    fee:10, prizes:[2500,1500,1000],          day:6,   hour:6, hours:24},
    {key:'weekly',   name:'Weekly Tournament',      fee:50, prizes:[5000,2500,1200,800,500],  day:3,   hour:6, hours:24},
    {key:'friday',   name:'Free Friday Tournament', fee:0,  refee:1, prizes:[500,300,200],    day:5,   hour:6, hours:24}
  ],
  sample:false,      /* true = no tournaments given below / no server: make 3 sample tournaments so the row can be tested. Set false in production */
  tournaments:[
    /* { id:'quiz-12-r1', name:'General Knowledge Quiz', round:1, prize:500, fee:5,   (fee = entry fee in USD, taken from Live balance)
         start:'2026-11-26T15:00:00+06:00', end:'2026-11-27T15:00:00+06:00' } */
  ]
};
var UC=window.TRADEX_TROPHY_CONFIG;      /* optional: define window.TRADEX_TROPHY_CONFIG before this file to override */
if(UC){for(var k in UC){if(UC.hasOwnProperty(k))CONFIG[k]=UC[k]}}

/* ==================== helpers ==================== */
var LS={get:function(k,d){try{var v=localStorage.getItem(k);return v===null?d:JSON.parse(v)}catch(e){return d}},
        set:function(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
function rr(x){return typeof r2==='function'?r2(x):Math.round(x*100)/100}
function ms(x){if(typeof x==='number')return x;var n=Date.parse(x);return isNaN(n)?0:n}
function uid(){var u=(typeof user!=='undefined'&&user)||null;   /* signed-in user only: acct stays after sign-out */if(!u)return null;return typeof u==='string'?u:(u.id||u.un||u.username||u.email||'user')}
function refresh(){var H=window.TradeXHeader;if(H&&H.refresh)H.refresh();renderPage()}
function usd(x){var H=window.TradeXHeader;return H&&H.fmt?H.fmt(x):'$'+rr(x).toFixed(2)}
function esc(s){return String(s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function label(o){return o.name+(o.round>1?' · Round '+o.round:'')}
function say(m,k){if(typeof toast==='function')toast(m,k)}
function note(t,b){if(typeof addN==='function'){try{addN('Activity',t,b)}catch(e){}}}
function fmtTime(ts){
  var d=new Date(ts),n=new Date(),t=d.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'});
  function day(x){return new Date(x.getFullYear(),x.getMonth(),x.getDate()).getTime()}
  var df=Math.round((day(d)-day(n))/864e5);
  if(df===0)return 'Today '+t;if(df===1)return 'Tomorrow '+t;if(df===-1)return 'Yesterday '+t;
  return d.toLocaleDateString('en-US',{month:'short',day:'numeric'})+', '+t;
}

/* ==================== tournaments (the list that can be joined) ==================== */
var T=[],OT=[],HK='';   /* T = hourly rounds + OT (all other tournaments, unchanged) */
function norm(o){
  if(!o||o.id===undefined||o.id===null)return null;
  var s=ms(o.start),e=ms(o.end);if(!s||!e||e<=s)return null;
  var f=Math.max(0,+o.fee||0),pz=Array.isArray(o.prizes)?o.prizes.map(function(x){return Math.max(0,+x||0)}):[];
  return {id:String(o.id),name:String(o.name||'Tournament'),round:+o.round||1,prize:+o.prize||0,fee:f,refee:(o.refee===undefined||o.refee===null)?f:Math.max(0,+o.refee||0),pz:pz,start:s,end:e};
}
/* every tournament / round id must be unique: a repeated id in the list is ignored */
function build(list){var seen={};return (Array.isArray(list)?list:[]).map(norm).filter(function(o){if(!o||seen[o.id])return false;seen[o.id]=1;return true})}
/* $1 hourly tournament: ONE round is listed at any time - the running round, or (idle hour) the next round that opens for entry. Each round is its own tournament id. */
function hc(){var h=CONFIG.hourly||{},pz=Array.isArray(h.prizes)?h.prizes.map(function(x){return Math.max(0,+x||0)}):[600,300,150,100,50];return {on:h.enabled!==false,name:h.name||'$1 Hourly Tournament',fee:h.fee!==undefined?Math.max(0,+h.fee||0):1,prizes:pz,pool:pz.reduce(function(a,b){return a+b},0),P:(+h.period||2)*36e5,A:(+h.active||1)*36e5}}
function hstart(){var h=hc(),k=Math.floor(Date.now()/h.P);return Date.now()<k*h.P+h.A?k*h.P:(k+1)*h.P}   /* start of the listed round */
/* repeating tournaments (CONFIG.schedules): start of the occurrence to list = the running one, otherwise the next one */
function occ(c){
  var Z=(+CONFIG.tz||0)*36e5,H=36e5,D=864e5,now=Date.now(),wk=!(c.day===null||c.day===undefined);
  var d=Math.floor((now+Z)/D);
  if(d*D+c.hour*H-Z>now)d--;
  if(wk){var wd=((d+4)%7+7)%7;d-=((wd-c.day)%7+7)%7}   /* day 0 (1970-01-01) was a Thursday */
  var st=d*D+c.hour*H-Z;
  return now<st+c.hours*H?st:st+(wk?7*D:D);
}
function scheduled(){
  return (Array.isArray(CONFIG.schedules)?CONFIG.schedules:[]).map(function(c){
    var pz=(c.prizes||[]).map(function(x){return Math.max(0,+x||0)}),f=Math.max(0,+c.fee||0),st=occ(c);
    return {id:c.key+'-'+st,name:c.name,round:1,prize:pz.reduce(function(a,b){return a+b},0),fee:f,
            refee:(c.refee===undefined||c.refee===null)?f:Math.max(0,+c.refee||0),pz:pz,start:st,end:st+c.hours*36e5};
  });
}
function sched(){return hourly().concat(scheduled())}
function skey(){return sched().map(function(o){return o.id}).join('|')}
function hourly(){
  var h=hc();if(!h.on)return [];
  var s=hstart();
  return [{id:'h1-'+s,name:h.name,round:1,prize:h.pool,fee:h.fee,refee:h.fee,pz:h.prizes,start:s,end:s+h.A,hr:true}];
}
function rebuild(){var a=sched();HK=a.map(function(o){return o.id}).join('|');T=a.concat(OT)}   /* the $1 tournament is always first */
function hsort(a,b){return (b.hr?1:0)-(a.hr?1:0)||a.start-b.start}
function setTournaments(list){
  OT=build(list);rebuild();
  syncSnap();save();tick(true);refresh();
}
function makeSamples(){
  var k='tradex_trophy_sample_t0',t0=+LS.get(k,0)||0,now=Date.now(),H=36e5;
  if(!t0||now>t0+48*H){t0=now;LS.set(k,t0)}
  var c=t0.toString(36);   /* new sample cycle = new ids, so an old (ended) entry is never revived */
  return [
    {id:'smp-gk-1-'+c,name:'General Knowledge Quiz',round:1,prize:500,fee:5,start:t0,end:t0+24*H},
    {id:'smp-cr-1-'+c,name:'Crypto Quiz Cup',round:1,prize:1000,fee:10,start:t0+10*60e3,end:t0+25*H},
    {id:'smp-mk-1-'+c,name:'Markets Quiz Masters',round:1,prize:2500,fee:25,start:t0+H,end:t0+48*H}
  ];
}
function state(o){var n=Date.now();return n<o.start?'pending':n<o.end?'active':'ended'}

/* ==================== sessions (one per user per tournament entry) ==================== */
var S=[],R=[],seq=0,who='\u0000',shownId=null;
function key(){return 'tradex_trophy_v1_'+(uid()||'guest')}
function load(){
  var u=uid()||'';who=u;
  var o=LS.get(key(),{});S=Array.isArray(o.s)?o.s:[];R=Array.isArray(o.r)?o.r:[];seq=+o.q||0;
  S.forEach(function(s){if(s.seq>seq)seq=s.seq});
  shownId=o.h&&find(o.h)?o.h:null;
}
function sync(){if((uid()||'')!==who)load()}   /* another user logged in / out: load that user's sessions */
function save(){LS.set(key(),{q:seq,s:S,r:R,h:shownId})}
function find(id){for(var i=0;i<S.length;i++)if(S[i].id===id)return S[i];return null}
function tour(id){for(var i=0;i<T.length;i++)if(T[i].id===id)return T[i];return null}
/* the server / admin may change a tournament's name, prize or times: keep the session copy in step */
function syncSnap(){S.forEach(function(s){var t=tour(s.id);if(t){s.name=t.name;s.round=t.round;s.prize=t.prize;s.pz=t.pz;s.refee=t.refee;s.start=t.start;s.end=t.end}})}
function refee(o){return (o.refee===undefined||o.refee===null)?(o.fee||0):o.refee}
function row(o,s){
  var st=state(o);
  return {id:o.id,name:o.name,round:o.round,prize:o.prize,fee:o.fee||0,start:o.start,end:o.end,state:st,
          joined:!!s,bal:s?s.bal:0,seq:s?s.seq:0,att:s?s.att:0,hr:!!o.hr,refee:refee(o),re:!!(s&&CONFIG.reentry&&st!=='ended')};
}
function featured(){
  var l=T.filter(function(t){return state(t)!=='ended'}).sort(hsort);
  return l[0]||null;
}

/* what the dropdown row shows:
   shown   = the entry picked last (while its tournament is not over); otherwise the next tournament / round
             that is still open (so a new round shows "Join" once the previous round has ended)
   entries = only the user's own entries, in the order they were taken (#1, #2 ...)
   arrow   = the entries list is offered only when the user holds MORE THAN ONE entry */
function view(){
  sync();
  var ent=S.slice().sort(function(a,b){return a.seq-b.seq}).map(function(s,i){var r=row(s,s);r.n=i+1;return r});
  var sh=null,s0=shownId&&find(shownId);
  if(s0&&state(s0)!=='ended')sh=row(s0,s0);
  else{var f=featured();if(f){var s1=find(f.id);sh=row(s1||f,s1)}}
  if(!sh&&s0)sh=row(s0,s0);
  if(!sh&&ent.length)sh=ent[ent.length-1];
  var open=T.filter(function(t){return state(t)!=='ended'&&!find(t.id)&&!(sh&&sh.id===t.id)})
            .sort(hsort).map(function(t){return row(t,null)});
  /* others = the user's remaining entries (not the one shown in the row): live ones first, ended last */
  var others=sh&&sh.joined?ent.filter(function(e){return e.id!==sh.id}).sort(function(a,b){var x=a.state==='ended',y=b.state==='ended';return x!==y?(x?1:-1):a.seq-b.seq}):[];
  var arrow=others.length>0;
  return {shown:sh,entries:ent,others:others,open:open,arrow:arrow};
}
function show(id){sync();if(find(id)){shownId=id;save();refresh()}}   /* select an entry for the header row */
function selected(){sync();return shownId}

/* ==================== balance of a session (header.js swaps the trading balance with these) ==================== */
function getBal(id){sync();var s=find(id);return s?s.bal:0}
function saveBal(id,v){sync();var s=find(id);v=rr(+v||0);if(s&&s.bal!==v){s.bal=v;save()}}

/* ==================== server call (optional) ==================== */
var busy={};
function post(path,idk,cb,fail){
  if(!CONFIG.api){cb({});return}
  try{
    fetch(CONFIG.api.replace(/\/$/,'')+path,{method:'POST',credentials:'include',
      headers:{'Content-Type':'application/json','Idempotency-Key':idk},body:'{}'})
    .then(function(r){if(!r.ok)throw new Error('HTTP '+r.status);return r.json().catch(function(){return {}})})
    .then(cb,fail)
  }catch(e){fail()}
}

/* ==================== entry fee (taken from the LIVE balance, which header.js holds) ==================== */
function enough(fee){
  if(!(fee>0))return true;
  var H=window.TradeXHeader,live=H&&H.getLive?+H.getLive()||0:0;
  if(live>=fee)return true;
  var m='Your Live balance is '+usd(live)+' but the entry fee is '+usd(fee)+'. Please deposit to take this entry.';
  if(H&&H.needDeposit)H.needDeposit(m);else say(m,'r');
  return false;
}
function charge(fee,j){
  var H=window.TradeXHeader;if(!H||!H.setLive||!H.getLive)return;
  if(j&&typeof j.live==='number')H.setLive(j.live);else if(fee>0)H.setLive(rr(H.getLive()-fee));
}

/* ==================== join / re-enter ==================== */
function join(id){
  sync();var t=tour(id);
  if(!t){say('Tournament not found','r');return}
  if(state(t)==='ended'){say('This tournament has ended','r');return}
  if(find(id)){say('You have already joined this tournament');return}
  if(!uid()){say('Log in to join a tournament','r');if(typeof go==='function')go('account');return}
  if(busy[id])return;
  if(!enough(t.fee))return;   /* not enough Live balance: deposit popup */
  if(t.fee>0&&typeof confirm==='function'&&!confirm('Join "'+label(t)+'"? The entry fee '+usd(t.fee)+' will be taken from your Live balance and you get a Trophy balance of $'+rr(CONFIG.startBalance).toFixed(2)+'.'))return;
  busy[id]=1;
  post('/'+encodeURIComponent(id)+'/join','TJ-'+id+'-'+uid(),function(j){
    busy[id]=0;
    if(find(id)){refresh();return}
    charge(t.fee,j);   /* entry fee leaves the Live balance */
    var s={id:t.id,name:t.name,round:t.round,prize:t.prize,fee:t.fee,start:t.start,end:t.end,
           bal:rr(CONFIG.startBalance),att:1,seq:++seq,at:Date.now(),ls:state(t),hr:!!t.hr,refee:t.refee,pz:t.pz};
    S.push(s);shownId=s.id;save();refresh();
    var pend=state(t)==='pending';
    say('Joined '+t.name+(t.fee>0?'. Entry fee '+usd(t.fee)+' paid':'')+'. Trophy balance '+'$'+rr(CONFIG.startBalance).toFixed(2)+(pend?'. Trading opens '+fmtTime(t.start):'. Trading is open'),'g');
    note('Tournament joined',t.name+(t.round>1?' (Round '+t.round+')':'')+(t.fee>0?', entry fee '+usd(t.fee):'')+': '+(pend?'trading opens '+fmtTime(t.start)+'.':'trading is open now.'));
  },function(){busy[id]=0;say('Could not reach the server. Not joined.','r')});
}
function reenter(id){
  sync();var s=find(id);
  if(!s){say('Join the tournament first','r');return}
  if(!CONFIG.reentry){say('Re-entry is not allowed','r');return}
  var st0=state(s);
  if(st0==='ended'){say('This tournament has ended','r');return}   /* entry / re-entry stay open until expiry (also while Pending) */
  if(typeof openT!=='undefined'&&openT.some(function(t){return t.tid===id})){say('Close the open positions of this tournament first','r');return}
  if(busy['r'+id])return;
  var fee=refee(tour(id)||s);   /* re-entry fee (Free Friday: first entry free, re-entry $1) */
  if(!enough(fee))return;   /* not enough Live balance: deposit popup */
  if(typeof confirm==='function'&&!confirm('Re-enter "'+label(s)+'"? '+(fee>0?'The entry fee '+usd(fee)+' will be taken from your Live balance and its':'Its')+' Trophy balance goes back to $'+rr(CONFIG.startBalance).toFixed(2)+' (the old balance is not added). Other tournaments are not affected.'))return;
  busy['r'+id]=1;
  post('/'+encodeURIComponent(id)+'/reenter','TR-'+id+'-'+s.att+'-'+uid(),function(j){
    busy['r'+id]=0;
    charge(fee,j);   /* before the balance is reset, so the header cannot write the old balance back */
    s.fee=fee;s.bal=rr(CONFIG.startBalance);s.att++;s.rank=null;s.of=null;save();
    var H=window.TradeXHeader;if(H&&H.reload)H.reload();else refresh();
    say('Re-entered '+s.name+(fee>0?'. Entry fee '+usd(fee)+' paid':'')+'. Trophy balance reset to $'+s.bal.toFixed(2),'g');
    note('Tournament re-entry',s.name+(fee>0?', entry fee '+usd(fee):'')+': Trophy balance reset to $'+s.bal.toFixed(2)+'.');
  },function(){busy['r'+id]=0;say('Could not reach the server. Not re-entered.','r')});
}

/* ==================== trading rules ==================== */
function canTrade(id){
  sync();var s=find(id);
  if(!s)return {ok:false,msg:'Join the tournament first to trade with its Trophy balance'};
  var st=state(s);
  if(st==='pending')return {ok:false,msg:s.name+' starts '+fmtTime(s.start)+'. Trading is not open yet'};
  if(st==='ended')return {ok:false,msg:s.name+' has ended. Trading is closed'};
  return {ok:true,msg:''};
}
/* trades opened while a Trophy balance is selected: allowed only while Active, and tagged with the session */
function wrapOpen(){
  if(typeof window.open_!=='function'||window.open_.__trophy)return;
  var orig=window.open_;
  var w=function(){
    var H=window.TradeXHeader,sel=H&&H.selected?H.selected():null,id=sel&&sel.src==='trophy'?sel.id:null;
    if(id){
      var c=canTrade(id);if(!c.ok){say(c.msg,'r');return}
      /* the position must expire before this tournament ends (EX = the expiration chosen in the order panel) */
      var s0=find(id),xe=(typeof EX!=='undefined'&&EX)?(EX.m==='timer'?Date.now()+EX.s*1000:EX.at):0;
      if(s0&&xe&&xe>s0.end){say(s0.name+' ends '+fmtTime(s0.end)+'. Choose an expiration before it ends','r');return}
    }
    var p=(typeof trades!=='undefined'&&trades.length)?trades[0]:null;
    var r=orig.apply(this,arguments);
    if(id&&typeof trades!=='undefined'&&trades.length&&trades[0]!==p){var s=find(id);trades[0].tid=id;trades[0].att=s?s.att:1}
    return r;
  };
  w.__trophy=true;window.open_=w;
}

/* ==================== history / stats of one session ==================== */
function history(id,allAttempts){
  var s=find(id);if(!s||typeof trades==='undefined')return [];
  return trades.filter(function(t){return t.tid===id&&(allAttempts||t.att===s.att)});
}
function stats(id,allAttempts){
  var s=find(id),h=history(id,allAttempts),o={trades:h.length,open:0,wins:0,losses:0,ties:0,pl:0,balance:s?s.bal:0,profit:s?rr(s.bal-CONFIG.startBalance):0};
  h.forEach(function(t){if(!t.res)o.open++;else if(t.res==='w')o.wins++;else if(t.res==='l')o.losses++;else o.ties++;if(typeof t.pl==='number')o.pl+=t.pl});
  o.pl=rr(o.pl);return o;
}

/* ==================== ranking of one entry ==================== */
/* score = profit of the entry's current attempt (balance - start balance). The position among all players
   can only be known by the server: it calls Trophy.setRank(id, rank, total) and the value is kept per entry. */
function ranking(id){
  sync();var s=find(id);if(!s)return null;var o=stats(id);
  return {id:s.id,name:s.name,round:s.round,attempt:s.att,state:state(s),end:s.end,balance:s.bal,score:o.profit,
          trades:o.trades,wins:o.wins,losses:o.losses,rank:s.rank||null,of:s.of||null};
}
/* $1 tournament prizes: the final Trophy balance at expiry decides the Top 5. The position among all players is known only by the server:
   it calls Trophy.setRank(id, rank, total) after expiry. Rank 1..5 wins hourly.prizes[rank-1] (once). Without a server (CONFIG.api empty) the prize is
   credited to the Live balance here; with a server the server credits it (pass the new Live balance to TradeXHeader.setLive). */
function prizesOf(s){return Array.isArray(s.pz)&&s.pz.length?s.pz:(s.hr?hc().prizes:[])}
/* runs once per entry when its tournament has ended and the server gave the rank: saves the result record, pays the prize (never twice) */
function payout(s){
  if(!s||typeof s.paid==='number'||!s.rank||state(s)!=='ended')return;
  var amt=+prizesOf(s)[s.rank-1]||0;
  s.paid=amt;
  R.push({id:s.id,name:label(s),att:s.att,rank:s.rank,of:s.of||null,balance:s.bal,prize:amt,at:Date.now()});
  save();
  if(amt>0){
    if(!CONFIG.api){var H=window.TradeXHeader;if(H&&H.setLive&&H.getLive)H.setLive(rr(H.getLive()+amt))}
    say('Congratulations! You finished #'+s.rank+' in '+label(s)+' and won '+usd(amt),'g');
    note('Tournament prize',label(s)+': rank #'+s.rank+', prize '+usd(amt)+'.');
  }
}
function setRank(id,rank,of){
  sync();var s=find(id);if(!s)return;
  s.rank=+rank>0?Math.floor(+rank):null;s.of=+of>0?Math.floor(+of):null;save();payout(s);refresh();
}

/* ==================== TOURNAMENTS PAGE (opened by the Trophy icon of the bottom navigation) ====================
   UI ONLY. The list (ACTIVE / COMPLETED), the cards and the details view (INFO / PRIZES / FAQ) are drawn from the real tournament
   data (T, S, state(), prizesOf(), CONFIG). Every Join / Re-enter button calls the existing join(id) / reenter(id): no entry logic lives here.
   All CSS is injected by initPage() and every class starts with tp-  (nothing is added to the HTML file). */
var sec=null,PC='',PG={tab:'act',view:null,dtab:'info',faq:-1,sy:0,pp:1},TPN=0,tpWas=false,PL={};
var TPI='<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg>';
var TPB='<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>';
var TPC='<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m6 9 6 6 6-6"/></svg>';
function pageOn(){return !!sec&&sec.classList.contains('on')}
function openPage(){if(typeof go==='function')go('trophy');else location.hash='#trophy';renderPage()}

/* ---- data helpers (read only) ---- */
function pgFind(id){return tour(id)||find(id)}   /* a listed tournament, or an ended entry of the user that is no longer listed */
function tpLists(){
  var a=[],d=[],seen={};
  T.forEach(function(t){seen[t.id]=1;(state(t)==='ended'?d:a).push(t)});
  S.forEach(function(s){if(!seen[s.id]&&state(s)==='ended'){seen[s.id]=1;d.push(s)}});
  a.sort(function(x,y){if(!!x.hr!==!!y.hr)return x.hr?-1:1;return x.start-y.start});
  d.sort(function(x,y){return y.end-x.end});
  return {a:a,d:d};
}
function tpTheme(o){
  var m=/^(evening|saturday|weekly|friday)-/.exec(String(o.id)),k=o.hr?'h':m?m[1]:(o.fee>0?'':'f');
  var P={h:['#1d4ed8','#7c3aed'],evening:['#ea580c','#dc2626'],saturday:['#059669','#16a34a'],weekly:['#0891b2','#2563eb'],friday:['#9333ea','#db2777'],f:['#9333ea','#db2777']};
  if(k&&P[k])return P[k];
  var X=[['#1d4ed8','#0ea5e9'],['#b45309','#f59e0b'],['#be123c','#f43f5e'],['#0f766e','#14b8a6']],n=0,s=String(o.name||''),i;
  for(i=0;i<s.length;i++)n=(n*31+s.charCodeAt(i))%9973;
  return X[n%X.length];
}
function tpDur(o){
  var m=Math.round((o.end-o.start)/6e4),d,h,n,p=[];
  if(!(m>0))return '-';
  d=Math.floor(m/1440);h=Math.floor(m%1440/60);n=m%60;
  if(!h&&!n)return d+(d===1?' day':' days');
  if(d)p.push(d+(d===1?' day':' days'));
  if(h)p.push(h+(h===1?' hour':' hours'));
  if(n)p.push(n+' min');
  return p.join(' ');
}
function tpCd(x){
  var s=Math.max(0,Math.ceil(x/1000)),d=Math.floor(s/86400),h=Math.floor(s%86400/3600),m=Math.floor(s%3600/60),c=s%60;
  function z(v){return v<10?'0'+v:''+v}
  return (d?d+'d ':'')+z(h)+':'+z(m)+':'+z(c);
}
function tpDate(ts){var d=new Date(ts);return d.toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})+', '+d.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'})}
function tpOrd(n){var a=n%100,b=n%10;return n+((a>=11&&a<=13)?'th':b===1?'st':b===2?'nd':b===3?'rd':'th')}
function tpFee(x){return x>0?usd(x):'Free'}

/* ---- 3D style trophy (inline SVG, no external image) ----
   Every prize tier has its own cup design (shape, metal, finish, gems). A higher prize pool gets a more luxurious cup.
     <750 Bronze goblet  ·  750+ Chrome silver  ·  1,100+ Polished gold  ·  1,500+ Rose gold tulip + ruby
     2,200+ Gold loving cup + sapphire band  ·  3,000+ Emerald gold urn + laurel  ·  7,000+ Diamond crystal crown cup
   Only the cup itself changes: its size, position and the banner around it stay the same. Tier limits: TPT_MIN. */
var TPT_MIN=[0,750,1100,1500,2200,3000,7000];
var TPM={   /* horizontal metal finishes: dark edge, light, mid, mirror highlight, mid, dark edge */
  bronze:['#4a230a','#d9955a','#8f4f1f','#ffdcb8','#b06a32','#3b1c08'],
  silver:['#3a4350','#f8fafc','#9aa4b2','#ffffff','#c9d2dd','#2f3742'],
  gold:  ['#6b3f00','#ffe27a','#d99a00','#fffbe0','#e8b10e','#5c3500'],
  rose:  ['#5e231b','#ffc6b3','#c47561','#fff0ea','#dc907a','#4f1c15'],
  plat:  ['#5b6577','#ffffff','#c7d0dc','#ffffff','#e6ebf2','#4a5465']
};
function tpTier(p){p=+p||0;var n=0;for(var j=0;j<TPT_MIN.length;j++)if(p>=TPT_MIN[j])n=j;return n}
function tpTrophy(i,p){
  var a='tpg'+i,n=tpTier(p),D='',B='';
  function u(s){return 'url(#'+a+s+')'}
  function lg(id,c,x2,y2,op){D+='<linearGradient id="'+a+id+'" x1="0" y1="0" x2="'+x2+'" y2="'+y2+'">'+c.map(function(v,k){return '<stop offset="'+(c.length>1?(k/(c.length-1)).toFixed(3):0)+'" stop-color="'+v+'"'+(op?' stop-opacity="'+op[k]+'"':'')+'/>'}).join('')+'</linearGradient>'}
  function metal(id,f){lg(id,TPM[f],1,0)}
  function el(t,at){return '<'+t+' '+at+'/>'}
  function glint(x,y,r,o){return '<circle cx="'+x+'" cy="'+y+'" r="'+(r*.9)+'" fill="'+u('r')+'" opacity="'+o+'"/>'
    +'<path d="M'+x+' '+(y-r)+'Q'+x+' '+y+' '+(x+r*.35)+' '+y+'Q'+x+' '+y+' '+x+' '+(y+r)+'Q'+x+' '+y+' '+(x-r*.35)+' '+y+'Q'+x+' '+y+' '+x+' '+(y-r)+'Z" fill="#fff" opacity="'+o+'"/>'
    +'<path d="M'+(x-r*.6)+' '+y+'Q'+x+' '+y+' '+x+' '+(y-r*.18)+'Q'+x+' '+y+' '+(x+r*.6)+' '+y+'Q'+x+' '+y+' '+x+' '+(y+r*.18)+'Q'+x+' '+y+' '+(x-r*.6)+' '+y+'Z" fill="#fff" opacity="'+o+'"/>'}
  function star(cx,cy,R,f,st){var d='',k,an,q;for(k=0;k<10;k++){an=Math.PI*k/5-Math.PI/2;q=k%2?R*.42:R;d+=(k?'L':'M')+(cx+q*Math.cos(an)).toFixed(2)+' '+(cy+q*Math.sin(an)).toFixed(2)}return '<path d="'+d+'Z" fill="'+f+'"'+(st?' stroke="'+st+'" stroke-width="1.2" stroke-linejoin="round"':'')+'/>'}
  function body(d,f){return el('path','d="'+d+'" fill="'+f+'"')+el('path','d="'+d+'" fill="'+u('v')+'"')}
  function hand(d,w,f,edge){return (edge?el('path','d="'+d+'" fill="none" stroke="'+edge+'" stroke-width="'+(w+1.6)+'" stroke-linecap="round" stroke-linejoin="round"'):'')
    +el('path','d="'+d+'" fill="none" stroke="'+f+'" stroke-width="'+w+'" stroke-linecap="round" stroke-linejoin="round"')
    +el('path','d="'+d+'" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="'+(w*.22).toFixed(2)+'" stroke-linecap="round" transform="translate(-.6 -.6)"')}
  /* shared defs: vertical 3D shade, mirror highlight, glint glow */
  lg('v',['#000','#000','#000'],0,1,[0,.08,.38]);
  lg('w',['#fff','#fff'],1,0,[.95,0]);
  D+='<radialGradient id="'+a+'r"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>';
  B+=el('ellipse','cx="60" cy="123" rx="36" ry="3.6" fill="#000" opacity=".45"');

  if(n===0){ /* ---------- BRONZE: plain goblet ---------- */
    metal('m','bronze');lg('k',['#7a4b2a','#3b2414','#1f120a'],0,1);
    B+=el('rect','x="38" y="111" width="44" height="12" rx="2" fill="'+u('k')+'"')
      +el('rect','x="44" y="104" width="32" height="7" rx="1.5" fill="'+u('m')+'"')
      +el('path','d="M56 70h8l3 34H53z" fill="'+u('m')+'"')+el('ellipse','cx="60" cy="86" rx="5.5" ry="2.2" fill="'+u('m')+'"')
      +hand('M35 22c-10 0-14 4-12 12 2 8 8 12 14 14',4,u('m'))+hand('M85 22c10 0 14 4 12 12-2 8-8 12-14 14',4,u('m'))
      +body('M33 14h54c0 30-11 52-27 56C44 66 33 44 33 14z',u('m'))
      +el('path','d="M40 19h6c0 18 3 32 9 43-9-6-15-22-15-43z" fill="'+u('w')+'" opacity=".55"')
      +el('rect','x="31" y="11" width="58" height="5" rx="2.5" fill="'+u('m')+'"')
      +glint(45,13,5,.55);
  }
  else if(n===1){ /* ---------- CHROME SILVER: slender cup, angular handles, star ---------- */
    metal('m','silver');lg('k',['#4b5563','#1f2937','#0b1018'],0,1);
    B+=el('path','d="M36 112h48l4 8a2 2 0 0 1-2 3H34a2 2 0 0 1-2-3z" fill="'+u('k')+'"')
      +el('rect','x="36" y="111" width="48" height="1.6" fill="'+u('m')+'"')
      +el('rect','x="44" y="104" width="32" height="7" rx="2" fill="'+u('m')+'"')
      +el('path','d="M57 76h6l2 28h-10z" fill="'+u('m')+'"')
      +el('ellipse','cx="60" cy="88" rx="6.5" ry="2.6" fill="'+u('m')+'"')+el('ellipse','cx="60" cy="96" rx="4.5" ry="1.9" fill="'+u('m')+'"')
      +hand('M37 16H22l3 18c1 6 6 10 13 12',4.5,u('m'),'#2f3742')+hand('M83 16h15l-3 18c-1 6-6 10-13 12',4.5,u('m'),'#2f3742')
      +body('M35 10h50l-3 34c-2 18-10 30-22 34-12-4-20-16-22-34z',u('m'))
      +el('path','d="M41 14h6l-1 30c0 10 3 18 8 25-8-4-13-14-13-27z" fill="'+u('w')+'" opacity=".75"')
      +el('path','d="M76 14h2.2l-2.4 30c-.6 7-2.4 12-5 16 1.6-5 2.6-10 3.2-16z" fill="#fff" opacity=".45"')
      +star(60,36,9.5,'#ffffff','#9aa4b2')
      +el('rect','x="33" y="7" width="54" height="6" rx="3" fill="'+u('m')+'"')+el('rect','x="35" y="7.6" width="50" height="1.4" rx=".7" fill="#fff" opacity=".8"')
      +glint(44,9,6,.9)+glint(79,40,4,.7);
  }
  else if(n===2){ /* ---------- POLISHED GOLD: classic championship cup ---------- */
    metal('m','gold');lg('k',['#475569','#1e293b','#0b1220'],0,1);
    B+=el('path','d="M34 112h52v8a3 3 0 0 1-3 3H37a3 3 0 0 1-3-3z" fill="'+u('k')+'"')
      +el('rect','x="34" y="112" width="52" height="1.8" fill="'+u('m')+'"')
      +el('rect','x="42" y="102" width="36" height="10" rx="2" fill="'+u('m')+'"')
      +el('path','d="M54 84h12l3 18H51z" fill="'+u('m')+'"')+el('ellipse','cx="60" cy="90" rx="7.5" ry="3" fill="'+u('m')+'"')
      +hand('M30 22H21c-6 0-8 4-7 10 2 14 10 22 21 26',5.5,u('m'),'#6b3f00')+hand('M90 22h9c6 0 8 4 7 10-2 14-10 22-21 26',5.5,u('m'),'#6b3f00')
      +body('M30 12h60v26c0 26-13 40-30 46C43 78 30 64 30 38z',u('m'))
      +el('path','d="M37 17h8v24c0 12 5 21 11 28-11-5-19-17-19-31z" fill="'+u('w')+'" opacity=".8"')
      +el('path','d="M81 18h3v20c0 9-2 16-6 22 2-7 3-13 3-22z" fill="#fff" opacity=".35"')
      +star(60,40,12,'#fff6cc','#b77900')
      +el('rect','x="27" y="9" width="66" height="7" rx="3.5" fill="'+u('m')+'"')+el('rect','x="29" y="9.7" width="62" height="1.6" rx=".8" fill="#fff" opacity=".85"')
      +glint(40,11,7,.95)+glint(84,30,4.5,.8)+glint(52,96,3.5,.7);
  }
  else if(n===3){ /* ---------- ROSE GOLD TULIP + RUBY ---------- */
    metal('m','rose');lg('k',['#5a2a3e','#2a0f1c','#14060d'],0,1);lg('j',['#ffb3c0','#e11d48','#7f1028'],1,1);
    B+=el('rect','x="37" y="116" width="46" height="7" rx="2" fill="'+u('k')+'"')
      +el('rect','x="37" y="115" width="46" height="1.6" fill="'+u('m')+'"')
      +el('rect','x="42" y="107" width="36" height="8" rx="2" fill="'+u('m')+'"')
      +el('path','d="M56 80h8l2 27H54z" fill="'+u('m')+'"')
      +el('ellipse','cx="60" cy="88" rx="6.5" ry="2.2" fill="'+u('m')+'"')+el('ellipse','cx="60" cy="99" rx="6.5" ry="2.2" fill="'+u('m')+'"')
      +el('circle','cx="60" cy="93.5" r="2.6" fill="'+u('j')+'" stroke="#ffe1d8" stroke-width=".7"')
      +hand('M33 22c-10-2-16 3-15 10 1 9 9 13 15 17',4.5,u('m'),'#5e231b')+hand('M87 22c10-2 16 3 15 10-1 9-9 13-15 17',4.5,u('m'),'#5e231b')
      +hand('M18 32c-3-1-5 2-3 4',2.2,u('m'))+hand('M102 32c3-1 5 2 3 4',2.2,u('m'))
      +body('M30 16Q37.5 7 45 14Q52.5 7 60 14Q67.5 7 75 14Q82.5 7 90 16c0 30-10 52-30 64C40 68 30 46 30 16z',u('m'))
      +el('path','d="M30 16Q37.5 7 45 14Q52.5 7 60 14Q67.5 7 75 14Q82.5 7 90 16" fill="none" stroke="#fff0ea" stroke-width="1.6" stroke-linecap="round"')
      +el('path','d="M37 20c3 0 6 1 8 2 0 18 3 32 10 44-11-8-18-24-18-46z" fill="'+u('w')+'" opacity=".75"')
      +el('ellipse','cx="60" cy="42" rx="8.5" ry="10.5" fill="#ffe1d8"')+el('ellipse','cx="60" cy="42" rx="7" ry="9" fill="'+u('j')+'"')
      +el('ellipse','cx="57.5" cy="38" rx="2.6" ry="3.6" fill="#fff" opacity=".6"')
      +glint(45,13,6,.9)+glint(80,36,4.5,.8)+glint(64,46,3,.9);
  }
  else if(n===4){ /* ---------- GOLD LOVING CUP + SAPPHIRE BAND ---------- */
    metal('m','gold');lg('k',['#1e3a8a','#0f1f55','#060c26'],0,1);lg('j',['#bfdbfe','#2563eb','#172554'],1,1);lg('s',['#1e3a8a','#3b82f6','#1d4ed8','#93c5fd','#1e40af'],1,0);
    B+=el('rect','x="34" y="116" width="52" height="7" rx="2" fill="'+u('k')+'"')
      +el('rect','x="34" y="115" width="52" height="1.8" fill="'+u('m')+'"')+el('rect','x="34" y="121.3" width="52" height="1.2" fill="'+u('m')+'" opacity=".8"')
      +el('rect','x="40" y="106" width="40" height="9" rx="2" fill="'+u('m')+'"')
      +el('path','d="M54 82h12l2 24H52z" fill="'+u('m')+'"')+el('ellipse','cx="60" cy="92" rx="8" ry="3" fill="'+u('m')+'"')
      +el('circle','cx="60" cy="92" r="2.4" fill="'+u('j')+'" stroke="#fff" stroke-opacity=".7" stroke-width=".6"')
      +hand('M28 18c-14 0-20 6-19 15 1 11 10 18 22 22',6,u('m'),'#5c3500')+hand('M92 18c14 0 20 6 19 15-1 11-10 18-22 22',6,u('m'),'#5c3500')
      +body('M26 12h68v20c0 28-16 44-34 50C42 76 26 60 26 32z',u('m'))
      +el('path','d="M26.6 40h66.8c-.8 5-2.4 9-4.4 13H31c-2-4-3.6-8-4.4-13z" fill="'+u('s')+'"')
      +el('path','d="M26.6 40h66.8M31 53h58" stroke="'+u('m')+'" stroke-width="1.6"')
      +[42,60,78].map(function(x){return el('circle','cx="'+x+'" cy="46.5" r="2.8" fill="'+u('j')+'" stroke="#fff3c4" stroke-width=".9"')+el('circle','cx="'+(x-.9)+'" cy="45.6" r=".9" fill="#fff"')}).join('')
      +el('path','d="M33 16h7v22c0 14 6 26 14 36-14-8-21-22-21-40z" fill="'+u('w')+'" opacity=".75"')
      +star(60,26,8,'#fff6cc','#b77900')
      +el('rect','x="23" y="9" width="74" height="7" rx="3.5" fill="'+u('m')+'"')+el('rect','x="25" y="9.7" width="70" height="1.6" rx=".8" fill="#fff" opacity=".85"')
      +glint(38,11,7,.95)+glint(88,24,5,.85)+glint(70,46,3.5,.9)+glint(48,104,3,.7);
  }
  else if(n===5){ /* ---------- EMERALD GOLD URN + LAUREL ---------- */
    metal('m','gold');lg('k',['#3a3f47','#16181c','#050607'],0,1);lg('j',['#a7f3d0','#10b981','#064e3b'],1,1);lg('e',['#064e3b','#34d399','#047857','#a7f3d0','#065f46'],1,0);
    var lv='';
    for(var q=0;q<7;q++){var an=(118+q*13)*Math.PI/180,x=60+27*Math.cos(an),y=50+27*Math.sin(an),rot=(118+q*13+90),x2=120-x;
      lv+=el('ellipse','cx="'+x.toFixed(1)+'" cy="'+y.toFixed(1)+'" rx="4" ry="1.7" transform="rotate('+rot.toFixed(0)+' '+x.toFixed(1)+' '+y.toFixed(1)+')" fill="#ffe08a" stroke="#9a6400" stroke-width=".4"')
         +el('ellipse','cx="'+x2.toFixed(1)+'" cy="'+y.toFixed(1)+'" rx="4" ry="1.7" transform="rotate('+(-rot).toFixed(0)+' '+x2.toFixed(1)+' '+y.toFixed(1)+')" fill="#ffe08a" stroke="#9a6400" stroke-width=".4"')}
    B+=el('rect','x="32" y="117" width="56" height="6" rx="1.5" fill="'+u('k')+'"')+el('rect','x="32" y="116" width="56" height="1.6" fill="'+u('m')+'"')
      +el('path','d="M36 119.5c8-1.5 14 1.5 22 0s16 1.5 26-.5" fill="none" stroke="#fff" stroke-opacity=".12" stroke-width=".7"')
      +el('rect','x="37" y="110" width="46" height="6" rx="1.5" fill="'+u('k')+'"')+el('rect','x="37" y="109" width="46" height="1.5" fill="'+u('m')+'"')
      +el('rect','x="50" y="118.4" width="20" height="3.6" rx=".8" fill="'+u('m')+'"')
      +el('rect','x="43" y="103" width="34" height="6" rx="1.5" fill="'+u('m')+'"')
      +el('path','d="M55 84h10l3 19H52z" fill="'+u('m')+'"')+el('ellipse','cx="60" cy="90" rx="7.5" ry="3" fill="'+u('m')+'"')
      +el('circle','cx="60" cy="90" r="2.4" fill="'+u('j')+'" stroke="#fff" stroke-opacity=".7" stroke-width=".6"')
      +hand('M34 20c-12-4-20 2-18 12 2 9 10 12 16 10',5,u('m'),'#5c3500')+hand('M86 20c12-4 20 2 18 12-2 9-10 12-16 10',5,u('m'),'#5c3500')
      +el('circle','cx="17.5" cy="31" r="2.6" fill="'+u('m')+'"')+el('circle','cx="102.5" cy="31" r="2.6" fill="'+u('m')+'"')
      +body('M30 10h60c-1 5-5 8-5 14 0 8 7 13 7 24 0 18-14 30-32 36-18-6-32-18-32-36 0-11 7-16 7-24 0-6-4-9-5-14z',u('m'))
      +el('path','d="M35.4 19h49.2c-.4 1.4-.6 3-.6 5H36c0-2-.2-3.6-.6-5z" fill="'+u('e')+'"')
      +el('path','d="M35.4 19h49.2M36 24h48" stroke="#fff3c4" stroke-width=".8"')
      +lv
      +el('path','d="M36 27c4 0 6 2 6 6-4 6-6 12-4 20 2 10 8 18 16 24-16-6-24-18-24-30 0-10 6-14 6-20z" fill="'+u('w')+'" opacity=".7"')
      +el('polygon','points="53,36 67,36 71,40 71,52 67,56 53,56 49,52 49,40" fill="'+u('j')+'" stroke="'+u('m')+'" stroke-width="2"')
      +el('polygon','points="55.5,40 64.5,40 67,42.5 67,49.5 64.5,52 55.5,52 53,49.5 53,42.5" fill="#6ee7b7" opacity=".45"')
      +el('path','d="M53 36l2.5 4M67 36l-2.5 4M71 52l-4-2.5M49 52l4-2.5" stroke="#d1fae5" stroke-opacity=".6" stroke-width=".6"')
      +el('rect','x="28" y="7" width="64" height="6" rx="3" fill="'+u('m')+'"')+el('rect','x="30" y="7.6" width="60" height="1.4" rx=".7" fill="#fff" opacity=".85"')
      +glint(38,9,7.5,1)+glint(86,46,5,.85)+glint(56,40,3.5,.95)+glint(14,62,3,.7)+glint(106,58,3,.7);
  }
  else{ /* ---------- DIAMOND CRYSTAL CROWN CUP (platinum + gold) ---------- */
    metal('m','plat');metal('g','gold');lg('k',['#2e2250','#140d2a','#07040f'],0,1);
    lg('f1',['#ffffff','#e0f2fe'],1,1);lg('f2',['#dbeafe','#93c5fd'],1,1);lg('f3',['#f5f3ff','#a5b4fc'],1,1);lg('f4',['#ecfeff','#67e8f9'],0,1);lg('f5',['#ffffff','#c7d2fe'],0,1);
    var T=[[28,14],[44,14],[60,14],[76,14],[92,14]],M=[[34,44],[47,47.5],[60,49.5],[73,47.5],[86,44]],Z=[60,82],F=['f1','f2','f5','f3'],L=['f4','f3','f2','f1'];
    function pt(c){return c[0]+','+c[1]}
    var fc='';
    for(var k=0;k<4;k++){
      fc+=el('polygon','points="'+[T[k],T[k+1],M[k+1],M[k]].map(pt).join(' ')+'" fill="'+u(F[k])+'" stroke="#fff" stroke-opacity=".75" stroke-width=".6" stroke-linejoin="round"');
      fc+=el('polygon','points="'+[M[k],M[k+1],Z].map(pt).join(' ')+'" fill="'+u(L[k])+'" stroke="#fff" stroke-opacity=".75" stroke-width=".6" stroke-linejoin="round"');
    }
    B+=el('rect','x="30" y="117" width="60" height="6" rx="2" fill="'+u('k')+'"')+el('rect','x="30" y="116" width="60" height="1.8" fill="'+u('g')+'"')+el('rect','x="30" y="121.6" width="60" height="1.2" fill="'+u('g')+'"')
      +[41,49,57,65,73,81].map(function(x){return el('circle','cx="'+x+'" cy="119.6" r="1.1" fill="#fff"')}).join('')
      +el('rect','x="36" y="110" width="48" height="6" rx="1.5" fill="'+u('m')+'"')+el('rect','x="36" y="109.2" width="48" height="1.4" fill="'+u('g')+'"')
      +el('rect','x="43" y="103" width="34" height="6.4" rx="1.5" fill="'+u('g')+'"')
      +el('path','d="M55 82h10l3 21H52z" fill="'+u('g')+'"')
      +el('polygon','points="60,85 66,91 60,98 54,91" fill="'+u('f2')+'" stroke="#fff" stroke-width=".8"')+el('polygon','points="60,85 62.5,91 57.5,91" fill="#fff" opacity=".7"')
      +hand('M30 22H20c-6 0-9 5-7 11 3 12 10 19 20 23',6,u('m'),'#4a5465')+hand('M90 22h10c6 0 9 5 7 11-3 12-10 19-20 23',6,u('m'),'#4a5465')
      +el('path','d="M30 22H20c-6 0-9 5-7 11 3 12 10 19 20 23M90 22h10c6 0 9 5 7 11-3 12-10 19-20 23" fill="none" stroke="'+u('g')+'" stroke-width="1.2" stroke-linecap="round"')
      +fc
      +el('polygon','points="'+[T[0],T[1],M[1],M[0]].map(pt).join(' ')+'" fill="#fff" opacity=".45"')
      +el('path','d="M34 44 60 82 86 44" fill="none" stroke="'+u('g')+'" stroke-width="1.2" stroke-linejoin="round"')
      +el('path','d="M26 11L34 3L40.5 10L47 2.5L53.5 10L60 1.5L66.5 10L73 2.5L79.5 10L86 3L94 11Z" fill="'+u('g')+'"')
      +[[34,3],[47,2.5],[60,1.5],[73,2.5],[86,3]].map(function(c){return el('circle','cx="'+c[0]+'" cy="'+(c[1]+.6)+'" r="1.7" fill="#fff" stroke="#fde68a" stroke-width=".5"')}).join('')
      +el('rect','x="26" y="10" width="68" height="6" rx="2" fill="'+u('g')+'"')+el('rect','x="28" y="10.6" width="64" height="1.3" rx=".6" fill="#fff" opacity=".85"')
      +[36,48,60,72,84].map(function(x,k){return el('circle','cx="'+x+'" cy="13.4" r="1.7" fill="'+u(k%2?'f3':'f2')+'" stroke="#fff" stroke-width=".5"')}).join('')
      +glint(48,26,8,1)+glint(72,38,5,.95)+glint(60,1.5,5,.9)+glint(12,16,5,.9)+glint(108,22,4.5,.85)+glint(16,72,3.5,.8)+glint(104,66,4,.8)+glint(96,104,3,.7);
  }
  /* ---------- pedestal the cup stands on (one per tier) ---------- */
  var P='',PS=[
    /* side colors (horizontal), top colors (vertical), rim color, kind */
    [['#2a170b','#7a4b2a','#4a2c17','#a06a42','#3b2212','#1f1108'],['#8a5a36','#4a2c17'],'#c27a3e','block'],
    [['#2b313b','#8b95a3','#5a6472','#c3cad3','#6b7583','#252b33'],['#aeb6c1','#5f6875'],'#e2e8f0','round'],
    [['#050608','#3a3f47','#16181c','#5b616b','#1e2126','#030405'],['#4b5058','#121418'],'#f5c542','round'],
    [['#4a0f22','#c2416b','#8a1c3f','#f08aa8','#9b2448','#3a0b1a'],['#f9a8c0','#9d174d'],'#ffd27a','cushion'],
    [['#0a1440','#2f4fb8','#16297a','#5b7fe0','#1e3a8a','#060d2c'],['#3b5bcc','#0f1f5c'],'#f5c542','round'],
    [['#022c22','#0f766e','#064e3b','#34d399','#065f46','#011c16'],['#2fbf8f','#064e3b'],'#f5c542','round'],
    [['#3b2a6e','#c7d2fe','#7c83d6','#ffffff','#a5b4fc','#2e2257'],['#ffffff','#a5b4fc'],'#fde68a','crystal']][n];
  lg('ps',PS[0],1,0);lg('pt',PS[1],0,1);
  if(PS[3]==='cushion'){
    P+=el('ellipse','cx="60" cy="146" rx="44" ry="3.5" fill="#000" opacity=".35"')
      +el('path','d="M12 133c0-7 16-9 48-9s48 2 48 9c0 7-3 10-9 11-11 2-27 3-39 3s-28-1-39-3c-6-1-9-4-9-11z" fill="'+u('ps')+'"')
      +el('ellipse','cx="60" cy="129.5" rx="44" ry="5.5" fill="'+u('pt')+'" opacity=".9"')
      +el('path','d="M16 133c10 4 26 5 44 5s34-1 44-5" fill="none" stroke="'+PS[2]+'" stroke-width="1.2" stroke-dasharray="2 1.6"')
      +el('circle','cx="60" cy="131" r="1.4" fill="'+PS[2]+'"')
      +el('path','d="M13 135l-3 8M107 135l3 8" stroke="'+PS[2]+'" stroke-width="1.6" stroke-linecap="round"')
      +el('circle','cx="10" cy="144" r="1.8" fill="'+PS[2]+'"')+el('circle','cx="110" cy="144" r="1.8" fill="'+PS[2]+'"');
  }else if(PS[3]==='block'){
    P+=el('ellipse','cx="60" cy="147" rx="46" ry="3" fill="#000" opacity=".35"')
      +el('path','d="M16 130h88l4 16H12z" fill="'+u('ps')+'"')
      +el('path','d="M20 125h80l4 5H16z" fill="'+u('pt')+'"')
      +el('rect','x="16" y="129.4" width="88" height="1.2" fill="'+PS[2]+'" opacity=".7"')
      +el('path','d="M24 137c12-1.5 22 1 34 0s26 1.5 40-.5" fill="none" stroke="#000" stroke-opacity=".25" stroke-width=".7"');
  }else{
    P+=el('ellipse','cx="60" cy="147" rx="48" ry="3" fill="#000" opacity=".35"')
      +(PS[3]==='crystal'?'<radialGradient id="'+a+'pg"><stop offset="0" stop-color="#e0e7ff" stop-opacity=".75"/><stop offset="1" stop-color="#e0e7ff" stop-opacity="0"/></radialGradient>'.replace(/.*/,function(x){D+=x;return ''})+el('ellipse','cx="60" cy="128" rx="58" ry="14" fill="'+u('pg')+'"'):'')
      +el('path','d="M14 129v12a46 5.5 0 0 0 92 0v-12z" fill="'+u('ps')+'"')
      +el('path','d="M14 141a46 5.5 0 0 0 92 0" fill="none" stroke="'+PS[2]+'" stroke-width="1.3"')
      +el('ellipse','cx="60" cy="129" rx="46" ry="5.5" fill="'+u('pt')+'"')
      +el('ellipse','cx="60" cy="129" rx="46" ry="5.5" fill="none" stroke="'+PS[2]+'" stroke-width="1.3"')
      +el('ellipse','cx="60" cy="129" rx="40" ry="4.2" fill="none" stroke="#fff" stroke-opacity=".22" stroke-width=".6"')
      +(n===5?el('path','d="M20 134c10 3 18-1 30 2s22 3 34 0 14 1 20-1" fill="none" stroke="#a7f3d0" stroke-opacity=".35" stroke-width=".7"'):'')
      +(n===2?el('path','d="M22 135c9 2 16-2 27 1s20 3 31-1 15 2 22 0" fill="none" stroke="#fff" stroke-opacity=".18" stroke-width=".7"'):'')
      +(n===4||n===6?[22,34,47,60,73,86,98].map(function(x){return el('circle','cx="'+x+'" cy="'+(135+5.5*Math.sqrt(1-Math.pow((x-60)/46,2))).toFixed(1)+'" r="1" fill="'+(n===6?'#fff':PS[2])+'"')}).join(''):'')
      +(n===6?glint(20,130,4,.9)+glint(100,136,3.5,.85):'');
  }
  return '<svg class="tp-tr" viewBox="0 0 120 140" aria-hidden="true" focusable="false"><defs>'+D+'</defs><g transform="translate(0 123) scale(1 .63) translate(0 -123)">'+P+'</g><g transform="translate(0 6)">'+B+'</g></svg>';
}
function tpBadge(o){
  var st=state(o);
  if(st==='active')return '<span class="tp-bg act"><i></i>ACTIVE NOW</span>';
  if(st==='pending')return '<span class="tp-bg pnd">UNTIL START: <b data-tp-cd="'+o.start+'"></b></span>';
  return '<span class="tp-bg end">COMPLETED</span>';
}
function tpBanner(o,lg){
  var th=tpTheme(o),i=TPN++;
  return '<div class="tp-bn'+(lg?' lg':'')+'" style="--tp-a:'+th[0]+';--tp-b:'+th[1]+'"><i class="tp-ry"></i>'
    +'<div class="tp-bt">'+tpBadge(o)+(find(o.id)?'<span class="tp-jn">JOINED</span>':'<span></span>')+'</div>'
    +'<div class="tp-tw">'+tpTrophy(i,o.prize)+'</div>'
    +'<div class="tp-bb"><div class="tp-nm">'+esc(label(o))+'</div><div class="tp-pz"><small>PRIZE POOL</small><b>'+esc(usd(o.prize))+'</b></div></div></div>';
}

/* ---- list page ---- */
function tpCard(o){
  return '<article class="tp-c'+(state(o)==='ended'?' tp-done':'')+'">'+tpBanner(o,false)
    +'<div class="tp-ic"><div><small>ENTRY FEE</small><b>'+esc(tpFee(o.fee))+'</b></div><i class="tp-dv"></i><div><small>DURATION</small><b>'+esc(tpDur(o))+'</b></div></div>'
    +'<div class="tp-ca"><button type="button" class="tp-db" data-pa="det" data-id="'+esc(o.id)+'">Details'+TPI+'</button></div></article>';
}
function tpList(){
  TPN=0;
  var L=tpLists(),dn=PG.tab==='done',arr=dn?L.d:L.a;
  var h='<div class="tp"><h2 class="tp-t">Tournaments</h2><div class="tp-tabs" role="tablist">'
    +'<button type="button" role="tab" aria-selected="'+(!dn)+'" class="tp-tab'+(dn?'':' on')+'" data-pa="tab" data-v="act">Active <em>'+L.a.length+'</em></button>'
    +'<button type="button" role="tab" aria-selected="'+dn+'" class="tp-tab'+(dn?' on':'')+'" data-pa="tab" data-v="done">Completed <em>'+L.d.length+'</em></button></div>'
    +(dn?'<h3 class="tp-sh" style="margin-bottom:14px">Finished tournaments</h3>':'<h3 class="tp-sh tp-shc">Available for participation ('+L.a.length+')</h3>');
  if(!arr.length)h+='<div class="tp-em">'+(dn?'No completed tournaments yet.':'No tournaments are open right now.')+'</div>';
  else{h+='<div class="tp-gr">';arr.forEach(function(t){h+=tpCard(t)});h+='</div>'}
  return h+'</div>';
}

/* ---- details page ---- */
function tpAct(o){
  var st=state(o),s=find(o.id),rf=refee(o);
  if(st==='ended')return '<button type="button" class="tp-jb" disabled>Tournament ended</button>';
  if(!s)return '<button type="button" class="tp-jb" data-pa="join" data-id="'+esc(o.id)+'">Join now \u2014 '+esc(tpFee(o.fee))+'</button>';
  if(CONFIG.reentry)return '<button type="button" class="tp-jb re" data-pa="re" data-id="'+esc(o.id)+'">Re-enter \u2014 '+esc(tpFee(rf))+'</button>';
  return '<button type="button" class="tp-jb" disabled>Joined</button>';
}
function tpMe(s){
  var c=[['TROPHY BALANCE',usd(s.bal)],['ATTEMPT','#'+s.att]];
  if(s.rank)c.push(['YOUR RANK','#'+s.rank+(s.of?' of '+s.of:'')]);
  if(typeof s.paid==='number'&&s.paid>0)c.push(['PRIZE WON',usd(s.paid),1]);
  return '<div class="tp-me">'+c.map(function(x){return '<div><small>'+x[0]+'</small><b'+(x[2]?' class="g"':'')+'>'+esc(x[1])+'</b></div>'}).join('')+'</div>';
}
function tpDesc(o){
  var L=[],B=rr(CONFIG.startBalance).toFixed(2),h=hc(),pz=prizesOf(o);
  if(o.hr){var p=h.P/36e5,a=h.A/36e5;L.push('A new round starts every '+p+' hour'+(p===1?'':'s')+' and trading is open for '+a+' hour'+(a===1?'':'s')+' of each round.')}
  L.push('Every entry gets its own Trophy balance of $'+B+'. Entry stays open until the tournament ends. If it has not started yet your entry is Pending and trading opens at the start time.');
  L.push('You can trade with the Trophy balance only while the tournament is Active. A position must expire before the tournament ends.');
  if(CONFIG.reentry)L.push('Re-entering resets only this tournament\'s Trophy balance to $'+B+' (the old balance is not added) and starts a new attempt.');
  L.push('Entries are ranked by their Trophy balance when the tournament ends. The final positions come from the server.');
  if(pz.length)L.push('Prizes are paid to the top '+pz.length+' place'+(pz.length===1?'':'s')+'.');
  return L;
}
function tpInfo(o){
  var s=find(o.id),rf=refee(o);
  var h=tpBanner(o,true)+tpAct(o)+(s?tpMe(s):'');
  var c=[['START',tpDate(o.start)],['END',tpDate(o.end)],['PRIZE POOL',usd(o.prize),1],['ENTRY FEE',tpFee(o.fee)],['DURATION',tpDur(o)],['RE-ENTRY FEE',CONFIG.reentry?tpFee(rf):'Not allowed']];
  h+='<div class="tp-g2">'+c.map(function(x){return '<div><small>'+x[0]+'</small><b'+(x[2]?' class="g"':'')+'>'+esc(x[1])+'</b></div>'}).join('')+'</div>';
  h+='<hr class="tp-hr"><h3 class="tp-h3">Description</h3><ul class="tp-ds">'+tpDesc(o).map(function(x){return '<li>'+esc(x)+'</li>'}).join('')+'</ul>';
  return h;
}
/* ---- PLAYERS tab (leaderboard). Real data only: the user's own session + ranking data, plus the participants list a server gives with Trophy.setPlayers(id,rows) ---- */
function setPlayers(id,list){sync();PL[String(id)]={rows:Array.isArray(list)?list:[]};renderPage()}
function tpSelf(){
  var u=(typeof user!=='undefined'&&user)||null;
  if(!u)return {name:'',av:''};
  if(typeof u==='string')return {name:u,av:''};
  return {name:String(u.name||u.username||u.un||u.email||u.id||''),av:String(u.avatar||u.photo||u.picture||u.img||'')};
}
function tpAmt(x){x=rr(+x||0);return (x%1?x.toFixed(2):String(x))+'$'}
function tpRows(o,s){
  var out=[],seen={},me=String(uid()||''),f=PL[o.id],pz=prizesOf(o),self=tpSelf();
  function add(id,name,av,bal,rk,pr,mine){
    id=String(id);if(!id||seen[id])return;seen[id]=1;
    rk=+rk>0?Math.floor(+rk):null;
    pr=(pr===undefined||pr===null||isNaN(+pr))?(rk?(+pz[rk-1]||0):null):+pr;
    out.push({id:id,name:String(name||id),av:av?String(av):'',bal:+bal||0,rk:rk,pr:pr,me:mine});
  }
  if(f)f.rows.forEach(function(r){
    if(!r)return;var id=r.id!==undefined?r.id:r.uid;if(id===undefined||id===null)return;
    add(id,r.name||r.username,r.avatar,r.balance!==undefined?r.balance:r.bal,r.rank,r.prize,!!me&&String(id)===me);
  });
  if(s)add(me,self.name||me,self.av,s.bal,s.rank,null,true);   /* the viewer's own entry (only if joined) always comes from the real session */
  out.sort(function(a,b){if(a.rk&&b.rk)return a.rk-b.rk;if(a.rk)return -1;if(b.rk)return 1;return b.bal-a.bal});
  return out;
}
function tpAv(r){
  if(r.av)return '<img class="tp-av" src="'+esc(r.av)+'" alt="">';
  var n=0,i,k=r.id;for(i=0;i<k.length;i++)n=(n*31+k.charCodeAt(i))%360;
  return '<span class="tp-av" style="background:hsl('+n+',45%,42%)">'+esc(r.name.charAt(0).toUpperCase())+'</span>';
}
function tpPlayers(o){
  var s=find(o.id),h,rows=tpRows(o,s);
  if(!rows.length)return '<div class="tp-lb"><div class="tp-ua"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg><b>NO TRADERS YET</b><p>No traders have joined this tournament yet.</p></div></div>';
  var tot=Math.max(1,Math.ceil(rows.length/10));
  if(PG.pp>tot)PG.pp=tot;if(PG.pp<1)PG.pp=1;
  h='<div class="tp-lb"><div class="tp-lh"><span>#</span><span>TRADER</span><span>BALANCE</span><span>PRIZE</span></div>';
  rows.slice((PG.pp-1)*10,PG.pp*10).forEach(function(r){
    h+='<div class="tp-lr'+(r.me?' me':'')+'"><span class="tp-rk">'+(r.rk?r.rk:'-')+'</span>'
      +'<span class="tp-pp">'+tpAv(r)+'<span class="tp-un">'+esc(r.name)+'</span></span>'
      +'<span class="tp-bl">'+esc(rr(r.bal).toFixed(2)+'$')+'</span>'
      +'<span class="tp-pz2">'+(r.pr>0?esc(tpAmt(r.pr)):'-')+'</span></div>';
  });
  if(tot>1){
    var ar='<i><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="';
    h+='<div class="tp-pg"><button type="button" class="tp-pb2" data-pa="pg" data-v="-1" aria-label="Previous page"'+(PG.pp<=1?' disabled':'')+'>'+ar+'m15 18-6-6 6-6"/></svg></i></button>'
      +'<span class="tp-pn2">'+PG.pp+'/'+tot+'</span>'
      +'<button type="button" class="tp-pb2" data-pa="pg" data-v="1" aria-label="Next page"'+(PG.pp>=tot?' disabled':'')+'>'+ar+'m9 18 6-6-6-6"/></svg></i></button></div>';
  }
  h+='</div>';
  return h;
}
function tpFaqs(o){
  var B='$'+rr(CONFIG.startBalance).toFixed(2),pz=prizesOf(o),rf=refee(o),q=[];
  q.push(['How can I join the tournament?','Open the tournament and tap Join now. You must be logged in, and the entry fee ('+tpFee(o.fee)+') is taken from your Live balance. If your Live balance is not enough you are asked to deposit. You can join until the tournament ends; if it has not started yet your entry stays Pending and trading opens at the start time.']);
  q.push(['What is the entry fee?',(o.fee>0?'The entry fee for this tournament is '+usd(o.fee)+'. It is taken from your Live balance when you join.':'This tournament has a free entry.')+(CONFIG.reentry?' The re-entry fee is '+tpFee(rf)+'.':'')]);
  q.push(['What is the Trophy balance?','Every entry has its own Trophy balance that starts at '+B+'. You trade with it only while the tournament is Active. It is separate from your Live, Demo and Bonus balances, and every tournament entry has its own.']);
  q.push(['Can I re-enter?',CONFIG.reentry?'Yes, until the tournament ends. Re-entering takes the re-entry fee ('+tpFee(rf)+') from your Live balance and resets only this tournament\'s Trophy balance to '+B+' (the old balance is not added). It counts as a new attempt. Close the open positions of this tournament first. Other tournaments are not affected.':'No. Re-entry is not allowed.']);
  q.push(['How are winners selected?','Entries are ranked by their Trophy balance when the tournament ends, and the final positions come from the server.'+(pz.length?' Prizes: '+pz.map(function(x,i){return tpOrd(i+1)+' '+usd(x)}).join(', ')+'. A prize is paid to your Live balance.':'')]);
  q.push(['When can I trade?','Only while the tournament is Active. A position must expire before the tournament ends, so the final balance is settled when trading closes.']);
  return q;
}
function tpFaq(o){
  return '<div class="tp-fl">'+tpFaqs(o).map(function(x,i){
    var on=PG.faq===i;
    return '<div class="tp-fq'+(on?' on':'')+'"><button type="button" data-pa="faq" data-i="'+i+'" aria-expanded="'+on+'"><span>'+esc(x[0])+'</span>'+TPC+'</button><div class="tp-fa">'+esc(x[1])+'</div></div>';
  }).join('')+'</div>';
}
function tpDetail(o){
  TPN=0;
  var tb=[['info','INFO'],['pl','TRADER'],['faq','FAQ']];
  var h='<div class="tp tp-dt'+(PG.dtab==='pl'?' tp-nv':'')+'"><h2 class="tp-t">Tournaments</h2><button type="button" class="tp-bk" data-pa="back">'+TPB+'Return back</button><div class="tp-tabs" role="tablist">';
  tb.forEach(function(x){h+='<button type="button" role="tab" aria-selected="'+(PG.dtab===x[0])+'" class="tp-tab'+(PG.dtab===x[0]?' on':'')+'" data-pa="dtab" data-v="'+x[0]+'">'+x[1]+'</button>'});
  h+='</div>'+(PG.dtab==='pl'?tpPlayers(o):PG.dtab==='faq'?tpFaq(o):tpInfo(o));
  return h+'</div>';
}

/* ---- render: the markup only changes when the data changes; countdowns and the Live balance are updated in place every second ---- */
function tpUpd(){
  if(!sec)return;
  var n=Date.now(),H=window.TradeXHeader,lv=H&&H.getLive?+H.getLive()||0:0,a,i,t;
  a=sec.querySelectorAll('[data-tp-cd]');
  for(i=0;i<a.length;i++){t=tpCd((+a[i].getAttribute('data-tp-cd'))-n);if(a[i].textContent!==t)a[i].textContent=t}
  a=sec.querySelectorAll('[data-tp-live]');t=usd(lv);
  for(i=0;i<a.length;i++)if(a[i].textContent!==t)a[i].textContent=t;
}
function renderPage(){
  if(!pageOn())return;
  sync();
  var o=PG.view?pgFind(PG.view):null;
  if(PG.view&&!o)PG.view=null;
  var h=o?tpDetail(o):tpList();
  if(h!==PC){PC=h;sec.innerHTML=h}
  tpUpd();
}
function initPage(){
  var m=document.querySelector('main.wrap');if(!m)return;
  var st=document.createElement('style');
  st.textContent=[
    '#v-trophy .tp{max-width:1100px;margin:0 auto;padding:4px 0 calc(8px + env(safe-area-inset-bottom,0px));color:var(--tx)}',
    '#v-trophy .tp.tp-dt{max-width:720px}',
    '#v-trophy .tp,#v-trophy .tp *{box-sizing:border-box}',
    '#v-trophy .tp svg{display:block}',
    '.tp-t{margin:2px 0 12px;font-size:1.15rem;font-weight:800;letter-spacing:.07em;text-transform:uppercase}',
    '.tp-tabs{display:flex;border-bottom:1px solid var(--ln);margin-bottom:14px}',
    '.tp-tab{flex:1;min-width:0;display:inline-flex;align-items:center;justify-content:center;gap:6px;margin-bottom:-1px;padding:12px 6px;background:none;border:0;border-bottom:2px solid transparent;color:var(--mu);font-size:.8rem;font-weight:700;letter-spacing:.06em;text-transform:uppercase;transition:color .15s,border-color .15s;-webkit-tap-highlight-color:transparent}',
    '.tp-tab:hover{color:var(--tx)}.tp-tab.on{color:#3d8bf5;border-bottom-color:#3d8bf5}',
    '.tp-tab em{font-style:normal;min-width:20px;padding:1px 6px;border-radius:10px;background:var(--p2);border:1px solid var(--ln);font-size:.68rem;color:var(--mu);text-align:center}',
    '.tp-tab.on em{background:rgba(61,139,245,.15);border-color:rgba(61,139,245,.4);color:#3d8bf5}',
    '.tp-sh{margin:0 0 4px;font-size:1rem;font-weight:700}',
    '.tp-sh.tp-shc{margin:6px 0 16px;text-align:center;font-family:Arial,Helvetica,sans-serif;font-size:1.2rem;font-weight:700;line-height:1.3;letter-spacing:.2px;color:var(--tx);background:none;border:0}',
    '.tp-nt{margin:0 0 14px;font-size:.78rem;line-height:1.45;color:var(--mu)}',
    '.tp-em{padding:30px 14px;text-align:center;color:var(--mu);background:var(--p);border:1px dashed var(--ln);border-radius:14px;font-size:.9rem}',
    '.tp-gr{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,300px),1fr));gap:14px}',
    '.tp-c{min-width:0;background:var(--p);border:1px solid var(--ln);border-radius:16px;overflow:hidden;box-shadow:0 6px 20px rgba(0,0,0,.16);transition:border-color .15s}',
    '.tp-c:hover{border-color:var(--mu)}',
    /* banner */
    '.tp-bn{position:relative;height:210px;overflow:hidden;color:#fff;background:linear-gradient(135deg,var(--tp-a),var(--tp-b))}',
    '.tp-bn.lg{height:240px;border-radius:16px}',
    '.tp-done .tp-bn{filter:saturate(.45) brightness(.92)}',
    '.tp-bn:before{content:"";position:absolute;inset:0;background:radial-gradient(circle at 50% 36%,rgba(255,255,255,.34),transparent 52%),radial-gradient(circle at 90% 6%,rgba(255,255,255,.16),transparent 30%),radial-gradient(circle at 6% 94%,rgba(255,255,255,.1),transparent 34%)}',
    '.tp-bn:after{content:"";position:absolute;inset:0;background:linear-gradient(to top,rgba(4,6,18,.96),rgba(4,6,18,.82) 20%,rgba(4,6,18,.35) 38%,rgba(4,6,18,0) 58%)}',
    '.tp-ry{position:absolute;left:50%;top:-30%;width:150%;aspect-ratio:1;transform:translateX(-50%);border-radius:50%;pointer-events:none;background:repeating-conic-gradient(rgba(255,255,255,.08) 0 10deg,transparent 10deg 20deg);-webkit-mask-image:radial-gradient(circle,#000 18%,transparent 62%);mask-image:radial-gradient(circle,#000 18%,transparent 62%)}',
    '.tp-bt{position:absolute;z-index:2;top:12px;left:12px;right:12px;display:flex;align-items:flex-start;justify-content:space-between;gap:6px}',
    '.tp-tw{position:absolute;z-index:1;left:0;right:0;top:34px;display:flex;justify-content:center;pointer-events:none}',
    '.tp-bn.lg .tp-tw{top:38px}',
    '.tp-tr{width:auto;height:138px;filter:drop-shadow(0 8px 14px rgba(0,0,0,.45))}.tp-bn.lg .tp-tr{height:159px}',
    '.tp-bb{position:absolute;z-index:2;left:0;right:0;bottom:0;display:flex;align-items:flex-end;justify-content:space-between;gap:10px;padding:12px 14px}',
    '.tp-nm{flex:1;min-width:0;font-family:Arial,Helvetica,sans-serif;font-size:1.05rem;font-weight:700;line-height:1.25;letter-spacing:.01em;color:#fff;overflow-wrap:anywhere;text-shadow:0 1px 3px rgba(0,0,0,.85),0 0 10px rgba(0,0,0,.45)}',
    '.tp-bn.lg .tp-nm{font-size:1.2rem}',
    '.tp-pz{flex:none;max-width:48%;text-align:right}',
    '.tp-pz small{display:block;font-size:.62rem;font-weight:700;letter-spacing:.09em;color:#fff;text-shadow:0 1px 3px rgba(0,0,0,.85)}',
    '.tp-pz b{display:block;font-size:1.5rem;font-weight:800;line-height:1.15;color:#fff;text-shadow:0 1px 3px rgba(0,0,0,.85),0 0 10px rgba(0,0,0,.45);font-variant-numeric:tabular-nums;overflow-wrap:anywhere}',
    '.tp-bg{display:inline-flex;align-items:center;gap:6px;min-height:24px;padding:3px 10px;border-radius:6px;font-size:.66rem;font-weight:800;letter-spacing:.06em;color:#fff;white-space:nowrap;background:rgba(8,12,30,.55);border:1px solid rgba(255,255,255,.25)}',
    '.tp-bg b{font-weight:800;font-variant-numeric:tabular-nums}',
    '.tp-bg.act{background:rgba(22,163,74,.92)}.tp-bg.act i{width:7px;height:7px;border-radius:50%;background:#fff;animation:tpp 1.4s ease-in-out infinite}',
    '.tp-bg.pnd{background:rgba(217,119,6,.94)}.tp-bg.end{background:rgba(71,85,105,.9)}',
    '.tp-jn{display:inline-flex;align-items:center;min-height:24px;padding:3px 10px;border-radius:999px;font-size:.62rem;font-weight:800;letter-spacing:.08em;color:#fff;background:rgba(8,12,30,.6);border:1px solid rgba(74,222,128,.7)}',
    '@keyframes tpp{50%{opacity:.3}}',
    /* card body */
    '.tp-ic{display:grid;grid-template-columns:minmax(0,1fr) 1px minmax(0,1fr);align-items:center;padding:14px 8px}',
    '.tp-ic>div{min-width:0;padding:0 6px;text-align:center}',
    '.tp-ic small,.tp-g2 small,.tp-me small{display:block;margin-bottom:3px;font-size:.64rem;font-weight:700;letter-spacing:.08em;color:var(--mu)}',
    '.tp-ic b{display:block;font-size:1.2rem;font-weight:800;overflow-wrap:anywhere}',
    '.tp-dv{align-self:stretch;min-height:34px;background:var(--ln)}',
    '.tp-ca{padding:0 14px 14px}',
    '.tp-db{width:100%;min-height:46px;display:flex;align-items:center;justify-content:center;gap:8px;padding:0 14px;background:var(--p2);border:1px solid var(--ln);border-radius:12px;color:var(--tx);font-size:.95rem;font-weight:700;transition:border-color .15s,background .15s;-webkit-tap-highlight-color:transparent}',
    '.tp-db:hover{border-color:var(--mu)}',
    '.tp-db svg,.tp-bk svg,.tp-fq svg{width:18px;height:18px;flex:none;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}',
    '.tp-db svg{opacity:.85}',
    /* details */
    '.tp-bk{display:inline-flex;align-items:center;gap:6px;margin:0 0 6px;padding:6px 0;background:none;border:0;color:var(--mu);font-size:.9rem;font-weight:600}.tp-bk:hover{color:var(--tx)}',
    '.tp-jb{width:100%;min-height:54px;display:block;margin:14px 0;padding:0 16px;border:0;border-radius:14px;background:linear-gradient(180deg,#22c55e,#16a34a);color:#fff;font-size:1.05rem;font-weight:800;box-shadow:0 8px 20px rgba(34,197,94,.22);transition:filter .15s;-webkit-tap-highlight-color:transparent}',
    '.tp-jb:hover:not(:disabled){filter:brightness(1.08)}',
    '.tp-jb.re{background:none;border:1.5px solid var(--up);color:var(--up);box-shadow:none}.tp-jb.re:hover:not(:disabled){background:rgba(38,194,129,.12);filter:none}',
    '.tp-jb:disabled{background:var(--p2);border:1px solid var(--ln);color:var(--mu);box-shadow:none}',
    '.tp-me,.tp-g2{display:grid;gap:1px;background:var(--ln);border:1px solid var(--ln);border-radius:12px;overflow:hidden}',
    '.tp-me{grid-template-columns:repeat(auto-fit,minmax(110px,1fr));margin-bottom:14px}',
    '.tp-g2{grid-template-columns:repeat(2,minmax(0,1fr))}',
    '.tp-me>div,.tp-g2>div{min-width:0;padding:12px;background:var(--p)}',
    '.tp-g2>div:last-child:nth-child(odd){grid-column:1/-1}',
    '.tp-me b,.tp-g2 b{display:block;font-size:.95rem;font-weight:700;overflow-wrap:anywhere}',
    '.tp-me b.g,.tp-g2 b.g{color:var(--up)}',
    '.tp-hr{margin:18px 0;border:0;border-top:1px solid var(--ln)}',
    '.tp-h3{margin:0 0 8px;font-size:1rem;font-weight:700}',
    '.tp-ds{margin:0;padding-left:18px;color:var(--mu);font-size:.88rem;line-height:1.6}.tp-ds li{margin-bottom:6px}',
    /* details tabs + TRADER leaderboard (same surface, border and text colours as the rest of the app) */
    '.tp-dt .tp-tab{padding:14px 2px 12px;border-bottom-width:3px;color:#9298A5;font-size:clamp(14px,5.2vw,23px);font-weight:700;letter-spacing:0}',
    '.tp-dt .tp-tab.on{color:#1685E5;border-bottom-color:#1685E5}',
    '.tp-nv .tp-tabs{margin-bottom:10px}',
    '.tp-lb{padding:0 12px 12px;background:var(--p);border:1px solid var(--ln);border-radius:10px;overflow:hidden}',
    '.tp-lh,.tp-lr{display:grid;grid-template-columns:24px minmax(0,1fr) clamp(84px,28vw,120px) clamp(48px,15vw,65px);column-gap:8px;align-items:center}',
    '.tp-lh{padding:12px 0 10px;border-bottom:1px solid var(--ln);color:var(--mu);font-size:13px;font-weight:700;letter-spacing:.04em}',
    '.tp-lh>:nth-child(n+3),.tp-lr>:nth-child(n+3){text-align:right}',
    '.tp-lr{min-height:58px;border-bottom:1px solid var(--ln);color:var(--tx);font-size:15px}',
    '.tp-lb>.tp-lr:last-child{border-bottom:0}',
    '.tp-lr.me{background:rgba(22,133,229,.08)}',
    '.tp-rk{font-weight:700}',
    '.tp-pp{display:flex;align-items:center;gap:8px;min-width:0}',
    '.tp-av{flex:none;width:30px;height:30px;display:flex;align-items:center;justify-content:center;border-radius:50%;object-fit:cover;color:#fff;font-size:.8rem;font-weight:700}',
    '.tp-un{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.tp-bl,.tp-pz2{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:700;font-variant-numeric:tabular-nums}',
    '.tp-pz2{color:var(--up)}',
    '.tp-pg{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);align-items:center;gap:14px;margin-top:14px}',
    '.tp-pb2{height:48px;display:flex;align-items:center;justify-content:center;padding:0;background:var(--p2);border:1px solid var(--ln);border-radius:8px;-webkit-tap-highlight-color:transparent}',
    '.tp-pb2:disabled{opacity:.4}',
    '.tp-pb2 i{width:30px;height:30px;display:flex;align-items:center;justify-content:center;border-radius:50%;background:var(--ln)}',
    '.tp-pb2 svg{width:18px;height:18px;fill:none;stroke:var(--tx);stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round}',
    '.tp-pn2{color:var(--tx);font-size:18px;font-weight:700;white-space:nowrap}',
    '.tp-ua{display:flex;flex-direction:column;align-items:center;justify-content:center;padding:44px 12px 36px;text-align:center}',
    '.tp-ua svg{width:52px;height:52px;margin-bottom:14px;fill:none;stroke:var(--mu);stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round;opacity:.7}',
    '.tp-ua b{margin-bottom:8px;color:var(--tx);font-size:1.05rem;font-weight:800;letter-spacing:.08em}',
    '.tp-ua p{max-width:300px;margin:0;color:var(--mu);font-size:.88rem;line-height:1.5}',
    /* faq */
    '.tp-fq{margin-bottom:8px;background:var(--p);border:1px solid var(--ln);border-radius:12px;overflow:hidden}',
    '.tp-fq>button{width:100%;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:14px;background:none;border:0;color:var(--tx);font-size:.92rem;font-weight:600;text-align:left}',
    '.tp-fq>button span{min-width:0;overflow-wrap:anywhere}',
    '.tp-fq svg{color:var(--mu);transition:transform .2s}.tp-fq.on svg{transform:rotate(180deg)}',
    '.tp-fa{padding:0 14px 14px;color:var(--mu);font-size:.86rem;line-height:1.6;overflow-wrap:anywhere}',
    '.tp-fq:not(.on) .tp-fa{display:none}',
    '@media (max-width:360px){.tp-pz b{font-size:1.25rem}.tp-bn{height:196px}.tp-ic b{font-size:1.05rem}.tp-tab{font-size:.74rem;letter-spacing:.03em}}',
    '@media (min-width:861px){.tp-bn{height:220px}.tp-bn.lg{height:260px}}',
    '@media (prefers-reduced-motion:reduce){.tp-bg.act i{animation:none}.tp-c,.tp-tab,.tp-fq svg{transition:none}}'
  ].join('');
  document.head.appendChild(st);
  sec=document.createElement('section');sec.className='v';sec.id='v-trophy';m.appendChild(sec);
  sec.addEventListener('click',function(e){
    var b=e.target.closest&&e.target.closest('[data-pa]');if(!b||b.disabled)return;
    var a=b.getAttribute('data-pa'),id=b.getAttribute('data-id'),v=b.getAttribute('data-v');
    if(a==='join'){join(id);return}                 /* existing join(id): login, fee, balance, confirm, API, session */
    if(a==='re'){reenter(id);return}                /* existing reenter(id) */
    if(a==='det'){PG.sy=window.pageYOffset||0;PG.view=id;PG.dtab='info';PG.faq=-1;PG.pp=1;renderPage();window.scrollTo(0,0);return}
    if(a==='back'){PG.view=null;renderPage();window.scrollTo(0,PG.sy||0);return}   /* back to the same list tab and scroll position */
    if(a==='tab'){PG.tab=v==='done'?'done':'act';renderPage();return}
    if(a==='dtab'){PG.dtab=v==='pl'||v==='faq'?v:'info';renderPage();return}
    if(a==='pg'){PG.pp+=(+v>0?1:-1);renderPage();return}
    if(a==='faq'){var i=+b.getAttribute('data-i');PG.faq=PG.faq===i?-1:i;renderPage()}
  });
  /* the Trophy icon of the bottom navigation (it had no link: the main script only showed "Not available") now opens this page */
  Array.prototype.forEach.call(document.querySelectorAll('.bn a'),function(a){
    if(a.getAttribute('href')||!/Trophy/.test(a.textContent))return;
    a.setAttribute('href','#trophy');a.onclick=null;
    a.onkeydown=function(e){if(e.key===' '){e.preventDefault();a.click()}};
  });
  document.addEventListener('click',function(){tpWas=pageOn()},true);   /* was the page already open when the icon was tapped? */
  document.addEventListener('click',function(e){if(e.target.closest&&e.target.closest('a[href="#trophy"]')){if(tpWas)PG.view=null;setTimeout(renderPage,0)}});
  window.addEventListener('hashchange',renderPage);
}

/* ==================== HEADER DROPDOWN: Trophy Balance row (all its JS is here; header.js only calls Trophy.renderRow) ==================== */
var hb=null,TG=null,TOPEN=false,TC={};
function q(s,r){return (r||document).querySelector(s)}
function hdr(){return window.TradeXHeader}
function setH(e,h,k){if(e&&TC[k]!==h){TC[k]=h;e.innerHTML=h}}
function setTx(sel,t,r){var e=q(sel,r);if(e&&e.textContent!==t)e.textContent=t}
function closeMenu(){var H=hdr();if(H&&H.closeMenu){H.closeMenu();return}if(hb){hb.removeAttribute('open');var a=document.activeElement;if(a&&a.classList&&a.classList.contains('hb-s')&&a.blur)a.blur()}}
function tInfo(o){return o.state==='pending'?'Starts '+fmtTime(o.start):o.state==='active'?'Started '+fmtTime(o.start):'Ended '+fmtTime(o.end)}
function tDet(o){return '<span class="hb-ti">'+(o.fee>0?'Entry fee '+esc(usd(o.fee)):'Free entry')+(o.refee!==o.fee?'<br>Re-entry fee '+esc(o.refee>0?usd(o.refee):'Free'):'')+'<br>Prize '+esc(usd(o.prize))+'<br>'+esc(tInfo(o))+'</span>'}
/* Re-join replaces the old (unclickable) Pending / Active / Ended button of every entry; disabled only when that tournament has ended */
function rjBtn(o){return '<button type="button" class="hb-x hb-tj hb-rj" data-ta="rejoin" data-id="'+esc(o.id)+'"'+(o.state==='ended'?' disabled aria-disabled="true"':'')+'>Re-join</button>'}
function initRow(){
  hb=q('.hb');if(!hb)return;
  var od=q('.hb-od',hb);if(!od||!od.parentNode)return;
  var st=document.createElement('style');
  st.textContent=
/* Trophy Balance row (tournaments): one bordered card = row + optional entries list. Join = amber, Joined = green outline */
'.hb .hb-m .hb-tg{border:1px solid var(--hb-bd);border-radius:10px;background:none;transition:border-color .15s,background .15s}'+
'.hb .hb-m .hb-tg[hidden]{display:none}'+
'.hb[data-sel] .hb-m .hb-tg:hover{border-color:var(--hb-bdh);background:rgba(79,156,249,.07)}'+
'.hb .hb-m .hb-tg .hb-ot{margin:0;border:0;border-radius:0;background:none;box-shadow:none;cursor:pointer;min-height:66px}'+
'.hb-ot[aria-checked=true]>span:first-child::before{border-color:#3d8bf5;background:radial-gradient(circle,#3d8bf5 0 36%,transparent 40%)}'+
'.hb-m .hb-o>.hb-tk{flex-direction:column;align-items:flex-end;gap:4px;min-width:0}'+
/* the "Trophy Balance" label always shows in full (left column = its own width, the right column takes the rest and wraps) */
'.hb-m .hb-ot{grid-template-columns:auto minmax(0,1fr)}'+
'.hb-m .hb-ot>span:first-child{overflow:visible;text-overflow:clip}'+
'.hb-tb{display:flex;align-items:center;gap:4px}'+
'.hb-m .hb-tj{height:24px;padding:0 12px;border:1px solid #d97706;border-radius:6px;background:#d97706;color:#fff;font-size:.72rem;font-weight:700;letter-spacing:.02em;text-transform:none;white-space:nowrap;cursor:pointer}'+
'.hb-m .hb-tj:hover{border-color:#d97706;background:#d97706;filter:brightness(1.1)}'+
'.hb-m .hb-tj.on{border-color:var(--up);background:none;color:var(--up);filter:none;cursor:default}'+
'.hb-m .hb-tj:disabled{border-color:var(--ln);background:var(--p2);color:var(--mu);filter:none;cursor:not-allowed}'+
'.hb-tar{flex:none;width:22px;height:24px;padding:0;display:inline-flex;align-items:center;justify-content:center;background:none;border:1px solid var(--ln);border-radius:6px;color:var(--tx);cursor:pointer}'+
'.hb-tar svg{width:14px;height:14px;transition:transform .15s}.hb-tar.open svg{transform:rotate(180deg)}.hb-tar:hover{border-color:var(--mu);background:var(--p2)}'+
'.hb-ti{font-size:.68rem;line-height:1.3;color:var(--mu);text-align:right}'+
'.hb-ts{border-top:1px solid rgba(139,152,165,.28);max-height:230px;overflow:auto;padding:4px 0}'+
'.hb-ts[hidden]{display:none}'+
'.hb-th{padding:6px 10px 2px;font-size:.66rem;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:var(--mu)}'+
'.hb-tsi{display:grid;grid-template-columns:minmax(0,1fr) auto;grid-template-areas:"l k" "a k";column-gap:8px;row-gap:2px;align-items:center;padding:8px 10px;cursor:pointer;font-size:.8rem}'+
'.hb-tsi:hover{background:rgba(79,156,249,.07)}.hb-tsi.hb-to{cursor:default}.hb-tsi.hb-to:hover{background:none}'+
'.hb-tl{grid-area:l;display:flex;align-items:center;min-width:0}.hb-tt{min-width:0;overflow-wrap:anywhere}'+
'.hb-rd{flex:none;box-sizing:border-box;width:15px;height:15px;margin-right:8px;border:2px solid var(--mu);border-radius:50%}'+
'.hb-tsi[aria-checked=true] .hb-rd{border-color:#3d8bf5;background:radial-gradient(circle,#3d8bf5 0 36%,transparent 40%)}'+
'.hb-tv{grid-area:a;justify-self:start;padding-left:23px;font-size:1rem;font-weight:700;font-variant-numeric:tabular-nums}'+
/* entry in the list: same layout as the Trophy Balance row (name + balance on the left; status button + fee / prize / start time on the right) */
'.hb-tsi>.hb-tk{grid-area:k;align-self:center;display:flex;flex-direction:column;align-items:flex-end;gap:4px;min-width:0}'+
/* status button (Pending / Active / Ended): looks like a button but is not clickable */
'.hb-m .hb-tj.hb-st,.hb-m .hb-tj.hb-st:hover{background:none;filter:none;cursor:default}'+
'.hb-m .hb-tj.hb-st.pending,.hb-m .hb-tj.hb-st.pending:hover{border-color:#d97706;color:#d97706}'+
'.hb-m .hb-tj.hb-st.active,.hb-m .hb-tj.hb-st.active:hover{border-color:var(--up);color:var(--up)}'+
'.hb-m .hb-tj.hb-st.ended,.hb-m .hb-tj.hb-st.ended:hover{border-color:var(--ln);color:var(--mu)}'+
'.hb-re{height:20px;padding:0 8px;border:1px solid var(--ln);border-radius:5px;background:none;color:var(--tx);font-size:.66rem;font-weight:700;cursor:pointer}.hb-re:hover{border-color:var(--mu);background:var(--p2)}'+
'.hb-tr svg{color:#f5b301}.hb[data-sel=trophy] .hb-tr{display:inline-flex}'+
  '.hb-m .hb-tj.hb-rj:not(:disabled){border-color:var(--up);background:none;color:var(--up);cursor:pointer;filter:none}'+
  '.hb-m .hb-tj.hb-rj:not(:disabled):hover{border-color:var(--up);background:rgba(38,194,129,.12);filter:none}';
  document.head.appendChild(st);
  var g=document.createElement('div');g.className='hb-tg';g.hidden=true;
  g.innerHTML='<div class="hb-r hb-o hb-ot" tabindex="0" role="radio" aria-checked="false"><span>Trophy Balance</span><span>$0.00</span><span class="hb-k hb-tk"></span></div><div class="hb-ts" hidden></div>';
  od.parentNode.insertBefore(g,od);TG=g;
  var sm=q('.hb-d',hb);   /* header button view shown while a Trophy balance is selected */
  if(sm)sm.insertAdjacentHTML('afterend','<span class="hb-v hb-tr"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/></svg><span class="hb-t"><span>Trophy</span> <b>$0.00</b></span></span>');
  g.addEventListener('click',function(e){
    var t=e.target;if(!t||!t.closest)return;
    var b=t.closest('[data-ta]'),H=hdr();
    if(b){
      var a=b.getAttribute('data-ta'),id=b.getAttribute('data-id');
      e.preventDefault();
      if(a==='join'){closeMenu();openPage()}   /* Join = go to the Tournaments page (Trophy icon of the bottom navigation) */
      else if(a==='rejoin'){if(!b.disabled)reenter(id)}
      else if(a==='arrow'){TOPEN=!TOPEN;renderRow()}
      return;
    }
    var it=t.closest('.hb-tsi');
    if(it){if(H&&H.pick)H.pick('trophy',it.getAttribute('data-id'));return}
    if(t.closest('.hb-ot')&&H&&H.pick)H.pick('trophy');
  });
  g.addEventListener('keydown',function(e){
    if(e.key!=='Enter'&&e.key!==' ')return;
    var t=e.target,H=hdr();if(!t||!t.classList||t.tagName==='BUTTON')return;
    if(t.classList.contains('hb-tsi')){e.preventDefault();if(H&&H.pick)H.pick('trophy',t.getAttribute('data-id'))}
    else if(t.classList.contains('hb-ot')){e.preventDefault();if(H&&H.pick)H.pick('trophy')}
  });
}
function renderRow(){
  if(!TG)return;
  var tv=view(),H=hdr(),se=H&&H.selected?H.selected():{},TR=se.src==='trophy'?se.id:null,sh=tv.shown,row=q('.hb-ot',TG);
  TG.hidden=false;
  setTx('.hb-tr .hb-t b',usd(TR&&typeof bal==='number'?bal:0),hb);
  setTx('.hb-ot>span:nth-child(2)',usd(sh&&sh.joined?sh.bal:0),TG);
  if(row){var on=!!(TR&&sh&&sh.id===TR)?'true':'false';if(row.getAttribute('aria-checked')!==on)row.setAttribute('aria-checked',on)}   /* radio is filled only when the entry shown in this row is the active balance */
  if(row&&sh){var ti=label(sh);if(row.title!==ti)row.title=ti}
  var k;
  if(!sh)k='<span class="hb-ti">No tournament open</span>';
  else{
    /* Join exists only here and only until the entry is taken; after that this button is Re-join */
    var jb=sh.joined?rjBtn(sh)
      :'<button type="button" class="hb-x hb-tj" data-ta="join" data-id="'+esc(sh.id)+'"'+(sh.state==='ended'?' disabled':'')+'>Join</button>';
    var ar=tv.arrow?'<button type="button" class="hb-tar'+(TOPEN?' open':'')+'" data-ta="arrow" aria-expanded="'+(TOPEN?'true':'false')+'" aria-label="Show tournament entries" title="Show tournament entries"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m6 9 6 6 6-6"/></svg></button>':'';
    k='<span class="hb-tb">'+jb+ar+'</span>'+(sh.joined?tDet(sh):'');
  }
  setH(q('.hb-tk',TG),k,'k');
  var sub=q('.hb-ts',TG),h='';
  if(!tv.arrow)TOPEN=false;
  if(TOPEN){
    h+='<div class="hb-th">Your entries</div>';
    tv.others.forEach(function(e){
      h+='<div class="hb-tsi" role="radio" tabindex="0" aria-checked="'+(TR===e.id?'true':'false')+'" data-id="'+esc(e.id)+'">'
        +'<span class="hb-tl"><i class="hb-rd"></i><span class="hb-tt">#'+e.n+' \u00b7 '+esc(label(e))+'</span></span>'
        +'<b class="hb-tv">'+esc(usd(e.bal))+'</b>'
        +'<span class="hb-k hb-tk">'+rjBtn(e)+tDet(e)+'</span>'
        +'</div>';
    });
  }
  sub.hidden=!TOPEN;
  setH(sub,h,'sub');
}

/* ==================== clock: Pending -> Active -> Ended ==================== */
function tick(quiet){
  sync();var ch=false;
  if(skey()!==HK){rebuild();syncSnap();ch=true}   /* next $1 round */
  S.forEach(function(s){
    var st=state(s);
    if(s.ls!==st){
      var was=s.ls;s.ls=st;ch=true;
      if(!quiet){
        if(st==='active'&&was==='pending'){say(s.name+' has started. Trading is open','g');note('Tournament started',s.name+': trading is open.')}
        else if(st==='ended'){note('Tournament ended',s.name+': final Trophy balance $'+s.bal.toFixed(2)+'.')}
      }
    }
  });
  S.forEach(payout);
  if(ch){save();refresh()}
}

/* ==================== start ==================== */
load();
if(Array.isArray(CONFIG.tournaments)&&CONFIG.tournaments.length)OT=build(CONFIG.tournaments);
else if(CONFIG.sample&&!CONFIG.api)OT=build(makeSamples());
rebuild();
syncSnap();
S.forEach(function(s){if(!s.ls)s.ls=state(s)});
wrapOpen();
initPage();
initRow();
setInterval(function(){tick(false);renderPage()},1000);
window.Trophy={
  config:CONFIG,
  setTournaments:setTournaments,
  tournaments:function(){return T.slice()},
  sessions:function(){return S.slice()},
  renderRow:renderRow,view:view,show:show,select:show,selected:selected,join:join,reenter:reenter,openPage:openPage,
  getBal:getBal,saveBal:saveBal,canTrade:canTrade,
  results:function(){sync();return R.slice()},state:state,history:history,stats:stats,ranking:ranking,setRank:setRank,fmtTime:fmtTime,setPlayers:setPlayers
};
refresh();
})();
