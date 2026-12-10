'use strict';
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>new Intl.NumberFormat('vi-VN').format(n)+' đ';
const clock=k=>String(Math.floor(k/2)).padStart(2,'0')+':'+(k%2?'30':'00');
const dateKey=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const short=d=>d.split('-').reverse().join('/');
const key='so-san-v1';
let db={people:[],sessions:[]},draft=null;
try{db=JSON.parse(localStorage.getItem(key))||db}catch{alert('Không thể đọc dữ liệu đã lưu trên thiết bị.')}
const roster = ['Thái Sơn','Đào Tuấn','Thanh Tài','Phước Thịnh','Đức Huy','Phan Hiếu','Tuyết Sương','Đại Long','Quốc Huy','Ngọc Trâm','Tấn Lộc','Vĩnh Sanh','Ngọc Hiếu','Huệ Thiện'];
const collator = new Intl.Collator('vi');
const normalized = text => text.normalize().trim().replace(/\s+/g,' ').toLocaleLowerCase('vi');
function sortPeople(people) {
  const given = p => p.name.trim().split(/\s+/).at(-1);
  return people.sort((a,b) => collator.compare(given(a),given(b)) || collator.compare(a.name,b.name));
}
roster.forEach((n,i) => {
  if (!db.people.some(p => normalized(p.name) === normalized(n))) db.people.push({id:'roster-'+i,name:n});
});
sortPeople(db.people);
async function commit(next){if(window.sharedBook?.active())return window.sharedBook.save(next);try{localStorage.setItem(key,JSON.stringify(next));db=next;return true}catch{msg('Không lưu được. Kiểm tra dung lượng và quyền lưu của trình duyệt.');return false}}
function msg(t){$('notice').textContent=t;if(t)$('notice').scrollIntoView({block:'nearest'})}
const name=id=>db.people.find(p=>p.id===id)?.name||'';
const option=(id,selected)=>'<option value="'+id+'" '+(id===selected?'selected':'')+'>'+esc(name(id))+'</option>';
const options=id=>db.people.map(p=>option(p.id,id)).join('');
const slots=s=>Array.from({length:s.end-s.start},(_,i)=>s.start+i);
const active=(s,k)=>Object.keys(s.play).filter(id=>s.play[id].includes(k));
const attending=s=>db.people.map(p=>p.id).filter(id=>s.play[id]?.some(k=>k>=s.start&&k<s.end));
async function addPeople(raw){const people=db.people.slice();for(const t of raw.split(/[,;\n]/)){const n=t.trim().normalize();if(n&&!people.some(p=>normalized(p.name)===normalized(n)))people.push({id:crypto.randomUUID(),name:n})}if(people.length===db.people.length){msg('Nhập tên mới để thêm vào nhóm.');return []}const added=people.slice(db.people.length);return await commit({...db,people:sortPeople(people)})?added:[]}
// Round each expense once. Assign leftover đồng by largest fractional share.
function allocate(shares,total){const parts=Object.entries(shares).map(([id,value])=>({id,n:Math.floor(value),fraction:value-Math.floor(value)}));parts.sort((a,b)=>b.fraction-a.fraction||a.id.localeCompare(b.id));let remainder=total-parts.reduce((sum,p)=>sum+p.n,0);return parts.map(p=>[p.id,p.n+(remainder-->0?1:0)])}
function ledger(s){const due={},paid={},shares={};let raw=0;const add=(o,id,n)=>o[id]=(o[id]||0)+n;
 for(const k of slots(s)){const ids=active(s,k),cost=(s.rates[k]??s.rate)/2;raw+=cost;for(const id of ids)add(shares,id,cost/ids.length)}
 const court=Math.round(raw);for(const [id,n] of allocate(shares,court))add(due,id,n);add(paid,s.payer,court);
 let extras=0;for(const e of s.extras){extras+=e.amount;add(paid,e.payer,e.amount);const split=Object.fromEntries(e.users.map(id=>[id,e.amount/e.users.length]));for(const [id,n] of allocate(split,e.amount))add(due,id,n)}
 for (const [id, entry] of Object.entries(s.personal || {})) {
   if (!entry.amount) continue;
   extras += entry.amount;
   add(due,id,entry.amount);
   add(paid,entry.payer || s.payer,entry.amount);
 }
 return {due,paid,total:court+extras,court,extras}}
