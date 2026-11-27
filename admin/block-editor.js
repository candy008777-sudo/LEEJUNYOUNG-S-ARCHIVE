// A portfolio-specific block editor, not a WordPress installation.
(()=>{
const sheet=document.createElement('link');sheet.rel='stylesheet';sheet.href='block-editor.css';document.head.append(sheet);
document.body.classList.add('block-studio');
const sidebar=document.querySelector('body > aside'),editor=$('.editor'),top=document.querySelector('main > header');
const toolbar=document.createElement('div');toolbar.className='editor-tools';
toolbar.innerHTML='<span class="studio-mark">LEEJUNYOUNG&#39;S ARCHIVE</span><span class="archive-editor-label">블록 에디터</span><button id="toggle-insert" class="blue" aria-expanded="false" title="블록 추가">＋</button><button id="undo-edit" title="실행 취소" aria-label="실행 취소">↶</button><button id="redo-edit" title="다시 실행" aria-label="다시 실행">↷</button><button id="toggle-list" aria-expanded="true">☰ 목록</button><span class="document-name">포트폴리오 / 블록 편집기</span>';
const listToggle=toolbar.querySelector('#toggle-list');listToggle.textContent='☰ 프로젝트';listToggle.setAttribute('aria-label','프로젝트 목록 열기 또는 닫기');listToggle.setAttribute('aria-controls','project-sidebar');toolbar.prepend(listToggle);sidebar.id='project-sidebar';
top.replaceChildren(toolbar,$('.actions'));
const previewToggle=document.createElement('button');previewToggle.textContent='미리보기';previewToggle.id='preview-toggle';previewToggle.setAttribute('aria-pressed','false');$('.actions').prepend(previewToggle);
const settingsToggle=document.createElement('button');settingsToggle.textContent='설정';settingsToggle.id='settings-toggle';settingsToggle.setAttribute('aria-expanded','true');$('.actions').append(settingsToggle);
const settings=document.createElement('section');settings.className='settings-panel';settings.innerHTML='<h2>프로젝트 설정</h2><p class="settings-summary">브라우저 초안 · 비공개</p>';document.body.append(settings);
const fields=$('.fields'),titleLabel=$('#title').closest('label'),introLabel=$('#intro').closest('label');
settings.append(fields);const heading=document.createElement('div');heading.className='canvas-heading';const metadata=document.createElement('div');metadata.className='project-metadata';metadata.append($('#category').closest('label'),$('#year').closest('label'));heading.append(titleLabel,metadata,introLabel);editor.prepend(heading);$('#title').placeholder='프로젝트 제목';
const blockCounter=$('#block-count');blockCounter.hidden=true;editor.append(blockCounter);document.querySelectorAll('.section-title').forEach(el=>el.remove());editor.querySelector('.hint').textContent='블록을 선택해 편집하세요. ⠿ 드래그 또는 ↑ ↓ 버튼으로 순서를 바꿀 수 있어요.';
sidebar.querySelector('.brand').textContent='ARCHIVE STUDIO';sidebar.querySelector('.side-label').textContent='내 사이트';
const outline=document.createElement('div');outline.className='block-outline';outline.innerHTML='<h3>문서 개요</h3><div id="outline-items"></div>';sidebar.insertBefore(outline,sidebar.querySelector('.side-bottom'));
const inserter=document.createElement('div');inserter.className='inserter';inserter.hidden=true;inserter.innerHTML='<h3>블록 추가</h3><p>선택한 블록 아래에 추가됩니다.</p><button data-insert="text">¶ <span>문단<small>프로젝트 설명과 이야기</small></span></button><button data-insert="image">▧ <span>이미지<small>사진 또는 디자인 작업</small></span></button><button data-insert="video">▷ <span>동영상<small>모션과 브랜드 영상</small></span></button>';document.body.append(inserter);
let selectedBlock=null,history=[],future=[],lastSnapshot='';
const snapshot=()=>JSON.stringify({projects,current});
function syncHistory(){const next=snapshot();if(lastSnapshot&&next!==lastSnapshot){history.push(lastSnapshot);if(history.length>40)history.shift();future=[]}lastSnapshot=next;$('#undo-edit').disabled=!history.length;$('#redo-edit').disabled=!future.length}
function selectBlock(id){selectedBlock=id;document.querySelectorAll('.block').forEach(n=>n.classList.toggle('selected',n.dataset.id===id));document.querySelectorAll('#outline-items button').forEach(n=>n.classList.toggle('selected',n.dataset.id===id))}
const originalBlocks=blocks;blocks=function(){originalBlocks();const root=$('#outline-items');root.replaceChildren();active().blocks.forEach((b,i)=>{const name={text:'문단',image:'이미지',video:'동영상',special:b.label||'전용 블록'}[b.type],btn=document.createElement('button');btn.textContent=String(i+1).padStart(2,'0')+'  '+name;btn.dataset.id=b.id;btn.onclick=()=>{selectBlock(b.id);document.querySelector(`.block[data-id="${b.id}"]`).scrollIntoView({behavior:'smooth',block:'center'})};root.append(btn)});document.querySelectorAll('.block').forEach(n=>{n.addEventListener('focusin',()=>selectBlock(n.dataset.id));n.addEventListener('click',()=>selectBlock(n.dataset.id))});selectBlock(selectedBlock)};
const originalChanged=changed;changed=function(){originalChanged();syncHistory()};
const originalRender=render;render=function(){originalRender();lastSnapshot=snapshot();$('#undo-edit').disabled=!history.length;$('#redo-edit').disabled=!future.length};
function restore(from,to){if(!from.length)return;to.push(snapshot());const state=JSON.parse(from.pop());projects=state.projects;current=state.current;render();dirty=true;$('#status').textContent='저장하지 않은 변경사항'}
$('#undo-edit').onclick=()=>restore(history,future);$('#redo-edit').onclick=()=>restore(future,history);
$('#toggle-insert').onclick=()=>{inserter.hidden=!inserter.hidden;$('#toggle-insert').setAttribute('aria-expanded',!inserter.hidden)};
inserter.querySelectorAll('[data-insert]').forEach(btn=>btn.onclick=()=>{const arr=active().blocks,index=arr.findIndex(b=>b.id===selectedBlock),b={id:uid(),type:btn.dataset.insert,text:'',src:''};arr.splice(index<0?arr.length:index+1,0,b);selectedBlock=b.id;blocks();changed();inserter.hidden=true;$('#toggle-insert').setAttribute('aria-expanded','false');document.querySelector(`.block[data-id="${b.id}"]`).scrollIntoView({behavior:'smooth',block:'center'})});
$('#toggle-list').onclick=()=>{const hidden=document.body.classList.toggle('list-hidden');$('#toggle-list').setAttribute('aria-expanded',!hidden)};
settingsToggle.onclick=()=>{const hidden=document.body.classList.toggle('settings-hidden');settingsToggle.setAttribute('aria-expanded',!hidden)};
previewToggle.onclick=()=>{const on=document.body.classList.toggle('show-preview');previewToggle.setAttribute('aria-pressed',on);previewToggle.textContent=on?'편집으로 돌아가기':'미리보기';window.scrollTo(0,0);fitOriginal()};
document.addEventListener('keydown',e=>{if(e.key==='Escape'){inserter.hidden=true;$('#toggle-insert').setAttribute('aria-expanded','false')}});
$('.notice').textContent='블록 에디터 체험판 · 초안은 이 브라우저에만 저장되며 실제 사이트에는 게시되지 않습니다.';
if(originalTemplates.size)render();
})();
