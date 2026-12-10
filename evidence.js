'use strict';
function initEvidenceFeed(api) {
  const section = $('evidence'), form = $('evidenceForm'), posts = $('evidencePosts');
  const table = 'so_san_evidence', pageSize = 15;
  const labels = {booking:'Đặt sân', payment:'Chuyển tiền thanh toán'};
  const mimeTypes = ['image/jpeg','image/png','image/webp','application/pdf'];
  const columns = 'id,created_at,author,category,title,note,filename,mime';
  const urls = new Set();
  let member = null, generation = 0, offset = 0, request = 0, pendingPost;
  const status = message => {$('evidenceStatus').textContent = message};
  function clearPosts() {
    for (const url of urls) URL.revokeObjectURL(url);
    urls.clear();
    posts.replaceChildren();
  }
  function element(tag,text,className) {
    const node = document.createElement(tag);
    node.textContent = text;
    if(className) node.className = className;
    return node;
  }
  function card(post) {
    const article = element('article','','panel evidence-post');
    const date = new Date(post.created_at).toLocaleString('vi-VN',{dateStyle:'short',timeStyle:'short'});
    article.append(element('small',labels[post.category]+' · '+post.author+' · '+date),element('h3',post.title));
    if(post.note) article.append(element('p',post.note,'evidence-note'));
    const open = element('button',post.mime.startsWith('image/')?'Xem ảnh':'Tải PDF');
    const preview = element('div','','evidence-preview');
    open.onclick = async () => {
      open.disabled = true;
      const current = generation;
      try {
        const {data,error} = await api.from(table).select('content').eq('id',post.id).single();
        if(current!==generation || !article.isConnected)return;
        if(error)throw error;
        const bytes = Uint8Array.from(atob(data.content),character=>character.charCodeAt(0));
        const url = URL.createObjectURL(new Blob([bytes],{type:post.mime}));
        urls.add(url);
        const link = element('a','Tải '+post.filename);
        link.href = url;link.download = post.filename;
        if(post.mime.startsWith('image/')){
          const image = document.createElement('img');
          image.src = url;image.alt = post.title;
          preview.append(image);
        }
        preview.append(link);
        if(post.mime==='application/pdf')link.click();
        open.remove();
      } catch {if(current===generation)status('Chưa mở được tệp. Hãy thử lại.')}
      finally {open.disabled = false}
    };
    article.append(open,preview);
    return article;
  }
  async function load(append = false) {
    if(!member||section.hidden)return;
    const current = generation, ticket = ++request, start = append?offset:0;
    $('olderEvidence').disabled = true;
    try {
      const {data,error} = await api.from(table).select(columns)
        .order('created_at',{ascending:false}).order('id',{ascending:false}).range(start,start+pageSize-1);
      if(ticket!==request||current!==generation)return;
      if(error)throw error;
      if(!append)clearPosts();
      posts.append(...data.map(card));
      if(!start&&!data.length) posts.append(element('p','Chưa có minh chứng nào.','muted'));
      offset = start+data.length;
      $('olderEvidence').hidden = data.length<pageSize;
    } catch {if(ticket===request&&current===generation)status('Chưa tải được bảng tin. Hãy bấm Cập nhật để thử lại.')}
    finally {if(ticket===request)$('olderEvidence').disabled = false}
  }
  function base64(file) {
    return new Promise((resolve,reject)=>{
      const reader = new FileReader();
      reader.onerror = ()=>reject(reader.error);
      reader.onload = ()=>resolve(reader.result.split(',')[1]);
      reader.readAsDataURL(file);
    });
  }
  form.onsubmit = async event => {
    event.preventDefault();
    if(!member)return;
    const values=new FormData(form), file=values.get('attachment'), current=generation;
    const title=values.get('title').trim(), note=values.get('note').trim(), category=values.get('category');
    if(!title||!file.size||file.size>5*1024*1024||!mimeTypes.includes(file.type)){
      status('Nhập tiêu đề và chọn ảnh JPG, PNG, WebP hoặc PDF tối đa 5 MB.');return;
    }
    const button=event.submitter;
    button.disabled=true;
    status('Đang đăng minh chứng…');
    try {
      const fields=JSON.stringify([title,note,category,file.name,file.size,file.lastModified]);
      if(pendingPost?.fields!==fields)pendingPost={fields,id:crypto.randomUUID()};
      const id=pendingPost.id, content=await base64(file);
      if(current!==generation)return;
      const {error}=await api.from(table).insert({id,title,note,category,filename:file.name.slice(0,255),mime:file.type,content});
      if(current!==generation)return;
      if(error&&error.code!=='23505')throw error;
      pendingPost=undefined;
      form.reset();status('Đã đăng minh chứng cho nhóm.');await load();
    } catch {if(current===generation)status('Chưa đăng được. Hãy thử lại.')}
    finally {button.disabled=false}
  };
  $('refreshEvidence').onclick=()=>load();
  $('olderEvidence').onclick=()=>load(true);
  document.querySelector('nav').addEventListener('click',event=>{if(event.target.dataset.tab==='evidence')load()});
  window.addEventListener('focus',()=>{if(offset<=pageSize)load()});
  return {
    setAccess(userId) {
      if(userId===member)return;
      member=userId;generation++;offset=0;pendingPost=undefined;
      clearPosts();form.reset();status('');$('olderEvidence').hidden=true;
      if(member)load();
    }
  };
}