function settlements(due,paid){const entries=[...new Set([...Object.keys(due),...Object.keys(paid)])].map(id=>({id,n:(paid[id]||0)-(due[id]||0)}));const debt=entries.filter(p=>p.n<0),credit=entries.filter(p=>p.n>0),out=[];let j=0;for(const p of debt)while(p.n<0){const q=credit[j],n=Math.min(-p.n,q.n);out.push([p.id,q.id,n]);p.n+=n;q.n-=n;if(!q.n)j++}return out}
function renderLog(){const list=db.sessions.filter(s=>s.date===$('day').value).sort((a,b)=>a.start-b.start);$('sessions').innerHTML=list.map(s=>'<article class="session"><div class="cardhead"><div><h3>'+clock(s.start)+' – '+clock(s.end)+'</h3><p>'+attending(s).length+' người · '+money(ledger(s).total)+'</p></div><div class="session-actions"><button data-edit="'+s.id+'">Xem / sửa</button><button data-proof="'+s.id+'">Minh chứng</button><button data-delete="'+s.id+'">Xóa buổi</button></div></div></article>').join('')||'<div class="panel empty"><h3>Chưa có buổi đánh</h3><p class="muted">Thêm buổi đầu tiên cho ngày '+short($('day').value)+'.</p></div>';renderDeleted()}
function renderDeleted() {
 const rows=(db.deleted||[]).filter(s=>s.date===$('day').value);
 $('deleted').innerHTML=rows.length ? '<details><summary>Buổi đã xóa ('+rows.length+')</summary>'+rows.map(s=>'<div class="line"><span>'+clock(s.start)+' – '+clock(s.end)+'</span><button data-restore="'+s.id+'">Khôi phục</button></div>').join('')+'</details>' : '';
}
$('deleted').onclick=async ({target})=>{
 const session=db.deleted?.find(s=>s.id===target.dataset.restore);
 if(session && await commit({...db,deleted:db.deleted.filter(s=>s.id!==session.id),sessions:[...db.sessions,session]})){renderLog();msg('Đã khôi phục buổi đánh.')}
};
function newDraft(){return {id:crypto.randomUUID(),date:$('day').value,start:36,end:40,play:{},rate:0,rates:{},payer:db.people[0]?.id||'',extras:[]}}
function duration(a,b) {
  const n=(b-a)*30;
  return [n>=60 ? Math.floor(n/60)+' tiếng' : '', n%60 ? '30 phút' : ''].filter(Boolean).join(' ');
}
function timeline(s) {
  // Existing sessions may use hours outside the new default range.
  const lo=Math.min(12,s.start), hi=Math.max(46,s.end);
  const handle=(id,label,value)=>`<input id="${id}" type="range" aria-label="${label}" aria-valuetext="${clock(value)}" min="${lo}" max="${hi}" step="1" value="${value}">`;
  return `<section class="timeline"><div class="time-head"><div><small>Khung giờ đánh</small><strong id="timeSpan">${clock(s.start)} – ${clock(s.end)}</strong></div><span id="duration">${duration(s.start,s.end)}</span></div>
    <div class="dual" style="--a:${100*(s.start-lo)/(hi-lo)}%;--b:${100*(s.end-lo)/(hi-lo)}%"><div class="rail"></div>${handle('start','Giờ bắt đầu',s.start)}${handle('end','Giờ kết thúc',s.end)}</div>
    <div class="ticks"><span>${clock(lo)}</span><span>${clock(hi)}</span></div>
    <div class="row manual-time"><label>Bắt đầu<input type="time" data-time="start" min="${clock(lo)}" max="${clock(Math.min(47,hi-1))}" step="1800" value="${clock(s.start)}"></label>
    <label>Kết thúc<input type="time" data-time="end" min="${clock(lo+1)}" max="${clock(Math.min(47,hi))}" step="1800" value="${clock(s.end===48?0:s.end)}"></label></div></section>`;
}
function expenseRows(s,ids) {
  if (!ids.length) return '<small>Tick người đánh để nhập khoản chi cho từng người.</small>';
  return '<small>Người ứng tiền sân mặc định trả các khoản này. Có thể đổi người ứng bên dưới.</small><div class="spend-grid"><b>Thành viên</b><b>Khoản chi</b><b>Giá tiền (đ)</b>'+
    ids.map(id=>{
      const e=s.personal?.[id]||{};
      return `<span>${esc(name(id))}</span><input aria-label="Khoản chi của ${esc(name(id))}" data-owner="${id}" data-col="item" placeholder="Nước" value="${esc(e.item||'')}"><input type="number" min="0" step="1" inputmode="numeric" aria-label="Giá tiền của ${esc(name(id))}" data-owner="${id}" data-col="amount" placeholder="0" value="${e.amount||''}"><label class="expense-note">Ghi chú<input data-owner="${id}" data-col="note" value="${esc(e.note||'')}" placeholder="Không bắt buộc"></label>`;
    }).join('')+'</div><details><summary>Đổi người ứng khoản phát sinh</summary><div class="row">'+ids.map(id=>`<label>${esc(name(id))}<select data-owner="${id}" data-col="payer"><option value="">Theo người ứng tiền sân</option>${options(s.personal?.[id]?.payer)}</select></label>`).join('')+'</div></details>';
}
function draw(){const s=draft;$('editor').hidden=!s;if(!s)return;const ids=attending(s),ks=slots(s);
 $('editor').innerHTML='<h2>Buổi đánh ngày '+short(s.date)+'</h2>'+timeline(s)+'<fieldset><legend>Người đánh:</legend><form id="quickJoin" class="row"><label>Nhập tên người đánh<input id="joinNames" list="knownNames" placeholder="Một hoặc nhiều tên, cách nhau bằng dấu phẩy" required></label><datalist id="knownNames">'+db.people.map(p=>'<option value="'+esc(p.name)+'"></option>').join('')+'</datalist><button>Thêm vào buổi</button></form><div class="slots roster">'+db.people.map(p=>'<label><input type="checkbox" data-person="'+p.id+'" '+(ids.includes(p.id)?'checked':'')+'>'+esc(p.name)+'</label>').join('')+'</div></fieldset>'+
 (ids.length?'<details class="attendance"><summary>Thời gian đánh của từng người</summary><small>Bỏ chọn những nửa giờ người đó nghỉ.</small>'+ids.map(id=>'<div class="person"><b>'+esc(name(id))+'</b><div class="slots">'+ks.map(k=>'<label><input type="checkbox" data-slot="'+k+'" data-who="'+id+'" '+(s.play[id].includes(k)?'checked':'')+'>'+clock(k)+'–'+clock(k+1)+'</label>').join('')+'</div></div>').join('')+'</details>':'')+
 '<fieldset><legend>Tiền sân</legend><div class="row"><label>Giá thuê mỗi giờ (đ)<input id="rate" type="number" min="0" step="1" value="'+(s.rate||'')+'" placeholder="120000"></label><label>Người ứng tiền sân<select id="payer">'+options(s.payer)+'</select></label></div><details><summary>Giá khác theo khung giờ</summary><small>Nhập đơn giá theo giờ cho khoảng cần đổi. Ô trống dùng giá chung.</small><div class="row">'+ks.map(k=>'<label>'+clock(k)+'–'+clock(k+1)+'<input type="number" min="0" step="1" data-rate="'+k+'" value="'+(s.rates[k]??'')+'"></label>').join('')+'</div></details></fieldset>'+
 '<fieldset><legend>Khoản phát sinh</legend>'+expenseRows(s,ids)+(s.extras.length?'<h3>Khoản chia chung đã ghi</h3>':'')+s.extras.map((e,i)=>'<div class="expense" data-exp="'+i+'"><div class="row"><label>Mua gì?<input data-f="item" value="'+esc(e.item)+'" placeholder="Nước uống"></label><label>Số tiền (đ)<input type="number" data-f="amount" min="1" value="'+(e.amount||'')+'"></label><label>Người ứng<select data-f="payer">'+options(e.payer)+'</select></label><label>Ghi chú<input data-f="note" value="'+esc(e.note||'')+'"></label></div><p>Chia khoản này cho</p><div class="slots">'+ids.map(id=>'<label><input type="checkbox" data-user="'+id+'" '+(e.users.includes(id)?'checked':'')+'>'+esc(name(id))+'</label>').join('')+'</div><button data-drop="'+i+'">Bỏ khoản này</button></div>').join('')+'</fieldset><div class="row"><button class="primary" id="save">Lưu buổi đánh</button><button id="cancel">Đóng</button></div>'}
