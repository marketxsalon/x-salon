(function(){
'use strict';
var D = window.XS_DATA || {salons:[]};
var CFG = window.XS_CONFIG || {};
var SALONS = D.salons || [];
var DEF_LAT = 31.2336, DEF_LNG = 29.9495;
var S = {theme:'soft', phone:'', name:'', view:'home', salonId:null, service:null, day:null, time:null,
q:'', cat:'all', mapMode:false, bookings:[], last:null, pos:null, notif:true};
function ls(k,v){ try{ if(v===undefined) return localStorage.getItem(k); if(v===null) localStorage.removeItem(k); else localStorage.setItem(k,v);}catch(e){ return null; } }
function profile(){ try{ return JSON.parse(ls('xs.profile')||'{}'); }catch(e){ return {}; } }
function saveProfile(p){ ls('xs.profile', JSON.stringify(p)); }
function localBookings(){ try{ return JSON.parse(ls('xs.bookings')||'[]'); }catch(e){ return []; } }
function saveLocalBookings(b){ ls('xs.bookings', JSON.stringify(b.slice(0,100))); }
var SB = {on: !!(CFG.supabaseUrl && CFG.supabaseKey)};
function sbRpc(fn,args){
if(!SB.on) return Promise.reject(new Error('offline'));
var h={'apikey':CFG.supabaseKey,'Content-Type':'application/json'};
if(CFG.supabaseKey.indexOf('sb_publishable_')!==0) h['Authorization']='Bearer '+CFG.supabaseKey;
return fetch(CFG.supabaseUrl.replace(/\/$/,'')+'/rest/v1/rpc/'+fn,{
method:'POST', headers:h, body:JSON.stringify(args||{})
}).then(function(r){ if(!r.ok) throw new Error('sb'+r.status); return r.json(); });
}
var REV={stats:{}, cache:{}, loading:{}, rating:5};
function ratingOf(s){
var st=REV.stats[s.id];
if(st && st.n>0) return {avg:Number(st.avg)||0, n:st.n, real:true};
return {avg:Number(s.rating)||0, n:Number(s.reviews)||0, real:false};
}
function starsHTML(v){
var f=Math.round(Number(v)||0), o='';
for(var i=1;i<=5;i++) o+='<span class="st'+(i<=f?' on':'')+'">★</span>';
return '<span class="starrow">'+o+'</span>';
}
function revDate(iso){
if(!iso) return '';
var d=new Date(iso); if(isNaN(d.getTime())) return '';
var now=new Date(), diff=Math.round((now-d)/86400000);
if(diff<=0) return 'النهاردة';
if(diff===1) return 'امبارح';
if(diff<30) return 'قبل '+diff+' يوم';
return AR_MON[d.getMonth()]+(d.getFullYear()!==now.getFullYear()?(' '+d.getFullYear()):'');
}
function loadStats(){
if(!SB.on) return;
sbRpc('xs_review_stats',{}).then(function(rows){
var m={}; (rows||[]).forEach(function(r){ if(r&&r.salon_id) m[r.salon_id]={n:Number(r.n)||0, avg:Number(r.avg)||0}; });
REV.stats=m;
if(S.view==='home'||S.view==='map'||S.view==='salon') render();
}).catch(function(){});
}
function loadReviews(sid){
if(!SB.on||REV.loading[sid]||REV.cache[sid]) return;
REV.loading[sid]=true;
sbRpc('xs_list_reviews',{p_salon_id:sid,p_limit:20}).then(function(r){
if(r&&typeof r==='object'){
REV.cache[sid]={items:(r.items||[]), n:Number(r.n)||0,
avg:(r.avg==null?null:Number(r.avg)), dist:(r.dist||{})};
}
if(S.view==='salon'&&S.salonId===sid) render();
}).catch(function(){}).then(function(){ REV.loading[sid]=false; });
}
function dispName(n){
var p=String(n||'').trim().split(/\s+/);
if(!p[0]) return 'عميلة';
return p[0]+(p[1]?(' '+p[1].slice(0,1)+'.'):'');
}
function myBookingFor(sid){
return myBookings().filter(function(b){ return b.salon_id===sid && b.status!=='cancelled'; })[0]||null;
}
function revSection(s){
var c=REV.cache[s.id]||{items:[],n:0,avg:null,dist:{}};
var rt=ratingOf(s), n=c.n, avg=(c.avg!=null?c.avg:rt.avg);
var bk=myBookingFor(s.id);
var h='<div class="sec-title"><h2>تقييمات العميلات</h2><span>'+(n?(n===1?'تقييم واحد':n+' تقييم'):'مفيش تقييمات مكتوبة')+'</span></div>';
var big='<div class="rev-big"><b>'+avg.toFixed(1)+'</b>'+starsHTML(avg)+
'<small>'+(n?('من '+n+' تقييم مكتوب'):('تقييم عام · '+rt.n+' تقييم'))+'</small></div>';
if(n){
h+='<div class="rev-sum">'+big+'<div class="rev-bars">'+[5,4,3,2,1].map(function(k){
var cc=Number((c.dist||{})[k])||0, pct=Math.round(cc/n*100);
return '<div class="rev-bar"><span>'+k+'</span><div class="track"><i style="width:'+pct+'%"></i></div><em>'+cc+'</em></div>';
}).join('')+'</div></div>';
} else {
h+='<div class="rev-sum rev-sum-solo">'+big+'</div>';
}
h+='<div style="margin:12px 0 2px">'+
(bk
? '<button class="btn btn-ghost" data-act="rev-open" data-id="'+esc(s.id)+'">'+svg('star')+' اكتبي تقييمك</button>'
: '<div class="rev-note">'+svg('lock')+'<span>تقدري تكتبي تقييم بعد ما تحجزي وتعملي الخدمة عندهم. تقييمك بيظهر باسمك الأول بس.</span></div>')+
'</div>';
if(!n){
h+='<div class="rev-empty">'+svg('star')+'<div>لسه محدش كتب تقييم للصالون ده.<br>'+
(bk?'كوني أول واحدة تشاركينا تجربتها.':'بعد أول حجز، تقييمك هيظهر هنا.')+'</div></div>';
}
c.items.forEach(function(r){
var dn=dispName(r.name);
h+='<div class="rev"><div class="rev-h"><div class="rev-av">'+esc(initials(dn))+'</div>'+
'<div style="flex:1;min-width:0"><div class="rev-n">'+esc(dn)+'</div>'+
'<div class="rev-m">'+starsHTML(r.rating)+'<span>'+esc(revDate(r.created_at))+'</span><span class="rev-ok">✓ حجز موثّق</span></div></div></div>'+
'<div class="rev-b">'+esc(r.body)+'</div></div>';
});
return h;
}
function openReview(sid){
var s=salonById(sid)||SALONS[0]; if(!s) return;
if(!SB.on){ toast('التقييمات محتاجة اتصال بالنت'); return; }
var bk=myBookingFor(sid);
REV.rating=5;
var b=document.createElement('div'); b.className='sheet-bg'; b.id='sheet';
b.innerHTML='<div class="sheet"><h3>تقييمك لصالون '+esc(s.name)+'</h3>'+
'<p>تقييمك بيظهر لباقي البنات. '+(bk?('حجزك '+esc(bk.code)):'')+'</p>'+
'<div class="starpick" id="starpick">'+[1,2,3,4,5].map(function(i){
return '<button type="button" data-act="rev-star" data-v="'+i+'" aria-pressed="true" aria-label="'+i+' من 5">★</button>';
}).join('')+'</div>'+
'<div class="field"><label>تجربتك</label><textarea id="f-body" rows="4" placeholder="الخدمة، النضافة، المعاملة، السعر…"></textarea></div>'+
(S.name?'':'<div class="field"><label>اسمك (اختياري)</label><input id="f-rname" placeholder="مثال: نيرة م."></div>')+
(bk?'':'<div class="field"><label>رقم الحجز</label><input id="f-code" placeholder="MX-12345"><div class="tiny muted" style="margin-top:6px">رقم الحجز اللي وصلك بعد ما حجزتي عندهم.</div></div>')+
'<div style="display:grid;gap:10px;margin-top:16px">'+
'<button class="btn btn-primary" data-act="rev-save" data-id="'+esc(sid)+'" data-code="'+esc(bk?bk.code:'')+'">انشري التقييم</button>'+
'<button class="btn btn-ghost" data-act="auth-close">إلغاء</button></div></div>';
document.body.appendChild(b);
}
function setRevStars(v){
REV.rating=v;
var bs=document.querySelectorAll('#starpick button');
for(var i=0;i<bs.length;i++){ bs[i].setAttribute('aria-pressed', (+bs[i].getAttribute('data-v'))<=v?'true':'false'); }
}
function saveReview(sid,preCode){
var body=((document.getElementById('f-body')||{}).value||'').trim();
var nm=((document.getElementById('f-rname')||{}).value||'').trim();
var code=String(preCode||((document.getElementById('f-code')||{}).value||'')).trim().toUpperCase();
if(!code){ toast('محتاجين رقم الحجز عشان نتأكد إنك حجزتي عندهم'); return; }
if(body.length<10){ toast('اكتبي شوية تفاصيل عن تجربتك'); return; }
var btn=document.querySelector('[data-act="rev-save"]'); if(btn){ btn.disabled=true; btn.textContent='بننشر…'; }
sbRpc('xs_add_review',{p:{booking_code:code,salon_id:sid,rating:REV.rating,body:body,author_name:nm||S.name||''}}).then(function(r){
if(r&&r.ok){
closeSheet(); delete REV.cache[sid]; loadReviews(sid); loadStats();
if(S.view==='salon') render();
toast('شكراً! تقييمك اتنشر');
} else {
if(btn){ btn.disabled=false; btn.textContent='انشري التقييم'; }
var e=(r&&r.error)||'';
toast(e==='already'?'انت كتبتي تقييم للحجز ده قبل كده':
e==='no_booking'?'مفيش حجز بالرقم ده. هتلاقيه في «حجوزاتي».':
e==='cancelled'?'الحجز ده ملغي، فمش ينفع يتقيّم':
e==='rating'?'اختاري عدد النجوم':'مش عارفين ننشر التقييم دلوقتي');
}
}).catch(function(){ if(btn){ btn.disabled=false; btn.textContent='انشري التقييم'; } toast('مش قادرين ننشر دلوقتي، جرّبي تاني'); });
}
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];}); }
function money(n){ return Number(n||0).toLocaleString('en-US'); }
function pad(n){ return n<10?'0'+n:''+n; }
function todayISO(){ var d=new Date(); return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()); }
function dayISO(off){ var d=new Date(); d.setDate(d.getDate()+off); return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()); }
var AR_DAYS=['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
var AR_MON=['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
function dayParts(iso){ var p=iso.split('-'); var d=new Date(+p[0],+p[1]-1,+p[2]); return {d:d, wd:AR_DAYS[d.getDay()], day:d.getDate(), mon:AR_MON[d.getMonth()]}; }
function dayLabel(iso){ var x=dayParts(iso); if(iso===todayISO()) return 'النهاردة'; if(iso===dayISO(1)) return 'بكرة'; return x.wd; }
function fullDay(iso){ var x=dayParts(iso); return x.wd+' '+x.day+' '+x.mon; }
function t12(h,m){ var ap=h<12?'ص':'م'; var hh=h%12; if(hh===0) hh=12; return hh+':'+(m<10?'0':'')+m+' '+ap; }
function mapsLink(s){ return s.maps_url || ('https://www.google.com/maps/search/?api=1&query='+s.lat+','+s.lng); }
function initials(name){ var w=String(name||'X').trim().split(/\s+/)[0]; return w.slice(0,1).toUpperCase(); }
function haversine(a,b,c,d){ var R=6371, dLat=(c-a)*Math.PI/180, dLon=(d-b)*Math.PI/180;
var x=Math.sin(dLat/2)*Math.sin(dLat/2)+Math.cos(a*Math.PI/180)*Math.cos(c*Math.PI/180)*Math.sin(dLon/2)*Math.sin(dLon/2);
return 2*R*Math.asin(Math.sqrt(x)); }
function distTo(s){ var o=S.pos||{lat:DEF_LAT,lng:DEF_LNG}; if(s.lat==null) return null; return haversine(o.lat,o.lng,s.lat,s.lng); }
function hashSeed(str){ var h=2166136261; for(var i=0;i<str.length;i++){ h^=str.charCodeAt(i); h=Math.imul(h,16777619);} return h>>>0; }
function rng(seed){ var s=seed>>>0; return function(){ s^=s<<13; s>>>=0; s^=s>>17; s^=s<<5; s>>>=0; return s/4294967296; }; }
function hoursRange(s){
var t=String(s||'');
var re=/(\d{1,2}):(\d{2})\s*(ص|م)?/g, m, out=[];
while((m=re.exec(t))){ var h=+m[1], mi=+m[2], ap=m[3]; if(ap==='م'&&h<12) h+=12; if(ap==='ص'&&h===12) h=0; out.push(h*60+mi); }
if(out.length<2) return null;
var a=out[0], b=out[1];
if(b<=a) b+=24*60;
return [a,b];
}
function isOpen(s){
var r=hoursRange(s.hours); if(!r) return {open:true,label:'مفتوح'};
var now=new Date(), mins=now.getHours()*60+now.getMinutes();
var open = mins>=r[0] && mins<=r[1];
if(!open && mins+24*60<=r[1]) open=true;
return {open:open, label: open?'مفتوح':'مقفول', close:r[1]};
}
function closingLabel(s){
var r=hoursRange(s.hours); if(!r) return s.hours||'';
var h=Math.floor((r[1]%1440)/60), m=r[1]%60;
return 'مفتوح لحد '+t12(h,m);
}
function openingLabel(s){
var r=hoursRange(s.hours); if(!r) return 'مقفول';
var h=Math.floor((r[0]%1440)/60), m=r[0]%60;
return 'يفتح '+t12(h,m);
}
var IC={
bell:'<path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>',
back:'<path d="M15 18l-6-6 6-6"/>',
search:'<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
star:'<path d="M12 3l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 18l-5.9 3 1.2-6.5L2.5 9.9 9.1 9z"/>',
pin:'<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/>',
clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
phone:'<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2 4.2 2 2 0 0 1 4 2h3a2 2 0 0 1 2 1.7c.1 1 .4 2 .7 2.9a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.2-1.2a2 2 0 0 1 2.1-.5c.9.3 1.9.6 2.9.7A2 2 0 0 1 22 16.9z"/>',
home:'<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/>',
cal:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 11h18"/>',
user:'<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6.5 8-6.5S20 17 20 21"/>',
check:'<path d="M4 12.5l5.5 5.5L20 6.5"/>',
chev:'<path d="M9 6l6 6-6 6"/>',
heart:'<path d="M20.8 5.6a5 5 0 0 0-7.1 0L12 7.3l-1.7-1.7a5 5 0 1 0-7.1 7.1L12 21l8.8-8.3a5 5 0 0 0 0-7.1z"/>',
map:'<path d="M9 4 3 6.5v14L9 18l6 2.5 6-2.5v-14L15 6.5 9 4z"/><path d="M9 4v14M15 6.5v14"/>',
list:'<path d="M8 6h13M8 12h13M8 18h13"/><path d="M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>',
download:'<path d="M12 3v12"/><path d="M7.5 10.5 12 15l4.5-4.5"/><path d="M4 20h16"/>',
shield:'<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3z"/>',
globe:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 3 2.5 15 0 18M12 3c-2.5 3-2.5 15 0 18"/>',
target:'<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
lock:'<rect x="4" y="10" width="16" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
help:'<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.4 2.3c-.6.3-.9.8-.9 1.4v.6"/><path d="M12 17h.01"/>'
};
function svg(n,cls){ return '<svg viewBox="0 0 24 24" class="'+(cls||'')+'" aria-hidden="true">'+IC[n]+'</svg>'; }
function applyTheme(){
document.documentElement.setAttribute('data-theme', S.theme==='night'?'night':'soft');
var m=document.querySelector('meta[name="theme-color"]');
if(m) m.setAttribute('content', S.theme==='night'?'#0B0B10':'#FFF5F0');
}
function setTheme(t){
S.theme = (t==='night')?'night':'soft';
var p=profile(); p.theme=S.theme; if(S.phone) p.phone=S.phone; saveProfile(p);
applyTheme(); render();
if(SB.on && S.phone){ sbRpc('xs_set_profile',{p_phone:S.phone,p_name:S.name||null,p_theme:S.theme}).catch(function(){}); }
}
function parseHash(){
var h=(location.hash||'#/').replace(/^#\/?/,'');
var parts=h.split('/').filter(Boolean);
if(!parts.length) return {view:'home'};
if(parts[0]==='salon') return {view:'salon', salonId:parts[1]};
if(parts[0]==='done') return {view:'done', code:parts[1]};
if(parts[0]==='bookings') return {view:'bookings'};
if(parts[0]==='account') return {view:'account'};
if(parts[0]==='map') return {view:'map', mapSel:parts[1]||null};
return {view:'home'};
}
function go(h){ if(location.hash===h){ route(); } else { location.hash=h; } }
function route(){
var r=parseHash();
S.view=r.view;
if(r.salonId) S.salonId=r.salonId;
if(r.code) S.lastCode=r.code;
if(S.view==='map' && r.mapSel) MAP.sel=r.mapSel;
if(S.view==='salon' && S.salonId!==r.salonId){ S.service=null; S.time=null; }
if(S.view==='salon' && S.salonId===r.salonId && !S.service){ /* keep */ }
render(); window.scrollTo(0,0);
}
function bookingCode(){ return 'MX-'+Math.floor(10000+Math.random()*90000); }
function myBookings(){
var local=localBookings().filter(function(b){ return !S.phone || b.phone===S.phone || !b.phone; });
return local;
}
function createBooking(payload){
var row={code:bookingCode(), salon_id:payload.salon_id, salon_name:payload.salon_name, service_name:payload.service_name,
price:payload.price, booking_date:payload.booking_date, booking_time:payload.booking_time,
customer_name:payload.customer_name, phone:payload.phone, status:'confirmed', created_at:new Date().toISOString()};
var list=localBookings(); list.unshift(row); saveLocalBookings(list);
if(SB.on){
sbRpc('xs_create_booking',{p:payload}).then(function(res){
var r2=Array.isArray(res)?res[0]:res;
if(r2&&r2.code){ var l2=localBookings(); for(var i=0;i<l2.length;i++){ if(l2[i].code===row.code){ l2[i].code=r2.code; l2[i].id=r2.id; } } saveLocalBookings(l2); if(S.lastCode===row.code) S.lastCode=r2.code; }
}).catch(function(e){ console.warn('booking sync failed', e && e.message); });
}
return row;
}
function cancelBooking(code){
var list=localBookings(); for(var i=0;i<list.length;i++){ if(list[i].code===code) list[i].status='cancelled'; } saveLocalBookings(list);
if(SB.on) sbRpc('xs_cancel_booking',{p_code:code,p_phone:S.phone}).catch(function(){});
}
function slotsFor(salon, iso){
var r=hoursRange(salon.hours)||[11*60,22*60];
var rand=rng(hashSeed(salon.id+iso));
var out=[], step=45;
var now=new Date(), isToday=(iso===todayISO());
for(var t=r[0]; t+step<=r[1]; t+=step){
var h=Math.floor((t%1440)/60), m=t%60;
var taken = rand()<0.34;
var past = isToday && (h*60+m) <= (now.getHours()*60+now.getMinutes()+30);
out.push({t:t,label:t12(h,m),free:!taken&&!past});
}
return out;
}
function topbar(title, sub, right){
return '<div class="topbar"><div>'+
(title? '<div class="tb-title">'+esc(title)+'</div>':'<div class="logo"><i>X</i> Xbeauty</div>')+
(sub? '<div class="tb-sub">'+esc(sub)+'</div>':'')+
'</div>'+(right||'')+'</div>';
}
function bellBtn(){ return '<button class="icon-btn" data-act="bell" aria-label="الإشعارات">'+svg('bell')+'</button>'; }
function viewHome(){
var cats=[['all','الكل'],['قص','قص'],['صبغة','صبغة'],['سشوار','سشوار'],['بروتين','بروتين'],['مكياج','مكياج'],['هايلايت','هايلايت']];
var q=S.q.trim();
var list=SALONS.filter(function(s){
if(S.cat!=='all'){
var has=(s.services||[]).some(function(v){ return v.name.indexOf(S.cat)>=0; });
if(!has) return false;
}
if(q){ var hay=(s.name+' '+s.area+' '+(s.address||'')+' '+(s.services||[]).map(function(v){return v.name;}).join(' ')).toLowerCase();
if(hay.indexOf(q.toLowerCase())<0) return false; }
return true;
}).map(function(s){ s._d=distTo(s); return s; }).sort(function(a,b){ return (a._d==null?99:a._d)-(b._d==null?99:b._d); });
var h = topbar('', null, bellBtn());
h += '<div class="screen">';
h += '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px">'+
'<div><div style="font-size:22px;font-weight:800;letter-spacing:-.4px">'+(S.name?('أهلاً '+esc(S.name.split(' ')[0])):'أهلاً بيكي')+'</div>'+
'<div class="tb-sub">إسكندرية · '+SALONS.length+' صالون</div></div>'+
'<button class="icon-btn" data-act="toggle-map" aria-label="الخريطة">'+svg(S.mapMode?'list':'map')+'</button></div>';
h += '<div class="searchbar">'+svg('search')+'<input id="q" type="search" placeholder="دوري على صالون أو خدمة" value="'+esc(S.q)+'"></div>';
h += '<div class="chips">'+cats.map(function(c){
return '<button class="chip" data-act="cat" data-v="'+c[0]+'" aria-pressed="'+(S.cat===c[0])+'">'+c[1]+'</button>';
}).join('')+'</div>';
h += '<div class="sec-title"><h2>'+(q?'نتايج البحث':'صالونات قريبة منك')+'</h2><span>'+list.length+' صالون</span></div>';
if(!list.length){ h += '<div class="empty">'+svg('search')+'<div>مفيش صالون بالاسم ده. جرّبي كلمة تانية.</div></div>'; }
list.forEach(function(s){ h += salonCard(s); });
h += '</div>';
h += tabbar('home');
return h;
}
function salonCard(s){
var o=isOpen(s), rt=ratingOf(s);
var d=s._d!=null?s._d:distTo(s);
return '<div class="salon-card" data-act="open" data-id="'+esc(s.id)+'">'+
'<div class="thumb"><span>'+esc(initials(s.name))+'</span></div>'+
'<div class="sc-main">'+
'<div class="sc-name">'+esc(s.name)+' <span class="badge">'+esc(s.category==='A'?'A':'B+')+'</span></div>'+
'<div class="sc-meta">'+esc(s.area)+(d!=null?(' · '+d.toFixed(1)+' كم'):'')+' · <span class="stars">★</span> '+rt.avg.toFixed(1)+' <span style="opacity:.7">('+rt.n+')</span></div>'+
'<div class="sc-bottom"><div class="price">يبدأ من '+money(s.from_price)+' <small>ج.م</small></div>'+
'<span class="badge '+(o.open?'live':'')+'">'+(o.open?closingLabel(s):openingLabel(s))+'</span></div>'+
'</div></div>';
}
function viewSalon(){
var s=SALONS.filter(function(x){return x.id===S.salonId;})[0];
if(!s) return topbar('الصالون')+'<div class="screen"><div class="empty">الصالون مش موجود.</div></div>';
var o=isOpen(s), rt=ratingOf(s);
loadReviews(s.id);
var svc = S.service!=null ? s.services[S.service] : null;
var h = '<div class="screen" style="padding-top:6px">';
h += '<div style="display:flex;justify-content:space-between;margin-bottom:10px">'+
'<button class="icon-btn" data-act="back">'+svg('back')+'</button>'+
'<button class="icon-btn" data-act="fav" aria-label="حفظ">'+svg('heart')+'</button></div>';
h += '<div class="hero"><div class="mono">'+esc(initials(s.name))+'</div>'+
'<div class="live-dot">'+esc(o.open?closingLabel(s):openingLabel(s))+'</div></div>';
h += '<div class="detail-head"><h1>'+esc(s.name)+'</h1>'+
'<div class="sc-meta" style="margin-top:6px">'+esc(s.area)+' · '+esc(s.address||'')+'</div>'+
'<div style="display:flex;gap:8px;align-items:center;margin-top:10px;flex-wrap:wrap">'+
'<span class="badge">'+esc(s.category==='A'?'كلاس A':'كلاس B+')+'</span>'+
'<span class="badge live">حجز فوري</span>'+
starsHTML(rt.avg)+'<span class="tiny muted">'+rt.avg.toFixed(1)+' ('+rt.n+' تقييم)</span>'+
'</div>'+
'<div class="row"><span class="lbl">'+svg('clock')+' مواعيد العمل</span><span class="val">'+esc(s.hours||'يوميًا 11:00 ص – 10:00 م')+'</span></div>'+
'<div class="row"><span class="lbl">'+svg('pin')+' العنوان</span><span class="val">'+esc(s.address||s.area)+'</span></div>'+
'<div class="row"><span class="lbl">'+svg('phone')+' التليفون</span><a class="val" dir="ltr" href="tel:'+esc(String(s.phone).replace(/\s/g,''))+'" style="color:inherit;text-decoration:none;unicode-bidi:isolate">'+esc(s.phone)+'</a></div>'+
(s.lat!=null?'<div class="row"><span class="lbl">'+svg('map')+' الخريطة</span><a class="val" target="_blank" rel="noopener" href="'+esc(mapsLink(s))+'" style="color:var(--accent);text-decoration:none">افتحي في جوجل ماب</a></div>':'')+
'</div>';
h += '<div class="sec-title"><h2>الخدمات والأسعار</h2><span>اختاري الخدمة</span></div>';
s.services.forEach(function(v,i){
h += '<div class="svc" role="button" data-act="svc" data-i="'+i+'" aria-pressed="'+(S.service===i)+'">'+
'<div><div class="n">'+esc(v.name)+'</div><div class="d">'+v.duration_min+' دقيقة</div></div>'+
'<div class="p">'+money(v.price)+' ج</div></div>';
});
h += '<div class="sec-title"><h2>المواعيد المتاحة</h2><span>'+esc(fullDay(S.day||todayISO()))+'</span></div>';
h += '<div class="days">';
for(var i=0;i<7;i++){ var iso=dayISO(i), p=dayParts(iso);
h += '<button class="day" data-act="day" data-v="'+iso+'" aria-pressed="'+((S.day||todayISO())===iso)+'"><b>'+p.day+'</b><span>'+dayLabel(iso)+'</span></button>';
}
h += '</div><div class="times">';
slotsFor(s, S.day||todayISO()).forEach(function(sl){
h += '<button class="time" data-act="time" data-v="'+sl.label+'" '+(sl.free?'':'disabled')+' aria-pressed="'+(S.time===sl.label)+'">'+sl.label+'</button>';
});
h += '</div>';
h += revSection(s);
h += '</div>';
var price = svc? svc.price : s.from_price;
h += '<div class="bottom-bar"><div class="inner">'+
'<div class="bb-price"><small>'+(svc?esc(svc.name):'يبدأ من')+'</small><b>'+money(price)+' ج</b></div>'+
'<button class="btn btn-primary" data-act="book">'+(S.time?'احجزي '+esc(S.time):'اختاري ميعاد')+'</button>'+
'</div></div>';
return h;
}
function viewDone(){
var code=S.lastCode||'MX-48213';
var b=localBookings().filter(function(x){return x.code===code;})[0];
var h = '<div class="screen">';
h += '<div class="check-wrap"><div class="check">'+svg('check')+'</div></div>';
h += '<div style="text-align:center"><h1 style="margin:6px 0 4px;font-size:21px">تم الحجز</h1>'+
'<div class="tiny muted">'+(b&&b.phone?('هنبعتلك رسالة تأكيد على '+esc(b.phone)):'احفظي رقم الحجز ده، وهتلاقيه في «حجوزاتي»')+'</div></div>';
h += '<div class="code-box"><small>رقم الحجز</small><b>'+esc(code)+'</b></div>';
if(b){
h += '<div class="card">'+
'<div class="row"><span class="lbl">الصالون</span><span class="val">'+esc(b.salon_name)+'</span></div>'+
'<div class="row"><span class="lbl">الخدمة</span><span class="val">'+esc(b.service_name)+'</span></div>'+
'<div class="row"><span class="lbl">الميعاد</span><span class="val">'+esc(fullDay(b.booking_date))+' · '+esc(b.booking_time)+'</span></div>'+
'<div class="row"><span class="lbl">السعر</span><span class="val">'+money(b.price)+' ج.م</span></div>'+
'<div class="row"><span class="lbl">الدفع</span><span class="val">كاش في الصالون</span></div>'+
'</div>';
}
h += '<div style="display:grid;gap:10px;margin-top:16px">'+
'<button class="btn btn-primary" data-act="ics" data-code="'+esc(code)+'">أضيفي للكالندر</button>'+
'<button class="btn btn-ghost danger" data-act="cancel" data-code="'+esc(code)+'">إلغاء الحجز</button>'+
'<button class="btn btn-ghost" data-act="home">رجوع للرئيسية</button>'+
'</div>';
h += '</div>';
return h;
}
function viewBookings(){
var list=myBookings();
var h = topbar('حجوزاتي', list.length+' حجز', bellBtn());
h += '<div class="screen">';
if(!list.length){
h += '<div class="empty">'+svg('cal')+'<div>مفيش حجوزات لسه.<br>اختاري صالون وابدأي.</div>'+
'<div style="margin-top:16px"><button class="btn btn-primary" data-act="home">شوفي الصالونات</button></div></div>';
}
list.forEach(function(b){
var cancelled=b.status==='cancelled';
h += '<div class="bk"><div class="bk-top"><div><div style="font-weight:800;font-size:15px">'+esc(b.salon_name)+'</div>'+
'<div class="tiny muted" style="margin-top:3px">'+esc(b.service_name)+'</div></div>'+
'<div style="text-align:left"><div class="bk-code">'+esc(b.code)+'</div>'+
'<div class="badge '+(cancelled?'':'live')+'" style="margin-top:6px">'+(cancelled?'ملغي':'مؤكد')+'</div></div></div>'+
'<div class="bk-meta"><span>'+svg('cal','')+''+esc(fullDay(b.booking_date))+'</span><span>'+esc(b.booking_time)+'</span><span><b>'+money(b.price)+' ج</b></span></div>'+
(cancelled?'':'<div style="margin-top:12px"><button class="btn btn-ghost danger" data-act="cancel" data-code="'+esc(b.code)+'" style="padding:11px">إلغاء الحجز</button></div>')+
'</div>';
});
h += '</div>'+tabbar('bookings');
return h;
}
function viewAccount(){
var count=myBookings().filter(function(b){return b.status!=='cancelled';}).length;
var h = topbar('حسابي', null, bellBtn());
h += '<div class="screen">';
h += '<div class="card"><div class="profile">'+
'<div class="avatar">'+esc(initials(S.name||'X'))+'</div>'+
'<div style="flex:1"><div class="pf-name">'+esc(S.name||'زائرة')+'</div>'+
'<div class="pf-sub">'+esc(S.phone||'من غير تسجيل دخول · كل حاجة متاحة')+'</div></div>'+
'<div class="pill">'+count+' حجز</div></div>'+
(S.phone?'':'<div style="margin-top:14px"><button class="btn btn-ghost" data-act="auth" style="padding:12px">اسمك ورقمك (اختياري)</button></div>')+
'</div>';
h += '<div class="card" style="margin-top:12px">'+
'<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px">'+
'<div style="font-weight:700;font-size:14px">الثيم</div>'+svg('help','')+'</div>'+
'<div class="seg"><button data-act="theme" data-v="night" aria-pressed="'+(S.theme==='night')+'">ليل</button>'+
'<button data-act="theme" data-v="soft" aria-pressed="'+(S.theme==='soft')+'">وردي ناعم</button></div>'+
'<div class="tiny muted" style="margin-top:10px;line-height:1.6">بيتحفظ على جهازك، وبيتغيّر على طول من غير ما تفتحي التطبيق.</div>'+
'</div>';
h += '<div class="card" style="margin-top:12px;padding:6px 16px">';
h += acctRow('cal','حجوزاتي',count+' حجز','bookings');
h += acctRow('bell','الإشعارات','',null,true);
h += acctRow('globe','اللغة','العربية',null);
h += acctRow('pin','الموقع','إسكندرية',null);
h += '<div class="row" data-act="apk" style="cursor:pointer"><span class="lbl" style="color:var(--text);font-size:14px;font-weight:600">'+svg('download')+' نزّلي تطبيق Xbeauty (APK)</span><span class="val muted" style="display:flex;align-items:center;gap:6px">'+svg('chev')+'</span></div>';
h += acctRow('help','المساعدة والدعم','',null);
h += '</div>';
h += '<div class="tiny muted" style="text-align:center;padding:18px 0 6px">Xbeauty · نسخة 1.1</div>';
h += '</div>'+tabbar('account');
return h;
}
function acctRow(ic,label,val,goView,toggle){
return '<div class="row" '+(goView?'data-act="nav" data-v="'+goView+'" style="cursor:pointer"':'')+'>'+
'<span class="lbl" style="color:var(--text);font-size:14px;font-weight:600">'+svg(ic)+' '+esc(label)+'</span>'+
(toggle? '<button class="toggle" role="switch" aria-checked="'+S.notif+'" data-act="notif"></button>' :
'<span class="val muted" style="display:flex;align-items:center;gap:6px">'+(val?esc(val):'')+svg('chev')+'</span>')+
'</div>';
}
function tabbar(active){
var t=[['bookings','حجوزاتي','cal'],['home','الرئيسية','home'],['account','حسابي','user']];
return '<div class="tabbar"><div class="inner">'+t.map(function(x){
return '<button class="tab" data-act="nav" data-v="'+x[0]+'" aria-current="'+(active===x[0]?'page':'false')+'">'+svg(x[2])+'<span>'+x[1]+'</span></button>';
}).join('')+'</div></div>';
}
function render(){
var app=document.getElementById('app');
var html='';
if(S.view==='map') html=viewMap();
else if(S.view==='salon') html=viewSalon();
else if(S.view==='done') html=viewDone();
else if(S.view==='bookings') html=viewBookings();
else if(S.view==='account') html=viewAccount();
else html=viewHome();
app.innerHTML='<div class="wrap'+(S.view==='salon'?' has-bottombar':'')+'">'+html+'</div>';
applyTheme();
var q=document.getElementById('q');
if(q){ q.addEventListener('input',function(e){ S.q=e.target.value; var pos=e.target.selectionStart; render(); var n=document.getElementById('q'); if(n){ n.focus(); try{ n.setSelectionRange(pos,pos);}catch(err){} } }); }
if(S.view==='map'){ mountMap();
var mq=document.getElementById('mq');
if(mq) mq.addEventListener('input', function(){ applyMapFilter(); });
}
else if(MAP.inst){ try{ MAP.inst.remove(); }catch(e){} MAP.inst=null; MAP.markers={}; }
}
var MAP={inst:null,markers:{},user:null,sel:null};
function salonById(id){ return SALONS.filter(function(x){return x.id===id;})[0]; }
function centerOf(s){ return {lat:s.lat,lng:s.lng}; }
function pinHTML(s,active){
return '<div class="pin-wrap'+(active?' on':'')+'">'+
'<div class="pin-b">'+money(s.from_price)+'<span>ج</span></div>'+
'<div class="pin-t"></div>'+
'</div>';
}
function pinIcon(s,active){
return L.divIcon({className:'pin-host',html:pinHTML(s,active),iconSize:[64,44],iconAnchor:[32,42]});
}
function viewMap(){
var cats=[['all','الكل'],['قص','قص'],['صبغة','صبغة'],['سشوار','سشوار'],['بروتين','بروتين'],['مكياج','مكياج']];
var h='<div class="map-screen">';
h+='<div id="map"></div>';
h+='<div class="map-top">';
h+='  <div class="map-search">'+svg('search')+'<input id="mq" type="search" placeholder="دوري على صالون أو منطقة"><button class="map-x" data-act="home" aria-label="رجوع">'+svg('back')+'</button></div>';
h+='  <div class="map-chips">'+cats.map(function(c){
return '<button class="mchip" data-act="mapcat" data-v="'+c[0]+'" aria-pressed="'+(S.cat===c[0])+'">'+c[1]+'</button>';
}).join('')+'</div>';
h+='  <div class="map-countrow"><span class="map-count" id="mapCount">'+SALONS.length+' صالون على الخريطة</span></div>';
h+='</div>';
h+='<button class="map-fab'+(MAP.sel?' hide':'')+'" id="mapFab" data-act="locate" aria-label="قريب مني"><span>'+svg('target')+'</span><b>قريب مني</b></button>';
h+='<div class="map-sheet'+(MAP.sel?' show':'')+'" id="mapSheet">'+(MAP.sel?sheetHTML(salonById(MAP.sel)):'')+'</div>';
h+='</div>';
h+=tabbar('');
return h;
}
function sheetHTML(s){
if(!s) return '';
var o=isOpen(s), d=distTo(s), rt=ratingOf(s);
return '<div class="ms-card">'+
'<button class="ms-close" data-act="mclose" aria-label="إغلاق">×</button>'+
'<div class="ms-head"><div class="ms-thumb"><span>'+esc(initials(s.name))+'</span></div>'+
'<div class="ms-txt"><div class="ms-name">'+esc(s.name)+'</div>'+
'<div class="ms-meta">'+esc(s.area)+(d!=null?(' · '+d.toFixed(1)+' كم'):'')+' · <span class="stars">★</span> '+rt.avg.toFixed(1)+' <span style="opacity:.65">('+rt.n+')</span></div>'+
'<div class="ms-badges"><span class="badge">'+esc(s.category==='A'?'كلاس A':'كلاس B+')+'</span>'+
'<span class="badge '+(o.open?'live':'')+'">'+(o.open?closingLabel(s):openingLabel(s))+'</span></div>'+
'</div></div>'+
'<div class="ms-foot"><div class="price">يبدأ من '+money(s.from_price)+' <small>ج.م</small></div>'+
'<button class="btn btn-primary ms-btn" data-act="open" data-id="'+esc(s.id)+'">اعرضي الصالون</button></div>'+
'</div>';
}
function mountMap(){
var el=document.getElementById('map'); if(!el) return;
if(!window.L){ el.innerHTML='<div class="map-fallback">الخريطة محتاجة إنترنت.</div>'; return; }
if(MAP.inst){ try{ MAP.inst.remove(); }catch(e){} MAP.inst=null; }
MAP.markers={};
var dark = (S.theme==='night');
var tiles = dark
? 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}'
: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}';
var c = S.pos || {lat:DEF_LAT-0.010,lng:DEF_LNG};
if(MAP.sel && salonById(MAP.sel)) c = centerOf(salonById(MAP.sel));
MAP.inst = L.map(el,{zoomControl:false, attributionControl:true, zoomSnap:0.5, tap:true})
.setView([c.lat,c.lng], MAP.sel?15:12.8);
L.tileLayer(tiles,{maxZoom:16,attribution:'© Esri · HERE · Garmin · OpenStreetMap'}).addTo(MAP.inst);
L.control.zoom({position:'topright'}).addTo(MAP.inst);
if(S.pos){
MAP.user = L.marker([S.pos.lat,S.pos.lng],{icon:L.divIcon({className:'me-host',html:'<div class="me-dot"></div>',iconSize:[18,18],iconAnchor:[9,9]}),zIndexOffset:900}).addTo(MAP.inst);
}
MAP.group = (L.markerClusterGroup)
? L.markerClusterGroup({showCoverageOnHover:false, spiderfyOnMaxZoom:true, disableClusteringAtZoom:15, maxClusterRadius:52,
iconCreateFunction:function(c){ var n=c.getChildCount();
return L.divIcon({html:'<div class="cl"><b>'+n+'</b></div>',className:'cl-host',iconSize:[44,44],iconAnchor:[22,22]}); }})
: L.layerGroup();
MAP.inst.addLayer(MAP.group);
SALONS.forEach(function(s){
if(s.lat==null||s.lng==null) return;
var m=L.marker([s.lat,s.lng],{icon:pinIcon(s,MAP.sel===s.id),riseOnHover:true,zIndexOffset:MAP.sel===s.id?500:0});
m.on('click',function(){ selectSalon(s.id,true); });
MAP.markers[s.id]=m;
MAP.group.addLayer(m);
});
MAP.inst.on('click',function(){ var sh=document.getElementById('mapSheet'); if(sh&&sh.classList.contains('show')) closeSheetCard(); });
var sheet=document.getElementById('mapSheet');
if(sheet){
sheet.innerHTML=sheetHTML(MAP.sel?salonById(MAP.sel):null);
if(MAP.sel) sheet.classList.add('show'); else sheet.classList.remove('show');
}
applyMapFilter();
setTimeout(function(){ try{ MAP.inst.invalidateSize(); }catch(e){} },120);
}
function closeSheetCard(){
MAP.sel=null;
var fab=document.getElementById('mapFab'); if(fab) fab.classList.remove('hide');
var sh=document.getElementById('mapSheet'); if(sh){ sh.innerHTML=''; sh.classList.remove('show'); }
SALONS.forEach(function(x){ var m=MAP.markers[x.id]; if(m){ m.setIcon(pinIcon(x,false)); m.setZIndexOffset(0);} });
}
function selectSalon(id,fly){
MAP.sel=id;
var s=salonById(id);
SALONS.forEach(function(x){
var m=MAP.markers[x.id]; if(!m) return;
m.setIcon(pinIcon(x, x.id===id));
if(x.id===id) m.setZIndexOffset(500); else m.setZIndexOffset(0);
});
var sheet=document.getElementById('mapSheet');
if(sheet){ sheet.innerHTML=sheetHTML(s); sheet.classList.add('show'); }
var fab=document.getElementById('mapFab'); if(fab) fab.classList.add('hide');
if(fly && s && MAP.inst) MAP.inst.flyTo([s.lat,s.lng], Math.max(MAP.inst.getZoom(),14.6), {duration:.6});
}
function applyMapFilter(){
var inp=document.getElementById('mq');
var q=((inp&&inp.value)||'').trim().toLowerCase();
var n=0;
SALONS.forEach(function(s){
var m=MAP.markers[s.id]; if(!m) return;
var okCat=true;
if(S.cat!=='all'){ okCat=(s.services||[]).some(function(v){ return v.name.indexOf(S.cat)>=0; }); }
var okQ=true;
if(q){ var hay=(s.name+' '+s.area+' '+(s.address||'')).toLowerCase(); okQ=hay.indexOf(q)>=0; }
var show=okCat&&okQ;
var inGroup = MAP.group.hasLayer(m);
if(show){ if(!inGroup) MAP.group.addLayer(m); n++; }
else if(inGroup){ MAP.group.removeLayer(m); }
});
var c=document.getElementById('mapCount');
if(c) c.textContent=n+' صالون على الخريطة';
}
function locateMe(){
if(!navigator.geolocation){ toast('جهازك مش بيدعم تحديد الموقع'); return; }
toast('بندوّر على موقعك…');
navigator.geolocation.getCurrentPosition(function(p){
S.pos={lat:p.coords.latitude,lng:p.coords.longitude};
if(MAP.inst){
if(MAP.user){ MAP.user.setLatLng([S.pos.lat,S.pos.lng]); }
else { MAP.user=L.marker([S.pos.lat,S.pos.lng],{icon:L.divIcon({className:'me-host',html:'<div class="me-dot"></div>',iconSize:[18,18],iconAnchor:[9,9]}),zIndexOffset:900}).addTo(MAP.inst); }
MAP.inst.flyTo([S.pos.lat,S.pos.lng],14,{duration:.8});
}
var sheet=document.getElementById('mapSheet');
if(MAP.sel&&sheet) sheet.innerHTML=sheetHTML(salonById(MAP.sel));
toast('حدّدنا موقعك');
},function(){ toast('معرفناش نجيب موقعك، فعّلنا صلاحية الموقع'); },{timeout:9000,maximumAge:60000});
}
function openAuth(){
var b=document.createElement('div'); b.className='sheet-bg'; b.id='sheet';
b.innerHTML='<div class="sheet"><h3>بياناتك</h3><p>اختياري: لو كتبتي اسمك ورقمك، نحفظ حجوزاتك ونقدر نبلّغك. من غيرها التطبيق شغال عادي.</p>'+
'<div class="field"><label>الاسم</label><input id="f-name" placeholder="مثال: نيرة مصطفى" value="'+esc(S.name)+'"></div>'+
'<div class="field"><label>الموبايل</label><input id="f-phone" type="tel" inputmode="numeric" placeholder="01xxxxxxxxx" value="'+esc(S.phone)+'"></div>'+
'<div style="display:grid;gap:10px;margin-top:16px"><button class="btn btn-primary" data-act="auth-save">حفظ</button>'+
'<button class="btn btn-ghost" data-act="auth-close">إلغاء</button></div></div>';
document.body.appendChild(b);
}
function saveAuth(){
var n=(document.getElementById('f-name')||{}).value||'';
var p=(document.getElementById('f-phone')||{}).value||'';
n=n.trim(); p=p.replace(/\s/g,'');
if(n.length<2){ toast('اكتبي اسمك'); return; }
if(!p){ S.name=n; S.phone=''; var pr0=profile(); pr0.name=n; pr0.theme=S.theme; saveProfile(pr0); closeSheet(); render(); toast('اتحفظ'); return; }
if(p && !/^01\d{9}$/.test(p)){ toast('رقم الموبايل لازم يكون 11 رقم ويبدأ بـ 01'); return; }
S.name=n; S.phone=p;
var pr=profile(); pr.name=n; pr.phone=p; pr.theme=S.theme; saveProfile(pr);
closeSheet(); render();
if(SB.on){ sbRpc('xs_get_profile',{p_phone:p}).then(function(r){
var row=Array.isArray(r)?r[0]:r;
if(row&&row.theme&&row.theme!==S.theme){ S.theme=row.theme; applyTheme(); render(); }
}).catch(function(){}); }
toast('أهلاً '+n.split(' ')[0]);
}
function closeSheet(){ var s=document.getElementById('sheet'); if(s) s.remove(); }
var toastT=null;
function toast(msg){
var t=document.getElementById('toast');
if(!t){ t=document.createElement('div'); t.id='toast'; t.className='toast'; document.body.appendChild(t); }
t.textContent=msg; t.classList.add('show');
clearTimeout(toastT); toastT=setTimeout(function(){ t.classList.remove('show'); },2400);
}
function addToCalendar(code){
var b=localBookings().filter(function(x){return x.code===code;})[0]; if(!b){ toast('مش لاقية الحجز'); return; }
var p=b.booking_date.split('-'); var tp=b.booking_time.replace(/\s/g,'').split(':');
var hh=+tp[0], mm=+tp[1], ap=b.booking_time.indexOf('م')>=0?'pm':'am';
if(ap==='pm'&&hh<12) hh+=12; if(ap==='am'&&hh===12) hh=0;
var start=new Date(+p[0],+p[1]-1,+p[2],hh,mm); var end=new Date(start.getTime()+90*60000);
function f(d){ return d.getFullYear()+pad(d.getMonth()+1)+pad(d.getDate())+'T'+pad(d.getHours())+pad(d.getMinutes())+'00'; }
var ics=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Xbeauty//AR//EN','BEGIN:VEVENT',
'UID:'+code+'@xsalon','DTSTAMP:'+f(new Date()),
'DTSTART:'+f(start),'DTEND:'+f(end),
'SUMMARY:'+b.service_name+' - '+b.salon_name,
'DESCRIPTION:رقم الحجز '+code,'LOCATION:'+b.salon_name,'END:VEVENT','END:VCALENDAR'].join('\r\n');
var blob=new Blob([ics],{type:'text/calendar;charset=utf-8'});
var a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download='xbeauty-'+code+'.ics';
document.body.appendChild(a); a.click(); a.remove(); toast('اتضاف للكالندر');
}
document.addEventListener('click',function(e){
var el=e.target.closest('[data-act]'); if(!el) return;
var act=el.getAttribute('data-act');
if(act==='nav'){ var v=el.getAttribute('data-v'); go(v==='home'?'#/':'#/'+v); }
else if(act==='open'){ S.service=null; S.time=null; S.day=todayISO(); go('#/salon/'+el.getAttribute('data-id')); }
else if(act==='back'){ history.back(); }
else if(act==='home'){ go('#/'); }
else if(act==='cat'){ S.cat=el.getAttribute('data-v'); render(); }
else if(act==='toggle-map'){ go('#/map'); }
else if(act==='svc'){ var i=+el.getAttribute('data-i'); S.service=(S.service===i?null:i); render(); }
else if(act==='day'){ S.day=el.getAttribute('data-v'); S.time=null; render(); }
else if(act==='time'){ S.time=el.getAttribute('data-v'); render(); }
else if(act==='book'){
var s=SALONS.filter(function(x){return x.id===S.salonId;})[0]; if(!s) return;
if(S.service==null){ toast('اختاري الخدمة الأول'); return; }
if(!S.time){ toast('اختاري الميعاد'); return; }
var v=s.services[S.service];
var row=createBooking({salon_id:s.id,salon_name:s.name,service_name:v.name,price:v.price,
booking_date:S.day||todayISO(),booking_time:S.time,customer_name:S.name||'زائرة',phone:S.phone||''});
S.lastCode=row.code; go('#/done/'+row.code);
}
else if(act==='cancel'){ var c=el.getAttribute('data-code'); if(confirm('تأكيد إلغاء الحجز '+c+'؟')){ cancelBooking(c); toast('اتلغى الحجز'); go('#/bookings'); } }
else if(act==='ics'){ addToCalendar(el.getAttribute('data-code')); }
else if(act==='theme'){ setTheme(el.getAttribute('data-v')); }
else if(act==='auth'){ openAuth(); }
else if(act==='auth-save'){ saveAuth(); }
else if(act==='auth-close'){ closeSheet(); }
else if(act==='notif'){ S.notif=!S.notif; render(); }
else if(act==='bell'){ toast(S.notif?'مفيش إشعارات جديدة':'الإشعارات مقفولة'); }
else if(act==='fav'){ toast('اتحفظ في المفضلة'); }
else if(act==='mapcat'){ S.cat=el.getAttribute('data-v');
var chips=document.querySelectorAll('.mchip');
for(var ci=0;ci<chips.length;ci++){ chips[ci].setAttribute('aria-pressed', chips[ci].getAttribute('data-v')===S.cat?'true':'false'); }
applyMapFilter(); }
else if(act==='locate'){ locateMe(); }
else if(act==='mclose'){ closeSheetCard(); }
else if(act==='rev-open'){ openReview(el.getAttribute('data-id')); }
else if(act==='rev-star'){ setRevStars(+el.getAttribute('data-v')); }
else if(act==='rev-save'){ saveReview(el.getAttribute('data-id'), el.getAttribute('data-code')); }
else if(act==='apk'){ var a=document.createElement('a'); a.href='apk/xbeauty.apk'; a.download='xbeauty.apk'; document.body.appendChild(a); a.click(); a.remove(); toast('بننزّل تطبيق Xbeauty'); }
});
function boot(){
var pr=profile();
S.name=pr.name||''; S.phone=pr.phone||'';
var qs=new URLSearchParams(location.search||'');
S.theme=qs.get('theme')||pr.theme||'soft';
S.day=todayISO();
applyTheme();
if(navigator.geolocation){
navigator.geolocation.getCurrentPosition(function(p){ S.pos={lat:p.coords.latitude,lng:p.coords.longitude}; if(S.view==='home') render(); },function(){},{timeout:6000,maximumAge:600000});
}
window.addEventListener('hashchange',route);
route();
loadStats();
if(SB.on && S.phone){ sbRpc('xs_my_bookings',{p_phone:S.phone}).then(function(rows){
if(Array.isArray(rows)&&rows.length){
var local=localBookings();
rows.forEach(function(r){ if(!local.some(function(l){return l.code===r.code;})) local.push(r); });
saveLocalBookings(local); render();
}
}).catch(function(){}); }
}
document.addEventListener('DOMContentLoaded',boot);
window.XS={state:S};
})();