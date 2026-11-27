(async()=>{
  const root=document.documentElement,screen=document.getElementById('admin-boot'),message=document.getElementById('boot-message');
  let timer;
  const failed=error=>{clearTimeout(timer);message.textContent='편집기를 불러오지 못했습니다. 연결을 확인한 뒤 다시 시도해 주세요.';document.getElementById('boot-retry').hidden=false;console.error(error);};
  document.getElementById('boot-retry').onclick=()=>location.reload();
  const dataReady=new Promise((resolve,reject)=>{
    window.addEventListener('archive:loaded',resolve,{once:true});
    window.addEventListener('archive:load-error',()=>reject(Error('Project data unavailable')),{once:true});
  });
  // Register a rejection handler immediately while scripts are still loading.
  dataReady.catch(()=>{});
  const load=src=>new Promise((resolve,reject)=>{const script=document.createElement('script');script.src=src;script.onload=resolve;script.onerror=()=>reject(Error('Failed to load '+src));document.body.append(script);});
  const stylesheet=link=>new Promise((resolve,reject)=>{if(link.sheet)return resolve();link.addEventListener('load',resolve,{once:true});link.addEventListener('error',()=>reject(Error('Stylesheet unavailable')),{once:true});});
  try{
    await Promise.race([(async()=>{
      for(const src of ['legacy-demo.js','original-preview.js','block-editor.js','live-editor.js','publish.js'])await load(src+'?v=20261128-editor-polish');
      await dataReady;
      await Promise.all([...document.querySelectorAll('link[rel="stylesheet"]')].map(stylesheet));
    })(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Editor loading timed out')),30000);})]);
    clearTimeout(timer);root.classList.remove('admin-loading');screen.remove();
  }catch(error){failed(error);}
})();
