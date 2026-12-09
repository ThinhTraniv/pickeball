'use strict';
(() => {
  const api = supabase.createClient('https://beprgsjgwfbvldkevatl.supabase.co','sb_publishable_QPrZakOcENrT39DecFX21w_f2P39uOU',{
    auth:{storageKey:'so-san-auth-v1',storage:sessionStorage}
  });
  const defaults = {people:roster.map((name,i)=>({id:'roster-'+i,name})),sessions:[]};
  sortPeople(defaults.people);
  let uid=null, role='local', revision=-1, saving=false, reading=false, epoch=0;
  const status=t=>{$('authStatus').textContent=t};
  const localBook=()=>JSON.parse(localStorage.getItem(key))||structuredClone(defaults);
  function repaint() {
    renderLog();report();team();draw();
    document.body.dataset.access=role;
    if(role==='viewer')document.querySelectorAll('#editor input,#editor select').forEach(el=>el.disabled=true);
    $('manage').hidden=role!=='admin';
    $('bookMode').textContent={local:'Sổ trên thiết bị',pending:'Sổ chung · Chờ cấp quyền',viewer:'Sổ chung · Chỉ xem',admin:'Sổ chung · Quản trị viên'}[role];
    $('storageNote').textContent=uid?'Sổ chung lưu trên Supabase. Tệp minh chứng lưu riêng trên thiết bị đã thêm.':'Dữ liệu được lưu trong trình duyệt trên thiết bị này.';
    $('importLocal').hidden=role!=='admin'||revision!==0||!localBook().sessions.length;
  }
  async function read(force=false) {
    if(!uid||reading||saving)return;
    const request=epoch;
    reading=true;
    try {
      const {data,error}=await api.rpc('so_san_read');
      if(request!==epoch)return;
      if(error)throw error;
      if(data.role==='pending') {
        role='pending';revision=-1;draft=null;db=structuredClone(defaults);repaint();status('Email này chưa được duyệt để xem sổ.');return;
      }
      if(!force&&data.role===role&&data.revision===revision)return;
      if(draft && role==='admin' && data.role===role && !force){status('Sổ đã được sửa trên thiết bị khác. Đóng buổi đang nhập để tải bản mới.');return}
      role=data.role;revision=data.revision;draft=null;db=data.data||structuredClone(defaults);repaint();
      status(role==='admin'?'Đã đồng bộ. Bạn có thể cập nhật sổ và duyệt email.':'Đã đồng bộ sổ chung.');
      if(role==='admin'&&!$('accountBody').hidden)await listMembers();
    } catch {if(request===epoch){role='pending';revision=-1;db=structuredClone(defaults);draft=null;repaint();status('Chưa kết nối được sổ chung. Đang thử lại.')}} finally {reading=false}
  }
  window.sharedBook={
    active:()=>uid!==null,
    async save(next) {
      if(role!=='admin'||saving||reading){msg('Chưa thể lưu. Kiểm tra quyền sửa hoặc thử lại sau khi đồng bộ.');return false}
      const request=epoch;saving=true;
      try {
        const {data,error}=await api.rpc('so_san_save',{expected:revision,payload:next});
        if(request!==epoch)return false;
        if(error){msg(error.message.includes('Revision conflict')?'Buổi chưa lưu vì sổ đã đổi trên thiết bị khác. Đóng buổi để tải bản mới.':'Chưa lưu được lên sổ chung. Kiểm tra kết nối và quyền sửa.');return false}
        db=next;revision=data;$('importLocal').hidden=true;return true;
      }catch{msg('Chưa lưu được lên máy chủ. Kiểm tra kết nối rồi thử lại.');return false}finally{saving=false}
    }
  };
  async function listMembers(){
    const {data,error}=await api.rpc('so_san_members');
    if(error||role!=='admin')return;
    $('membersAllowed').replaceChildren();
    for(const {email} of data){
      const row=document.createElement('div');row.className='line';row.append(email);
      const button=document.createElement('button');button.textContent='Thu hồi';button.onclick=async()=>{
        if(!confirm('Thu hồi quyền xem của '+email+'?'))return;
        const {error}=await api.rpc('so_san_approve',{address:email,allow_view:false});
        if(error)status('Chưa thu hồi được quyền.');else await listMembers();
      };
      const invite=document.createElement('button');invite.textContent='Lấy link mời';
      invite.onclick=async()=>{
        const {data,error}=await api.functions.invoke('so-san-invite',{body:{email}});
        if(error||!data?.link){status('Chưa tạo được lời mời. Tài khoản đã kích hoạt có thể đăng nhập bằng mật khẩu.');return}
        try{await navigator.clipboard.writeText(data.link);status('Đã sao chép link dùng một lần. Gửi riêng cho '+email+'.')}
        catch{prompt('Gửi riêng link kích hoạt cho '+email,data.link)}
      };
      row.append(invite,button);$('membersAllowed').append(row);
    }
  }
  $('accountToggle').onclick=()=>{
    $('accountBody').hidden=!$('accountBody').hidden;
    $('accountToggle').setAttribute('aria-expanded',String(!$('accountBody').hidden));
    if(role==='admin'&&!$('accountBody').hidden)listMembers();
  };
  async function authenticate(signup){
    if(!$('loginForm').reportValidity()||!canClose())return;
    const email=$('loginEmail').value.trim(),password=$('loginPassword').value;
    if(signup&&password.length<8){status('Chọn mật khẩu có ít nhất 8 ký tự.');return}
    status('Đang kết nối…');
    const credentials={email,password};
    const {data,error}=signup?await api.auth.signUp({...credentials,options:{emailRedirectTo:location.origin+location.pathname}}):await api.auth.signInWithPassword(credentials);
    if(error){status('Supabase: '+error.message);return}
    $('loginPassword').value='';
    if(signup&&!data.session)status('Kiểm tra email xác nhận. Nếu chưa nhận được thư, liên hệ quản trị viên để cấp tài khoản.');
  }
  $('loginForm').onsubmit=e=>{e.preventDefault();authenticate(false)};
  $('signup').onclick=()=>authenticate(true);
  $('signout').onclick=async()=>{if(canClose()){const {error}=await api.auth.signOut({scope:'local'});if(error)status('Chưa đăng xuất được.')}};
  $('approveForm').onsubmit=async e=>{
    e.preventDefault();const {error}=await api.rpc('so_san_approve',{address:$('viewerEmail').value.trim(),allow_view:true});
    if(error)status('Chưa duyệt được email.');else{$('viewerEmail').value='';status('Đã cấp quyền xem cho email này.');await listMembers()}
  };
  $('importLocal').onclick=async()=>{
    if(role!=='admin'||revision!==0||!confirm('Đưa các buổi và chi phí trên thiết bị này vào sổ chung để email đã duyệt được xem?'))return;
    const local=localBook();if(await window.sharedBook.save({people:local.people,sessions:local.sessions})){repaint();status('Đã nhập các buổi từ thiết bị.')}
  };
  api.auth.onAuthStateChange((event,session)=>{
    const id=session?.user.id||null;
    if(id===uid)return;
    uid=id;epoch++;role=id?'pending':'local';revision=-1;draft=null;
    db=id?structuredClone(defaults):localBook();
    $('loginForm').hidden=!!id;$('signedIn').hidden=!id;$('identity').textContent=session?.user.email||'';
    $('accountToggle').textContent=id?'Tài khoản':'Đăng nhập sổ chung';$('membersAllowed').replaceChildren();
    status('');repaint();
    if(uid)setTimeout(()=>read(true),0);
  });
  document.getElementById('sessions').addEventListener('click',()=>{if(role==='viewer')document.querySelectorAll('#editor input,#editor select').forEach(el=>el.disabled=true)});
  const activation=new URLSearchParams(location.hash.slice(1)).get('invite');
  if(activation){
    history.replaceState(null,'',location.pathname+location.search);
    $('accountBody').hidden=false;
    api.auth.verifyOtp({type:'invite',token_hash:activation}).then(({error})=>{
      if(error){status('Link mời hết hạn hoặc đã được dùng. Hãy liên hệ quản trị viên.');return}
      $('setPassword').hidden=false;$('newPassword').focus();
    });
  }
  $('setPassword').onsubmit=async e=>{
    e.preventDefault();
    const {error}=await api.auth.updateUser({password:$('newPassword').value});
    if(error){status('Chưa lưu được mật khẩu. '+error.message);return}
    $('newPassword').value='';$('setPassword').hidden=true;status('Đã đặt mật khẩu. Bạn có thể đăng nhập trên thiết bị khác.');
  };
  setInterval(()=>{if(!document.hidden)read()},10000);
  window.addEventListener('focus',()=>read());
})();
