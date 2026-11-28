(()=>{
  let session=null,busy=false;
  const endpoint='/api/admin';
  const bar=document.createElement('div');bar.className='publish-bar';bar.innerHTML='<p id="publish-status" role="status">게시 연결 확인 중…</p><a id="admin-login" href="/api/admin?action=login" hidden>GitHub 로그인</a><button id="load-published" hidden>최신 게시본 불러오기</button><button id="publish-project" class="primary" disabled>프로젝트 게시</button><button id="admin-logout" hidden>로그아웃</button>';
  $('.notice').after(bar);
  const status=$('#publish-status'),publishButton=$('#publish-project');
  async function api(action,body){const r=await fetch(`${endpoint}?${action}`,{method:body===undefined?'GET':'POST',credentials:'same-origin',headers:body===undefined?{}:{'Content-Type':'application/json','X-CSRF-Token':session?.csrf||''},body:body===undefined?undefined:JSON.stringify(body)});let data;try{data=await r.json()}catch{throw Error('게시 서버가 연결되지 않았습니다. 설정 안내를 확인해 주세요.')}if(!r.ok)throw Error(data.error||'요청을 완료하지 못했습니다.');return data;}
  const ready=()=>active()?.baseVersion!==undefined;
  function buttons(){publishButton.disabled=busy||!session||!ready();publishButton.textContent=busy?'게시 중…':ready()?'프로젝트 게시':'최신 게시본 불러오기 필요';}
  function fromPublished(p,version){return {...p,id:p.id,file:p.id,baseVersion:version,blocks:p.blocks.map(b=>({...b,id:uid(),src:b.src?new URL(b.src,sourceBase).href:''}))};}
  function replaceProject(p,version){const index=projects.findIndex(x=>x.id===p.id);if(index<0)projects.push(fromPublished(p,version));else projects[index]=fromPublished(p,version);render();buttons();}
  const oldPreview=preview;
  preview=function(){const p=active();if(!p)return;const data={...p,introMobile:p.introMobile??p.intro,blocks:p.blocks.map(b=>({...b,src:b.src&&!b.src.startsWith('data:')&&!b.src.startsWith('blob:')?sitePath(b.src):b.src,textMobile:b.textMobile??b.text}))};const d=htmlDoc(ArchiveProject.render(data));const base=d.createElement('base');base.href=sourceBase;d.head.prepend(base);const guard=d.createElement('script');guard.textContent="document.addEventListener('click',e=>{if(e.target.closest('a'))e.preventDefault()})";d.body.append(guard);liveFrame.srcdoc='<!doctype html>'+d.documentElement.outerHTML;fitOriginal();};
  const priorRender=render;render=function(){priorRender();buttons();};
  $('.notice').textContent='초안 저장은 이 브라우저에만 저장됩니다. 프로젝트 게시는 상세페이지와 WORKS에 반영됩니다. 새 프로젝트도 같은 방식으로 게시할 수 있습니다.';
  const localNote=$('.side-bottom');if(localNote)localNote.textContent='GitHub 연결 편집기 · 기존 / 새 프로젝트 게시';
  $('#admin-logout').onclick=async()=>{try{await api('action=logout',{});location.reload()}catch(e){status.textContent=e.message}};
  $('#load-published').onclick=async()=>{if(!confirm('선택한 프로젝트의 초안을 최신 게시본으로 교체할까요?'))return;try{const id=active().id;const data=await api('action=project&id='+encodeURIComponent(id));if(!data.project)throw Error('아직 게시되지 않은 새 프로젝트입니다.');replaceProject(data.project,data.version);$('#save').click();status.textContent='최신 게시본을 불러왔습니다.';}catch(e){status.textContent=e.message}};
  function sitePath(src){const url=new URL(src,sourceBase),base=new URL(sourceBase);if(url.origin!==base.origin||!url.pathname.startsWith(base.pathname))throw Error('사이트 밖 이미지 주소는 지원하지 않습니다. 파일을 업로드해 주세요.');const path=decodeURIComponent(url.pathname.slice(base.pathname.length));if(!path.startsWith('images/'))throw Error('이미지 경로를 확인해 주세요.');return path;}
  async function prepare(source){const p=JSON.parse(JSON.stringify(source)),uploads=[];for(const b of p.blocks){if(b.type==='text'||b.type==='special')continue;if(b.src?.startsWith('data:image/')){status.textContent='이미지를 업로드하고 있습니다…';const result=await api('action=upload',{data:b.src});uploads.push(result.ticket);b.src=result.path;}else if(!b.src||b.src.startsWith('blob:'))throw Error('새 영상 업로드는 아직 지원하지 않습니다. 기존 영상을 유지하거나 해당 블록을 제거해 주세요.');else b.src=sitePath(b.src);}if(p.cover?.startsWith('data:image/')){const result=await api('action=upload',{data:p.cover});uploads.push(result.ticket);p.cover=result.path;}else if(p.cover)p.cover=sitePath(p.cover);return {project:p,uploads,version:source.baseVersion};}
  publishButton.onclick=async()=>{
    if(publishButton.disabled)return;
    if(!confirm('선택한 프로젝트를 공개 웹사이트와 WORKS에 게시할까요?'))return;
    busy=true;buttons();const source=JSON.parse(JSON.stringify(active()));
    try{
      status.textContent='게시할 내용을 확인하고 있습니다…';
      const payload=await prepare(source),result=await api('action=publish',payload);
      status.textContent='GitHub 저장 완료 · Vercel 배포 확인 중…';
      const target=projects.find(p=>p.id===source.id);
      // Preserve typing performed during the request; only advance its saved baseline.
      target.baseVersion=result.version;
      if(JSON.stringify({...target,baseVersion:source.baseVersion})===JSON.stringify(source)){replaceProject(result.project,result.version);$('#save').click();}
      const until=Date.now()+120000;let deployed=false;
      while(Date.now()<until){const state=await api(`action=status&id=${encodeURIComponent(source.id)}&revision=${encodeURIComponent(result.revision)}`);if(state.deployed){deployed=true;break;}await new Promise(resolve=>setTimeout(resolve,4000));}
      status.replaceChildren(document.createTextNode(deployed?'게시 완료 · ':'GitHub 저장 완료 · 배포 확인이 지연되고 있습니다. Vercel에서 배포 상태를 확인해 주세요. '));
      const link=document.createElement('a');link.href=result.url;link.target='_blank';link.rel='noopener';link.textContent=source.title+' 열기';status.append(link);
    }catch(e){status.textContent=e.message;}finally{busy=false;buttons();}
  };
  $('#new').onclick=()=>{const p={id:'project-'+crypto.randomUUID(),file:'new',title:'새 프로젝트',category:'BRAND EXPERIENCE',year:String(new Date().getFullYear()),intro:'',introMobile:'',bg:'#f9f9f9',fg:'#241e1e',cover:'',baseVersion:null,blocks:[]};projects.push(p);current=p.id;render();changed();$('#title').focus();};
  const coverLabel=document.createElement('label');coverLabel.className='publish-cover';coverLabel.textContent='WORKS 썸네일 ';const coverInput=document.createElement('input');coverInput.type='file';coverInput.accept='image/webp,image/png,image/jpeg,image/gif';coverLabel.append(coverInput);bar.after(coverLabel);
  const coverHint=document.createElement('small');coverHint.textContent='선택하지 않으면 첫 번째 이미지를 사용합니다. 이미지 파일당 3MB 이하.';coverLabel.append(coverHint);
  coverInput.onchange=async()=>{const p=active();const src=await upload(coverInput.files[0],'image');if(src){p.cover=src;changed();toast('WORKS 썸네일을 선택했습니다. 게시하면 반영됩니다.')}coverInput.value='';};
  const historyButton=document.createElement('button');historyButton.textContent='버전 기록';historyButton.id='project-history';historyButton.hidden=true;publishButton.before(historyButton);
  const historyDialog=document.createElement('dialog');historyDialog.className='history-dialog';historyDialog.setAttribute('aria-labelledby','history-title');historyDialog.innerHTML='<header><h2 id="history-title">게시 버전 기록</h2><button type="button" class="history-close" aria-label="버전 기록 닫기">×</button></header><p>과거 버전을 초안으로 불러온 뒤 미리보기를 확인하세요. 다시 게시하기 전까지 실제 사이트는 바뀌지 않습니다.</p><div class="history-list" role="status"></div><button class="history-more" hidden>이전 기록 더 보기</button>';
  document.body.append(historyDialog);historyDialog.querySelector('.history-close').onclick=()=>historyDialog.close();
  let historyProject=null,historyPage=1;
  const historyList=historyDialog.querySelector('.history-list'),more=historyDialog.querySelector('.history-more');
  async function loadHistory(){
    more.disabled=true;
    try{const result=await api(`action=history&id=${encodeURIComponent(historyProject.id)}&page=${historyPage}`);
      if(historyPage===1)historyList.replaceChildren();
      if(!result.items.length&&historyPage===1)historyList.textContent='아직 게시 기록이 없습니다. 처음 게시하면 버전이 기록됩니다.';
      for(const item of result.items){const row=document.createElement('article'),label=document.createElement('div'),date=document.createElement('strong'),detail=document.createElement('small'),restore=document.createElement('button');
        date.textContent=new Date(item.date).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'});detail.textContent=item.sha.slice(0,7)+' · '+item.message;label.append(date,detail);restore.textContent='이 버전 불러오기';row.append(label,restore);historyList.append(row);
        restore.onclick=async()=>{if(!confirm('선택한 프로젝트의 현재 초안을 이 버전으로 바꿀까요? 저장하지 않은 수정 내용은 사라집니다. 실제 사이트는 다시 게시해야 변경됩니다.'))return;
          restore.disabled=true;try{const result=await api(`action=revision&id=${encodeURIComponent(historyProject.id)}&commit=${item.sha}`);current=historyProject.id;replaceProject(result.project,result.version);changed();historyDialog.close();status.textContent='과거 버전을 초안으로 불러왔습니다. 확인 후 프로젝트 게시를 누르면 새 버전으로 복원됩니다.';}catch(e){status.textContent=e.message;detail.textContent=e.message;}finally{restore.disabled=false;}};
      }more.hidden=!result.hasMore;historyPage++;
    }catch(e){historyList.textContent=e.message;}finally{more.disabled=false;}
  }
  historyButton.onclick=()=>{if(busy)return;historyProject={id:active().id,title:active().title};historyPage=1;historyDialog.querySelector('h2').textContent=historyProject.title+' · 버전 기록';historyList.textContent='기록을 불러오는 중…';more.hidden=true;historyDialog.showModal();loadHistory();};more.onclick=loadHistory;
  async function init(){
    try{
      const auth=await api('action=session');
      if(!auth.authenticated){$('#admin-login').hidden=false;status.textContent='초안 편집 가능 · 실제 게시하려면 GitHub에 로그인해 주세요.';return;}
      session=auth;historyButton.hidden=false;$('#load-published').hidden=false;$('#admin-logout').hidden=false;
      // Existing draft versions stay intact so stale edits cannot overwrite newer commits.
      for(const p of projects){if(p.baseVersion!==undefined)continue;if(localStorage.getItem(originalKey))continue;const data=await api('action=project&id='+encodeURIComponent(p.id));if(data.project){p.baseVersion=data.version;}else p.baseVersion=null;}
      status.textContent=`${auth.login} 로그인됨 · 프로젝트를 선택하거나 새 프로젝트를 추가해 주세요.`;
    }catch(e){status.replaceChildren(document.createTextNode(e.message+' '));const a=document.createElement('a');a.href='setup.html';a.textContent='연결 설정 안내';status.append(a);}finally{buttons();preview();}
  }
  if(window.archiveOriginalsLoaded)init();else window.addEventListener('archive:loaded',init,{once:true});
})();