$('editor').onsubmit=async e=>{
 if(e.target.id!=='quickJoin')return;
 e.preventDefault();
 const names=$('joinNames').value.split(/[,;\n]/).map(normalized).filter(Boolean);
 if(!names.length)return;
 if(names.some(n=>!db.people.some(p=>normalized(p.name)===n))&&!(await addPeople($('joinNames').value)).length)return;
 for(const person of db.people.filter(p=>names.includes(normalized(p.name)))){
   if(!attending(draft).includes(person.id))draft.play[person.id]=slots(draft);
 }
 draw();$('joinNames').focus();
};
function valid(s){if(!s.date)return 'Chọn ngày đánh.';for(const k of slots(s))if(!active(s,k).length)return 'Chưa có người đánh từ '+clock(k)+' đến '+clock(k+1)+'.';const price=n=>Number.isSafeInteger(n)&&n>=0&&n<=1e10;if(!s.payer||!price(s.rate)||slots(s).some(k=>!price(s.rates[k]??s.rate)))return 'Kiểm tra người ứng và giá thuê theo giờ.';if(!slots(s).some(k=>(s.rates[k]??s.rate)>0))return 'Nhập đơn giá sân.';for(const entry of Object.values(s.personal||{}))if(!price(entry.amount??0)||(entry.item?.trim()&&!entry.amount))return 'Nhập số tiền hợp lệ cho khoản phát sinh.';
for(const e of s.extras)if(!e.item.trim()||!price(e.amount)||!e.amount||!e.payer||!e.users.length)return 'Mỗi khoản phát sinh cần tên món, số tiền, người ứng và người cùng chia.';return ''}
function begin(s){draft=s;draw();msg('');$('editor').scrollIntoView({behavior:'smooth'})}
function canClose(){return !draft||confirm('Đóng buổi đang nhập và bỏ thay đổi chưa lưu?')}
$('new').onclick=()=>{if(canClose())begin(newDraft())};$('sessions').onclick=async e=>{const deleting=db.sessions.find(s=>s.id===e.target.dataset.delete);
 if(deleting){
   if(!confirm('Xóa buổi '+short(deleting.date)+' từ '+clock(deleting.start)+' đến '+clock(deleting.end)+' khỏi báo cáo?'))return;
   if(await commit({...db,sessions:db.sessions.filter(s=>s.id!==deleting.id),deleted:[...(db.deleted||[]),deleting]})){
     if(draft?.id===deleting.id){draft=null;draw()}renderLog();msg('Đã xóa. Bạn có thể khôi phục ở mục Buổi đã xóa.');
   }
   return;
 }
 const id=e.target.dataset.edit;if(id&&canClose())begin(structuredClone(db.sessions.find(s=>s.id===id)))};
