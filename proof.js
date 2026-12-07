'use strict';
(() => {
  const dialog = document.getElementById('proofDialog');
  const groups = document.getElementById('proofGroups');
  const status = document.getElementById('proofStatus');
  const types = { booking: 'Đặt sân', payment: 'Chuyển tiền thanh toán' };
  const images = ['image/png','image/jpeg','image/webp'];
  let database, sessionId, revision = 0;
  const urls = new Set();
  function clearUrls() {
    for (const url of urls) URL.revokeObjectURL(url);
    urls.clear();
  }
  function connect() {
    if (!database) database = new Promise((resolve,reject) => {
      const req = indexedDB.open('so-san-proofs',1);
      req.onupgradeneeded = () => req.result.createObjectStore('files',{keyPath:'id'}).createIndex('session','session');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => {database = null; reject(req.error)};
    });
    return database;
  }
  async function run(mode, action) {
    const db = await connect();
    return new Promise((resolve,reject) => {
      const tx = db.transaction('files',mode);
      const request = action(tx.objectStore('files'));
      tx.oncomplete = () => resolve(request?.result);
      tx.onabort = () => reject(tx.error);
    });
  }
  function element(tag,text) {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  }
  function row(record) {
    const div = element('div','');
    div.className = 'proof-row';
    const url = URL.createObjectURL(record.file);
    urls.add(url);
    div.append(element('strong',record.file.name),element('br',''));
    if (images.includes(record.file.type)) {
      const preview = element('details','');
      const image = document.createElement('img');
      image.src = url;
      image.alt = record.file.name;
      preview.append(element('summary','Xem ảnh'),image);
      div.append(preview);
    }
    const download = element('a','Tải bản gốc');
    download.href = url;
    download.download = record.file.name;
    const remove = element('button','Xóa');
    remove.dataset.remove = record.id;
    div.append(download,remove);
    return div;
  }
  async function refresh() {
    const version = ++revision;
    const records = await run('readonly',store => store.index('session').getAll(sessionId));
    if (version !== revision || !dialog.open) return;
    clearUrls();
    groups.replaceChildren();
    for (const [key,title] of Object.entries(types)) {
      const section = element('fieldset','');
      const input = document.createElement('input');
      input.type = 'file';
      input.multiple = true;
      input.accept = [...images,'application/pdf'].join(',');
      input.dataset.category = key;
      input.setAttribute('aria-label','Thêm minh chứng '+title);
      section.append(element('legend',title),input);
      for (const r of records.filter(r => r.category === key).sort((a,b)=>a.time-b.time)) section.append(row(r));
      groups.append(section);
    }
  }
  function error() {status.textContent = 'Không thể đọc hoặc lưu tệp. Kiểm tra quyền lưu và dung lượng của trình duyệt.'}
  document.getElementById('sessions').addEventListener('click',async event => {
    const button = event.target.closest('[data-proof]');
    if (!button) return;
    sessionId = button.dataset.proof;
    document.getElementById('proofSession').textContent = short(document.getElementById('day').value)+' · '+button.closest('article').querySelector('h3').textContent;
    groups.replaceChildren();
    status.textContent = '';
    dialog.showModal();
    try {await refresh()} catch {error()}
  });
  groups.addEventListener('change',async event => {
    const input = event.target;
    if (!input.dataset.category || !input.files.length) return;
    const files = Array.from(input.files);
    if (files.some(f => ![...images,'application/pdf'].includes(f.type) || !f.size)) {
      status.textContent='Chọn tệp JPG, PNG, WebP hoặc PDF có nội dung.';
      input.value='';
      return;
    }
    const session=sessionId;
    input.disabled=true;
    try {
      await run('readwrite',store => {
        for (const file of files) store.add({id:crypto.randomUUID(),session,category:input.dataset.category,time:Date.now(),file});
      });
      if (dialog.open && session === sessionId) {await refresh();status.textContent='Đã lưu '+files.length+' tệp.'}
    } catch {if (session===sessionId) error()} finally {input.disabled=false;input.value=''}
  });
  groups.addEventListener('click',async event => {
    const id = event.target.dataset.remove;
    if (!id || !confirm('Xóa minh chứng này khỏi thiết bị?')) return;
    try {await run('readwrite',store=>store.delete(id));await refresh();status.textContent='Đã xóa minh chứng.'} catch {error()}
  });
  document.getElementById('closeProof').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{revision++;clearUrls();groups.replaceChildren()});
})();
