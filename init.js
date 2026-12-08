/* INIT (Section 9: loops and start-up, loads last). Plain script (no wrapper), shares globals with script30.js. Load order: script30.js, history.js, wallet.js, profile.js, init.js. Code is unchanged, only moved. */
/*#=============================================================
   SECTION 9: MAIN LOOPS
   timers and start-up code
=============================================================#*/
/* ===== loops ===== */
setInterval(function(){var nw=Date.now(),sc=false;ASSETS.forEach(function(a){var p=a.last=px(a,nw),st=mOpen(a,nw)?'Open':'Closed';if(st!==a.status){a.status=st;sc=true}var e=$('l_'+a.id);if(e)e.textContent=fmt(a,p)});if(sc)buildList();
settle();xTick(nw);rowsAll();if($('v-admin').classList.contains('on')&&isAdmin)renderAdmin()},1000);
setInterval(settle,50);/* win/loss message appears at the exact expiry moment (settle is idempotent, so this only removes the up-to-1s wait of the 1s loop) */
(function f(){settle();draw();requestAnimationFrame(f)})();/* settle() returns at once until the earliest expiry, so checking every frame costs nothing and the win/loss box appears on the very frame the trade expires */
$('fm').value='OTC';buildList();refreshBal();renderBox();route();
setTimeout(function(){$('sk').remove()},600);
