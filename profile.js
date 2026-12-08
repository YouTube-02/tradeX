/* PROFILE (account icon: sign in, register, profile, KYC, security, preferences, login history, sign out). Plain script (no wrapper), shares globals with script30.js. Load order: script30.js, history.js, wallet.js, profile.js, init.js. Code is unchanged, only moved. */
var MIN_AGE=18,KYC=['Not Started','Pending','Under Review','Approved','Rejected','Additional Information Required'];
/* ===== account (client-side mock only) =====
   acct = the account registered in this session; user = acct while signed in (null when signed out) */
var PWMSG='at least 8 characters with letters and numbers.';
function pwOk(p){return p.length>=8&&/\d/.test(p)&&/[a-z]/i.test(p)}
/* salted, repeated SHA-256 so the password itself is never kept (a real server must still do its own hashing) */
function sha256(s){var K=[],H=[],n=2,i,j,p;for(;K.length<64;n++){for(p=2;p*p<=n&&n%p;p++);if(p*p>n){if(H.length<8)H.push(Math.pow(n,.5)*4294967296|0);K.push(Math.pow(n,1/3)*4294967296|0)}}
var b=unescape(encodeURIComponent(s)),l=b.length,w=[],r=function(x,c){return x>>>c|x<<32-c};for(i=0;i<l;i++)w[i>>2]|=b.charCodeAt(i)<<24-i%4*8;w[l>>2]|=128<<24-l%4*8;var N=((l+8>>6)+1)*16;for(i=l/4+1|0;i<N;i++)w[i]=w[i]|0;w[N-1]=l*8;
for(j=0;j<N;j+=16){var m=w.slice(j,j+16),a=H.slice();for(i=0;i<64;i++){if(i>15){var x=m[i-15],y=m[i-2];m[i]=(m[i-16]+(r(x,7)^r(x,18)^x>>>3)+m[i-7]+(r(y,17)^r(y,19)^y>>>10))|0}
var t1=(a[7]+(r(a[4],6)^r(a[4],11)^r(a[4],25))+(a[4]&a[5]^~a[4]&a[6])+K[i]+m[i])|0,t2=((r(a[0],2)^r(a[0],13)^r(a[0],22))+(a[0]&a[1]^a[0]&a[2]^a[1]&a[2]))|0;a.pop();a.unshift((t1+t2)|0);a[4]=(a[4]+t1)|0}for(i=0;i<8;i++)H[i]=(H[i]+a[i])|0}
return H.map(function(x){return ('0000000'+(x>>>0).toString(16)).slice(-8)}).join('')}
function pwHash(p,salt){var h=salt+p,i;for(i=0;i<2000;i++)h=sha256(salt+h);return h}
function pwSet(u,p){var a=new Uint8Array(16);crypto.getRandomValues(a);u.salt=Array.prototype.map.call(a,function(x){return ('0'+x.toString(16)).slice(-2)}).join('');u.pw=pwHash(p,u.salt)}
function pwIs(u,p){return pwHash(p,u.salt)===u.pw}
function age(d){var p=d.split('-'),n=new Date(),a=n.getFullYear()-(+p[0]),m=n.getMonth()+1-(+p[1]);if(m<0||(m===0&&n.getDate()<+p[2]))a--;return a}
function hist(e){acct.hist.unshift([stamp(),e,'This device'])}
$('at').onclick=function(e){var k=e.target.dataset.k;if(!k)return;$$('#at button').forEach(function(b){b.classList.toggle('on',b===e.target)});$('fin').hidden=k!=='in';$('fup').hidden=k!=='up'};
$('r_b').onclick=function(){var v=function(i){return $(i).value.trim()},er=[];
if(v('r_n').length<2)er.push('Enter your full name.');if(!/^[a-z0-9_]{3,20}$/i.test(v('r_u')))er.push('Username: 3-20 letters, numbers or underscores.');if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v('r_e')))er.push('Enter a valid email address.');
if(!v('r_d'))er.push('Enter your date of birth.');else if(age(v('r_d'))<MIN_AGE)er.push('You must be at least '+MIN_AGE+' years old to register.');
if(!pwOk(v('r_p')))er.push('Password: '+PWMSG);if(v('r_p')!==v('r_c'))er.push('Passwords do not match.');if(!v('r_y'))er.push('Select your country.');if(!$('r_t').checked||!$('r_v').checked)er.push('Accept the Terms and the Privacy Policy.');
$('r_x').innerHTML=er.map(esc).join('<br>');if(er.length)return;
acct=user={id:'ACC-'+Math.floor(100000+Math.random()*900000),name:v('r_n'),un:v('r_u'),em:v('r_e'),dob:v('r_d'),cty:v('r_y'),reg:new Date(),ev:false,kyc:0,hist:[],pref:{Security:true,Account:true,Activity:true}};pwSet(acct,v('r_p'));
$('r_p').value=$('r_c').value='';hist('Registered');audit('User registered: '+acct.un);addN('Account','Account created','Welcome, '+acct.name+'. Please verify your email address.');addN('Verification','Verify your email','A verification link would be sent to '+acct.em+'. Use the demo button on your profile.');renderProf();toast('Account created (demo)')};
$('l_b').onclick=function(){var x=$('l_x');if(Date.now()<lock.until)return x.textContent='Account locked. Try again in '+Math.ceil((lock.until-Date.now())/1000)+'s.';
if(acct&&$('l_e').value.trim().toLowerCase()===acct.em.toLowerCase()&&pwIs(acct,$('l_p').value)){lock.n=0;x.textContent='';$('l_p').value='';user=acct;hist('Sign in');renderProf()}
else{lock.n++;if(acct)hist('Failed sign in');if(lock.n>=5){lock.until=Date.now()+30000;lock.n=0;x.textContent='Too many attempts. Locked for 30 seconds.'}else x.textContent=acct?'Incorrect email or password.':'No account found in this browser. Register first.'}};
$('l_f').onclick=function(){toast('Password reset link would be emailed (demo)')};
function renderProf(){var p=$('prof');$('auth').hidden=!!user;p.hidden=!user;$('who').textContent=user?user.un:'Sign in';if(!user)return;
var lr=[0,33,66,100][user.kyc]||0;
p.innerHTML='<div class="box"><h3>Profile</h3><dl class="kv"><dt>Full name</dt><dd>'+esc(user.name)+'</dd><dt>Username</dt><dd>'+esc(user.un)+'</dd><dt>Email</dt><dd>'+esc(user.em)+' <span class="bd">'+(user.ev?'Verified':'Not verified')+'</span> '+(user.ev?'':'<button class="btn s" id="pv_e">Simulate verification link</button>')+'</dd><dt>Account ID</dt><dd>'+user.id+'</dd><dt>Date of birth</dt><dd>'+esc(user.dob)+'</dd><dt>Country</dt><dd>'+esc(user.cty)+'</dd><dt>Registered</dt><dd>'+user.reg.toLocaleDateString('en-GB')+'</dd><dt>Account status</dt><dd><span class="bd">Active</span></dd></dl></div>'+
'<div class="box"><h3>Identity verification</h3><div class="pad">Status: <span class="bd" id="kv">'+KYC[user.kyc]+'</span><div class="pr"><i style="width:'+lr+'%"></i></div><p class="note">Document upload is disabled in this demo. Real documents must go through a compliant verification provider. Simulate a review state:</p><select id="pk" style="max-width:300px">'+KYC.map(function(k,i){return '<option value="'+i+'"'+(i===user.kyc?' selected':'')+'>'+k+'</option>'}).join('')+'</select></div></div>'+
'<div class="box"><h3>Security</h3><div class="pad f2"><div><label>Current password</label><input id="cp0" type="password"></div><div><label>New password</label><input id="cp1" type="password"></div><div><label>Confirm</label><input id="cp2" type="password"></div></div><div class="pad"><div class="err" id="cpx"></div><button class="btn s" id="cpb">Change password</button> <button class="btn o s" id="pso">Sign out</button></div><div class="pad note">Active sessions: 1 (this device). Remember-me and session expiry are enforced server-side in production.</div></div>'+
'<div class="box"><h3>Notification preferences</h3><div class="pad">'+['Account','Security','Activity'].map(function(k){return '<label style="display:block"><input type="checkbox" style="width:auto" data-pf="'+k+'"'+(user.pref[k]?' checked':'')+'> '+k+' notifications</label>'}).join('')+'</div></div>'+
'<div class="box"><h3>Login and activity history</h3><div class="tw"><table><thead><tr><th>Time</th><th>Event</th><th>Device</th></tr></thead><tbody>'+user.hist.map(function(h){return '<tr><td>'+esc(h[0])+'</td><td>'+esc(h[1])+'</td><td>'+esc(h[2])+'</td></tr>'}).join('')+'</tbody></table></div></div>';
var e=$('pv_e');if(e)e.onclick=function(){user.ev=true;addN('Verification','Email verified','Your email address has been verified.');renderProf()};
$('pk').onchange=function(){user.kyc=+this.value;addN('Verification','Verification status updated','Status is now: '+KYC[user.kyc]);audit('KYC status set for '+user.un+': '+KYC[user.kyc]);renderProf()};
$('cpb').onclick=function(){var a=$('cp0').value,b=$('cp1').value,x=$('cpx');x.textContent=!pwIs(user,a)?'Current password is incorrect.':!pwOk(b)?'New password: '+PWMSG:b!==$('cp2').value?'Passwords do not match.':'';if(x.textContent)return;pwSet(user,b);hist('Password changed');addN('Security','Password changed','Your password was updated.');renderProf();toast('Password updated')};
$('pso').onclick=function(){if(openT.some(function(t){return t.w==='trophy'}))return toast('Wait for your Trophy positions to close before signing out','r');hist('Sign out');selClear();setTF(60);markTF();EX={m:'timer',s:60};renderBox();user=null;renderProf();go('trade');toast('Signed out')};
$$('[data-pf]').forEach(function(c){c.onchange=function(){user.pref[c.dataset.pf]=c.checked}})}
