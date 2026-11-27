(()=>{
  let session=null,busy=false;
  const endpoint='/api/admin';
  const bar=document.createElement('div');bar.className='publish-bar';bar.innerHTML='<p id="publish-status" role="status">게시 연결 확인 중…</p><a id="admin-login" href="/api/admin?action=login" hidden>GitHub 로그인</a><button id="load-published" hidden>최신 게시본 불러오기</button><button id="publish-project" class="primary" disabled>THEIA 게시</button><button id="admin-logout" hidden>로그아웃</button>';
  $('.notice').after(bar);
  const status=$('#publish-status'),publishButton=$('#publish-project');
  async function api(action,body){const r=await fetch(`${endpoint}?${action}`,{method:body===undefined?'GET':'POST',credentials:'same-origin',headers:body===undefined?{}:{'Content-Type':'application/json','X-CSRF-Token':session?.csrf||''},body:body===undefined?undefined:JSON.stringify(body)});let data;try{data=await r.json()}catch{throw Error('게시 서버가 연결되지 않았습니다. 설정 안내를 확인해 주세요.')}if(!r.ok)throw Error(data.error||'요청을 완료하지 못했습니다.');return data;}
  const isTheia=()=>active()?.id==='theia';
  function buttons(){publishButton.disabled=busy||!session||!isTheia()||!active().baseVersion;publishButton.textContent=busy?'게시 중…':isTheia()?'THEIA 게시':'THEIA만 게시 가능';}
  function fromPublished(p,version){return {...p,id:'theia',file:'theia',baseVersion:version,blocks:p.blocks.map(b=>({...b,id:uid(),src:b.src?new URL(b.src,sourceBase).href:''}))};}
  function replaceTheia(p,version){const index=projects.findIndex(x=>x.id==='theia');projects[index]=fromPublished(p,version);render();buttons();}
  const oldPreview=preview;
  preview=function(){const p=active();if(p?.id!=='theia')return oldPreview();const data={...p,introMobile:p.introMobile??p.intro,blocks:p.blocks.map(b=>({...b,textMobile:b.textMobile??b.text}))};const d=htmlDoc(ArchiveProject.render(data));const base=d.createElement('base');base.href=sourceBase;d.head.prepend(base);const guard=d.createElement('script');guard.textContent="document.addEventListener('click',e=>{if(e.target.closest('a'))e.preventDefault()})";d.body.append(guard);liveFrame.srcdoc='<!doctype html>'+d.documentElement.outerHTML;fitOriginal();};
  const priorRender=render;render=function(){priorRender();buttons();};
  $('.notice').textContent='초안 저장은 이 브라우저에만 저장됩니다. THEIA 게시를 누르면 GitHub에 저장하고 실제 사이트 배포를 확인합니다.';
  const localNote=$('.side-bottom');if(localNote)localNote.textContent='GitHub 연결 편집기 · 현재 THEIA만 게시 지원';
  $('#admin-logout').onclick=async()=>{try{await api('action=logout',{});location.reload()}catch(e){status.textContent=e.message}};
  $('#load-published').onclick=async()=>{if(!confirm('이 브라우저의 THEIA 초안을 최신 게시본으로 교체할까요? 다른 프로젝트의 초안은 유지됩니다.'))return;try{const data=await api('action=project');replaceTheia(data.project,data.version);$('#save').click();status.textContent='최신 게시본을 불러왔습니다.';}catch(e){status.textContent=e.message}};
  function sitePath(src){const url=new URL(src,sourceBase),base=new URL(sourceBase);if(url.origin!==base.origin||!url.pathname.startsWith(base.pathname))throw Error('사이트 밖 이미지 주소는 지원하지 않습니다. 파일을 업로드해 주세요.');const path=decodeURIComponent(url.pathname.slice(base.pathname.length));if(!path.startsWith('images/'))throw Error('이미지 경로를 확인해 주세요.');return path;}
  async function prepare(source){const p=JSON.parse(JSON.stringify(source)),uploads=[];for(const b of p.blocks){if(b.type==='text')continue;if(b.src?.startsWith('data:image/')){status.textContent='이미지를 업로드하고 있습니다…';const result=await api('action=upload',{data:b.src});uploads.push(result.ticket);b.src=result.path;}else if(!b.src||b.src.startsWith('blob:'))throw Error('새 영상 업로드는 아직 지원하지 않습니다. 기존 영상을 유지하거나 해당 블록을 제거해 주세요.');else b.src=sitePath(b.src);}return {project:p,uploads,version:source.baseVersion};}
  publishButton.onclick=async()=>{
    if(publishButton.disabled)return;
    if(!confirm('현재 THEIA 내용을 공개 웹사이트에 게시할까요?'))return;
    busy=true;buttons();const source=JSON.parse(JSON.stringify(active()));
    try{
      status.textContent='게시할 내용을 확인하고 있습니다…';
      const payload=await prepare(source),result=await api('action=publish',payload);
      status.textContent='GitHub 저장 완료 · Vercel 배포 확인 중…';
      const target=projects.find(p=>p.id==='theia');
      // Preserve typing performed during the request; only advance its saved baseline.
      target.baseVersion=result.version;
      if(JSON.stringify({...target,baseVersion:source.baseVersion})===JSON.stringify(source)){replaceTheia(result.project,result.version);$('#save').click();}
      const until=Date.now()+120000;let deployed=false;
      while(Date.now()<until){const state=await api(`action=status&revision=${encodeURIComponent(result.revision)}`);if(state.deployed){deployed=true;break;}await new Promise(resolve=>setTimeout(resolve,4000));}
      status.replaceChildren(document.createTextNode(deployed?'게시 완료 · ':'GitHub 저장 완료 · 배포 확인이 지연되고 있습니다. Vercel에서 배포 상태를 확인해 주세요. '));
      const link=document.createElement('a');link.href=result.url;link.target='_blank';link.rel='noopener';link.textContent='THEIA 열기';status.append(link);
    }catch(e){status.textContent=e.message;}finally{busy=false;buttons();}
  };
  async function init(){
    // Read the deployed data for preview, without overwriting an existing local draft.
    const hasDraft=!!localStorage.getItem(originalKey);
    try{if(!hasDraft){const r=await fetch(new URL('content/projects/theia.json',sourceBase),{cache:'no-store'});if(r.ok)replaceTheia(await r.json(),null);}
      const auth=await api('action=session');
      if(!auth.authenticated){$('#admin-login').hidden=false;status.textContent='초안 편집 가능 · 실제 게시하려면 GitHub에 로그인해 주세요.';return;}
      session=auth;$('#load-published').hidden=false;$('#admin-logout').hidden=false;
      const data=await api('action=project');if(!hasDraft)replaceTheia(data.project,data.version);
      status.textContent=`${auth.login} 로그인됨 · THEIA만 게시할 수 있습니다.`;
      if(!projects.find(p=>p.id==='theia').baseVersion)status.textContent+=' 최신 게시본을 먼저 불러와 주세요.';
    }catch(e){status.replaceChildren(document.createTextNode(e.message+' '));const a=document.createElement('a');a.href='setup.html';a.textContent='연결 설정 안내';status.append(a);}finally{buttons();}
  }
  if(window.archiveOriginalsLoaded)init();else window.addEventListener('archive:loaded',init,{once:true});
})();
