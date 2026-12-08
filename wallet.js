/* WALLET. Plain script (no wrapper), shares globals with script30.js. Load order: script30.js, history.js, wallet.js, profile.js, init.js. Code is unchanged, only moved. */
var PROVIDERS=[{id:'binance',name:'Binance'}];
/* ===== wallet: Binance only. The dialogs and the request list belong to header.js ===== */
$('pv').innerHTML=PROVIDERS.map(function(p){return '<div class="box pad"><b>'+p.name+'</b><p class="note">Binance Pay · USDT TRC20 · USDT BEP20</p></div>'}).join('');
var NETN={pay:'Binance Pay',trc20:'USDT · TRC20',bep20:'USDT · BEP20'};
function reqs(){return window.TradeXHeader?TradeXHeader.requests():[]}
function renderTx(){var s=$('wf').value;$('wr').innerHTML=reqs().filter(function(t){return !s||t.status===s}).map(function(t){return '<tr data-i="'+esc(t.id)+'" style="cursor:pointer"><td>'+esc(t.id)+'</td><td>'+esc(t.type)+'</td><td>'+esc(NETN[t.net]||'Binance')+'</td><td>'+esc(String(t.amount))+' USDT</td><td><span class="bd">'+esc(t.status)+'</span></td><td>'+new Date(t.ts).toLocaleDateString('en-GB')+'</td></tr>'}).join('')||'<tr><td colspan="6" class="t">No transactions yet.</td></tr>'}
$('wf').onchange=renderTx;$('wr').onclick=function(e){var r=e.target.closest('tr[data-i]');if(!r)return;var t=reqs().filter(function(x){return x.id===r.dataset.i})[0];if(t)$('wd').textContent=t.id+': '+t.type+' of '+t.amount+' USDT via '+(NETN[t.net]||'Binance')+', status '+t.status+'. '+(t.ref?'Reference: '+t.ref:'Sent to: '+t.to)};
$('wdp').onclick=function(){document.querySelector('.hb-dp').click()};
$('wwd').onclick=function(){document.querySelector('.hb-w').click()};
document.addEventListener('tradex:payment',renderTx);