$('day').onchange=()=>{if(!canClose()){$('day').value=draft.date;return}if(!$('day').value)$('day').value=dateKey(new Date());draft=null;draw();renderLog()};
$('editor').oninput=({target:t})=>{const s=draft;if(t.id==='rate')s.rate=Number(t.value);if(t.dataset.rate!==undefined){if(t.value==='')delete s.rates[t.dataset.rate];else s.rates[t.dataset.rate]=Number(t.value)}if(t.id==='payer')s.payer=t.value;if(t.dataset.f){s.extras[+t.closest('[data-exp]').dataset.exp][t.dataset.f]=t.dataset.f==='amount'?Number(t.value):t.value}if(t.dataset.owner){
 const personal=s.personal ||= {}, entry=personal[t.dataset.owner] ||= {};
 entry[t.dataset.col]=t.dataset.col==='amount'?Number(t.value):t.value;
}
if(t.type==='range'){
 const a=$('start'), b=$('end');
 if(t===a)a.value=Math.min(+a.value,+b.value-1);else b.value=Math.max(+b.value,+a.value+1);
 const rail=t.closest('.dual'), percent=v=>100*(v-a.min)/(a.max-a.min)+'%';
 rail.style.setProperty('--a',percent(a.value));rail.style.setProperty('--b',percent(b.value));
 t.setAttribute('aria-valuetext',clock(+t.value));$('timeSpan').textContent=clock(+a.value)+' – '+clock(+b.value);
 $('duration').textContent=duration(+a.value,+b.value);
}};
$('editor').onchange=({target:t})=>{const s=draft;if(t.dataset.time){
 const key=t.dataset.time, parts=t.value.split(':').map(Number), value=parts[0]*2+parts[1]/30;
 if(!t.value||![0,30].includes(parts[1])||value<Math.min(12,s.start)||value>Math.max(46,s.end)||(key==='start'?value>=s.end:value<=s.start)){
   draw();msg('Chọn giờ trong khung cho phép, theo nấc 30 phút. Giờ kết thúc phải sau giờ bắt đầu.');return;
 }
 const slider=$(key);slider.value=value;slider.dispatchEvent(new Event('change',{bubbles:true}));return;
 }
 const previous=structuredClone(s);if(t.id==='start'||t.id==='end'){const old=slots(s),full=attending(s).filter(id=>old.every(k=>s.play[id].includes(k)));s[t.id]=+t.value;s.end=Math.max(s.start+1,s.end);for(const id of Object.keys(s.play))s.play[id]=full.includes(id)?slots(s):s.play[id].filter(k=>k>=s.start&&k<s.end);for(const k of Object.keys(s.rates))if(!slots(s).includes(+k))delete s.rates[k]}else if(t.dataset.person){s.play[t.dataset.person]=t.checked?slots(s):[]}else if(t.dataset.slot!==undefined){const arr=s.play[t.dataset.who],k=+t.dataset.slot;s.play[t.dataset.who]=t.checked?[...arr,k]:arr.filter(a=>a!==k)}else if(t.dataset.user){const e=s.extras[+t.closest('[data-exp]').dataset.exp],id=t.dataset.user;e.users=t.checked?[...e.users,id]:e.users.filter(x=>x!==id);return}else return;const ids=attending(s);
 const removed=attending(previous).filter(id=>!ids.includes(id));
 if(removed.some(id=>s.personal?.[id]?.amount||s.personal?.[id]?.item||s.personal?.[id]?.note||s.extras.some(e=>e.users.includes(id)))&&!confirm('Bỏ người đánh và bỏ phần phát sinh của họ khỏi buổi này?')){draft=previous;draw();return}
 for(const id of removed)if(s.personal)delete s.personal[id];
 for(const e of s.extras)e.users=e.users.filter(id=>ids.includes(id));
 const editingSlots=t.dataset.slot!==undefined;
 draw();
 if(editingSlots)document.querySelector('.attendance')?.setAttribute('open','');
 if(t.type==='range')$(t.id).focus({preventScroll:true})};
