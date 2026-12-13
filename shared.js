'use strict';
(() => {
  const api = supabase.createClient('https://beprgsjgwfbvldkevatl.supabase.co','sb_publishable_QPrZakOcENrT39DecFX21w_f2P39uOU',{
    auth:{storageKey:'so-san-auth-v1',storage:sessionStorage}
  });
  const adminEmail='phuocthinh8940@gmail.com';
  const accountDomain='@users.so-san.example.com';
  const loginName=email=>email.endsWith(accountDomain)?email.slice(0,-accountDomain.length):email;
  const evidenceFeed=initEvidenceFeed(api);
  const defaults = {people:roster.map((name,i)=>({id:'roster-'+i,name})),sessions:[]};
  sortPeople(defaults.people);
  let uid=null, role='local', canEdit=false, revision=-1, saving=false, reading=false, epoch=0;
  const status=t=>{$('authStatus').textContent=t};
  const localBook=()=>JSON.parse(localStorage.getItem(key))||structuredClone(defaults);
  function repaint() {
    renderLog();report();team();draw();
    document.body.dataset.access=role==='viewer'&&canEdit?'editor':role;
    if(role==='viewer'&&!canEdit)document.querySelectorAll('#editor input,#editor select').forEach(el=>el.disabled=true);
    const canView=role==='admin'||role==='viewer';
    $('ledgerUI').hidden=!canView;
    evidenceFeed.setAccess(canView ? uid : null);
    $('accountToggle').hidden=!canView;
    $('manage').hidden=role!=='admin';
    $('changePassword').hidden=role==='change_password'||role==='pending';
    if(!canView){
      $('accountBody').hidden=false;
      if($('proofDialog').open)$('proofDialog').close();
    }
    if(role==='change_password')$('setPassword').hidden=false;
    $('bookMode').textContent={local:'Đăng nhập Sổ sân',pending:'Sổ chung · Kiểm tra quyền',change_password:'Đổi mật khẩu tạm',viewer:canEdit?'Sổ chung · Có quyền sửa':'Sổ chung · Chỉ xem',admin:'Sổ chung · Quản trị viên'}[role];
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
      if(data.role==='pending'||data.role==='change_password') {
        role=data.role;canEdit=false;revision=-1;draft=null;db=structuredClone(defaults);repaint();status(role==='pending'?'Tài khoản chưa có quyền xem hoặc phiên đã hết hạn. Hãy đăng nhập lại.':'Đặt mật khẩu mới để mở sổ.');return;
      }
      const mayEdit=data.can_edit===true||data.role==='admin';
      if(!force&&data.role===role&&mayEdit===canEdit&&data.revision===revision)return;
      if(draft && canEdit && mayEdit && data.role===role && !force){status('Sổ đã được sửa trên thiết bị khác. Đóng buổi đang nhập để tải bản mới.');return}
      role=data.role;canEdit=mayEdit;revision=data.revision;draft=null;db=data.data||structuredClone(defaults);repaint();
      status(role==='admin'?'Đã đồng bộ. Bạn có thể cập nhật sổ và quản lý tài khoản.':canEdit?'Đã đồng bộ. Bạn có thể cập nhật sổ.':'Đã đồng bộ sổ chung.');
      if(role==='admin'&&!$('accountBody').hidden)await listMembers();
    } catch {if(request===epoch){role='pending';canEdit=false;revision=-1;db=structuredClone(defaults);draft=null;repaint();status('Chưa kết nối được sổ chung. Đang thử lại.')}} finally {reading=false}
  }
  window.sharedBook={
    active:()=>true,
    async save(next) {
      if(!canEdit||saving||reading){msg('Chưa thể lưu. Kiểm tra quyền sửa hoặc thử lại sau khi đồng bộ.');return false}
      const request=epoch;saving=true;
      try {
        const {data,error}=await api.rpc('so_san_save',{expected:revision,payload:next});
        if(request!==epoch)return false;
        if(error){msg(error.message.includes('Revision conflict')?'Buổi chưa lưu vì sổ đã đổi trên thiết bị khác. Đóng buổi để tải bản mới.':'Chưa lưu được lên sổ chung. Kiểm tra kết nối và quyền sửa.');return false}
        db=next;revision=data;$('importLocal').hidden=true;return true;
      }catch{msg('Chưa lưu được lên máy chủ. Kiểm tra kết nối rồi thử lại.');return false}finally{saving=false}
    }
  };
  async function accountAction(body) {
    const {data,error}=await api.functions.invoke('so-san-accounts',{body});
    if(error){
      const info=await error.context?.json?.().catch(()=>null);
      throw new Error(info?.error||'Không thực hiện được. Kiểm tra quyền rồi thử lại.');
    }
    return data;
  }
  function showTemporary(username,password){
    $('temporaryUser').value=username;
    $('temporaryPassword').value=password;
    $('temporaryDialog').showModal();
  }
  $('temporaryDialog').addEventListener('close',()=>{
    $('temporaryUser').value='';$('temporaryPassword').value='';
  });
  async function listMembers(){
    const {data,error}=await api.rpc('so_san_members');
    if(error||role!=='admin')return;
    $('membersAllowed').replaceChildren();
    for(const {email} of data){
      const row=document.createElement('div');row.className='line';row.append(loginName(email));
      const reset=document.createElement('button');reset.textContent='Đặt lại mật khẩu';
      reset.onclick=async()=>{
        if(!confirm('Đặt lại mật khẩu và kết thúc các phiên cũ của '+loginName(email)+'?'))return;
        reset.disabled=true;
        try {const result=await accountAction({action:'reset',username:email});showTemporary(loginName(email),result.password)}
        catch(error){status(error.message)}finally{reset.disabled=false}
      };
      const revoke=document.createElement('button');revoke.textContent='Thu hồi';
      revoke.onclick=async()=>{
        if(!confirm('Thu hồi quyền xem của '+loginName(email)+'?'))return;
        const {error}=await api.rpc('so_san_approve',{address:email,allow_view:false});
        if(error)status('Chưa thu hồi được quyền.');else await listMembers();
      };
      row.append(reset,revoke);$('membersAllowed').append(row);
    }
  }
  $('accountToggle').onclick=()=>{
    $('accountBody').hidden=!$('accountBody').hidden;
    $('accountToggle').setAttribute('aria-expanded',String(!$('accountBody').hidden));
    if(role==='admin'&&!$('accountBody').hidden)listMembers();
  };
  async function authenticate(signup){
    if(!$('loginForm').reportValidity()||!canClose())return;
    const username=$('loginEmail').value.trim().toLowerCase(),password=$('loginPassword').value;
    const email=username.includes('@')?username:username+accountDomain;
    if(signup&&email!==adminEmail)return;
    if(signup&&password.length<8){status('Chọn mật khẩu có ít nhất 8 ký tự.');return}
    status('Đang kết nối…');
    const credentials={email,password};
    const {data,error}=signup?await api.auth.signUp({...credentials,options:{emailRedirectTo:location.origin+location.pathname}}):await api.auth.signInWithPassword(credentials);
    if(error){status(signup?'Chưa kích hoạt được. Kiểm tra thư xác nhận hoặc đăng nhập nếu đã kích hoạt.':'Tên đăng nhập hoặc mật khẩu chưa đúng. Kiểm tra lại và thử lại.');return}
    $('loginPassword').value='';
    if(signup&&!data.session)status('Kiểm tra email xác nhận. Nếu chưa nhận được thư, liên hệ quản trị viên để cấp tài khoản.');
  }
  $('loginForm').onsubmit=e=>{e.preventDefault();authenticate(false)};
  $('signup').onclick=()=>authenticate(true);
  $('loginEmail').oninput=()=>{$('signup').hidden=$('loginEmail').value.trim().toLowerCase()!==adminEmail};
  $('signout').onclick=async()=>{if(canClose()){const {error}=await api.auth.signOut({scope:'local'});if(error)status('Chưa đăng xuất được.')}};
  $('createAccount').onsubmit=async e=>{
    e.preventDefault();
    const username=$('newUsername').value.trim().toLowerCase();
    const button=e.submitter;button.disabled=true;
    try{
      const result=await accountAction({action:'create',username});
      $('newUsername').value='';showTemporary(username,result.password);await listMembers();
    }catch(error){status(error.message)}finally{button.disabled=false}
  };
  $('importLocal').onclick=async()=>{
    if(role!=='admin'||revision!==0||!confirm('Đưa các buổi và chi phí trên thiết bị này vào sổ chung để email đã duyệt được xem?'))return;
    const local=localBook();if(await window.sharedBook.save({people:local.people,sessions:local.sessions})){repaint();status('Đã nhập các buổi từ thiết bị.')}
  };
  api.auth.onAuthStateChange((event,session)=>{
    const id=session?.user.id||null;
    if(id===uid)return;
    uid=id;epoch++;role=id?'pending':'local';canEdit=false;revision=-1;draft=null;
    db=id?structuredClone(defaults):localBook();
    $('loginForm').hidden=!!id;$('signedIn').hidden=!id;$('identity').textContent=loginName(session?.user.email||'');$('setPassword').reset();$('setPassword').hidden=true;
    if($('temporaryDialog').open)$('temporaryDialog').close();
    $('membersAllowed').replaceChildren();
    status('');repaint();
    if(uid)setTimeout(()=>read(true),0);
  });
  document.getElementById('sessions').addEventListener('click',()=>{if(role==='viewer'&&!canEdit)document.querySelectorAll('#editor input,#editor select').forEach(el=>el.disabled=true)});
  $('changePassword').onclick=()=>{$('setPassword').hidden=!$('setPassword').hidden};
  $('setPassword').onsubmit=async e=>{
    e.preventDefault();
    const button=e.submitter;button.disabled=true;
    try{
      await accountAction({action:'change',current:$('currentPassword').value,password:$('newPassword').value});
      $('setPassword').reset();
      await api.auth.signOut({scope:'local'});
      status('Đã đổi mật khẩu. Đăng nhập lại bằng mật khẩu mới.');
    }catch(error){status(error.message)}finally{button.disabled=false}
  };
  setInterval(()=>{if(!document.hidden)read()},10000);
  window.addEventListener('focus',()=>read());
})();