$('editor').onclick=async ({target:t})=>{const s=draft;if(t.dataset.drop!==undefined){s.extras.splice(+t.dataset.drop,1);draw()}if(t.id==='cancel'&&canClose()){draft=null;draw();msg('')}if(t.id==='save'){const err=valid(s);if(err)return msg(err);if(await commit({...db,sessions:[...db.sessions.filter(a=>a.id!==s.id),s]})){draft=null;draw();renderLog();msg('Đã lưu buổi đánh.')}}};
function team(){$('members').innerHTML=db.people.map(p=>'<span class="chip">'+esc(p.name)+'</span>').join('')}
$('addTeam').onsubmit=async e=>{e.preventDefault();if((await addPeople($('names').value)).length){$('names').value='';msg('');team()}};
function weekly(){const day=new Date(($('weekDay').value||dateKey(new Date()))+'T12:00:00');day.setDate(day.getDate()-(day.getDay()+6)%7);const start=dateKey(day);day.setDate(day.getDate()+6);const end=dateKey(day),list=db.sessions.filter(s=>s.date>=start&&s.date<=end),due={},paid={};let total=0;for(const s of list){const l=ledger(s);total+=l.total;for(const [id,n] of Object.entries(l.due))due[id]=(due[id]||0)+n;for(const [id,n] of Object.entries(l.paid))paid[id]=(paid[id]||0)+n}return {start,end,list,due,paid,total,trans:settlements(due,paid)}}
function report(){const w=weekly();$('export').disabled=!w.list.length;$('report').innerHTML='<div class="panel"><h2>'+short(w.start)+' – '+short(w.end)+'</h2><div class="metric">'+money(w.total)+'</div><small>Tổng chi · '+w.list.length+' buổi đánh</small></div>'+(w.list.length?'<div class="panel"><h3>Cần chuyển trong tuần</h3>'+ (w.trans.map(([a,b,n])=>'<div class="line"><span>'+esc(name(a))+' chuyển cho <b>'+esc(name(b))+'</b></span><b>'+money(n)+'</b></div>').join('')||'Các khoản đã cân bằng.')+'<button id="copy">Sao chép gửi nhóm</button></div><div class="panel"><h3>Chi tiết từng người</h3>'+db.people.filter(p=>p.id in w.due||p.id in w.paid).map(p=>'<div class="person"><b>'+esc(p.name)+'</b><div>Phần chia '+money(w.due[p.id]||0)+' · Đã ứng '+money(w.paid[p.id]||0)+'</div></div>').join('')+'</div>':'<p>Tuần này chưa có buổi đánh.</p>')}
$('report').onclick=async e=>{if(e.target.id!=='copy')return;const w=weekly(),t=['Tiền pickleball '+short(w.start)+' – '+short(w.end),'Tổng chi '+money(w.total),...w.trans.map(([a,b,n])=>name(a)+' chuyển cho '+name(b)+' '+money(n))].join('\n');try{await navigator.clipboard.writeText(t);msg('Đã sao chép báo cáo.')}catch{prompt('Sao chép nội dung gửi nhóm',t)}};
$('export').onclick=()=>{const w=weekly(),rows=[['Tuần',short(w.start),short(w.end)],['Thành viên','Phần chia (đ)','Đã ứng (đ)','Cần nộp ròng (đ)'],...db.people.filter(p=>p.id in w.due||p.id in w.paid).map(p=>[p.name,w.due[p.id]||0,w.paid[p.id]||0,(w.due[p.id]||0)-(w.paid[p.id]||0)]),[],['Người chuyển','Người nhận','Số tiền (đ)'],...w.trans.map(([a,b,n])=>[name(a),name(b),n])];const quote=v=>'"'+((typeof v==='string'&&/^\s*[=+@-]/.test(v)?"'":'')+String(v)).replaceAll('"','""')+'"';const url=URL.createObjectURL(new Blob(['\ufeff'+rows.map(r=>r.map(quote).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='tien-san-'+w.start+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
document.querySelector('nav').onclick=({target:t})=>{if(!t.dataset.tab)return;for(const id of ['log','week','team','evidence'])$(id).hidden=id!==t.dataset.tab;document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('active',b===t));msg('');if(t.dataset.tab==='week')report();if(t.dataset.tab==='team')team();if(t.dataset.tab==='log'&&draft){draft.payer||=db.people[0]?.id||'';draw()}};
$('day').value=$('weekDay').value=dateKey(new Date());$('weekDay').onchange=report;renderLog();
