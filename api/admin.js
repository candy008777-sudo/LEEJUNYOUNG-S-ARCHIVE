const crypto = require('node:crypto');
const {validate,render,imageFile,validId} = require('../lib/project.cjs');
const dataPath=id=>`content/projects/${id}.json`;
const INDEX='content/projects/index.json';
const required=['SITE_URL','GITHUB_CLIENT_ID','GITHUB_CLIENT_SECRET','ADMIN_GITHUB_LOGIN','GITHUB_REPOSITORY','GITHUB_BRANCH','SESSION_SECRET'];
function config() {
  if (required.some(k=>!process.env[k]) || process.env.SESSION_SECRET.length<32) throw Object.assign(new Error('관리자 연결 설정이 필요합니다.'),{status:503});
  const c=Object.fromEntries(required.map(k=>[k,process.env[k]]));
  // Copy/pasted configuration may contain trailing spaces or a newline.
  for(const k of ['SITE_URL','GITHUB_CLIENT_ID','ADMIN_GITHUB_LOGIN','GITHUB_REPOSITORY','GITHUB_BRANCH'])c[k]=c[k].trim();
  c.SITE_URL=new URL(c.SITE_URL).origin;
  if(!/^https:\/\//.test(c.SITE_URL) || !/^[\w.-]+\/[\w.-]+$/.test(c.GITHUB_REPOSITORY)) throw Object.assign(new Error('사이트 주소 또는 저장소 설정을 확인해 주세요.'),{status:503});
  return c;
}
function seal(value,secret) {
  const iv=crypto.randomBytes(12),key=crypto.createHash('sha256').update(secret).digest(),cipher=crypto.createCipheriv('aes-256-gcm',key,iv);
  const data=Buffer.concat([cipher.update(JSON.stringify(value)),cipher.final()]);
  return Buffer.concat([iv,cipher.getAuthTag(),data]).toString('base64url');
}
function unseal(token,secret) {
  try {const b=Buffer.from(token,'base64url'),d=crypto.createDecipheriv('aes-256-gcm',crypto.createHash('sha256').update(secret).digest(),b.subarray(0,12));d.setAuthTag(b.subarray(12,28));const v=JSON.parse(Buffer.concat([d.update(b.subarray(28)),d.final()]));if(v.exp<Date.now())return null;return v;}catch{return null;}
}
function cookies(req){return Object.fromEntries((req.headers.cookie||'').split(';').map(s=>s.trim().split('=')));}
function cookie(name,value,age){return `${name}=${value}; Path=/api; HttpOnly; Secure; SameSite=Lax; Max-Age=${age}`;}
function error(status,message){throw Object.assign(new Error(message),{status});}
async function github(token,path,method='GET',body) {
  const r=await fetch(`https://api.github.com${path}`,{method,headers:{Authorization:`Bearer ${token}`,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(20000)});
  if(!r.ok){if(r.status===401)error(401,'로그인이 만료되었습니다. 다시 로그인해 주세요.');if(r.status===409||r.status===422)error(409,'저장소가 변경되었습니다. 최신 게시본을 불러온 뒤 다시 시도해 주세요.');throw Object.assign(new Error(`GitHub 요청을 완료하지 못했습니다 (${r.status}). 앱 권한과 저장소 설정을 확인해 주세요.`),{status:502,githubStatus:r.status});}
  return r.status===204?null:r.json();
}
async function readBody(req) {
  if(req.body!==undefined) {const raw=typeof req.body==='string'?req.body:JSON.stringify(req.body);if(Buffer.byteLength(raw)>4300000)error(413,'요청이 너무 큽니다.');try{return JSON.parse(raw)}catch{error(400,'잘못된 요청입니다.')}}
  let raw='',size=0;for await(const b of req){size+=b.length;if(size>4300000)error(413,'요청이 너무 큽니다.');raw+=b;}try{return JSON.parse(raw)}catch{error(400,'잘못된 요청입니다.');}
}
async function snapshot(c,s,id='theia',revision=null) {
  const root=`/repos/${c.GITHUB_REPOSITORY}`;
  const read=async(path,label)=>{try{return await github(s.token,path)}catch(e){if(e.githubStatus===404)error(502,`${label} 읽기 실패 (404) · 저장소: ${c.GITHUB_REPOSITORY} · 브랜치: ${JSON.stringify(c.GITHUB_BRANCH)}. Vercel의 GITHUB_BRANCH가 main인지, GitHub App에 이 저장소의 Contents 읽기/쓰기 권한이 있는지 확인해 주세요.`);throw e;}};
  const ref=revision?{object:{sha:revision}}:await read(`${root}/git/ref/heads/${encodeURIComponent(c.GITHUB_BRANCH)}`,'브랜치'),commit=await read(`${root}/git/commits/${ref.object.sha}`,'커밋'),tree=await read(`${root}/git/trees/${commit.tree.sha}?recursive=1`,'파일 목록');
  if(tree.truncated)error(503,'저장소 파일 목록이 너무 큽니다.');
  const entry=tree.tree.find(x=>x.path===dataPath(id));
  const blob=entry?await read(`${root}/git/blobs/${entry.sha}`,'프로젝트 게시 데이터'):null;
  return {root,head:ref.object.sha,tree:commit.tree.sha,files:tree.tree,blob:entry?.sha||null,project:blob?JSON.parse(Buffer.from(blob.content,'base64').toString()):null};
}
async function handler(req,res) {
  res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
  const json=(status,obj)=>{res.statusCode=status;res.setHeader('Content-Type','application/json');res.end(JSON.stringify(obj));};
  const redirect=url=>{res.statusCode=302;res.setHeader('Location',url);res.end();};
  try {
    const c=config(),url=new URL(req.url,c.SITE_URL),action=url.searchParams.get('action')||'session',jar=cookies(req);
    if(action==='login'&&req.method==='GET') {
      const state=crypto.randomBytes(32).toString('hex');res.setHeader('Set-Cookie',cookie('archive_oauth',seal({state,exp:Date.now()+600000},c.SESSION_SECRET),600));
      const target=new URL('https://github.com/login/oauth/authorize');target.searchParams.set('client_id',c.GITHUB_CLIENT_ID);target.searchParams.set('redirect_uri',`${c.SITE_URL}/api/admin?action=callback`);target.searchParams.set('state',state);return redirect(target.href);
    }
    if(action==='callback'&&req.method==='GET') {
      const stored=unseal(jar.archive_oauth||'',c.SESSION_SECRET);
      res.setHeader('Set-Cookie',cookie('archive_oauth','',0));
      if(!stored||!stored.state||url.searchParams.get('state')!==stored.state||!url.searchParams.get('code'))error(403,'로그인 요청이 만료되었거나 일치하지 않습니다. 관리자에서 다시 로그인해 주세요.');
      const r=await fetch('https://github.com/login/oauth/access_token',{method:'POST',headers:{Accept:'application/json','Content-Type':'application/json'},body:JSON.stringify({client_id:c.GITHUB_CLIENT_ID,client_secret:c.GITHUB_CLIENT_SECRET,code:url.searchParams.get('code'),redirect_uri:`${c.SITE_URL}/api/admin?action=callback`}),signal:AbortSignal.timeout(20000)});
      const token=await r.json();if(!r.ok||!token.access_token)error(401,'GitHub 로그인을 완료하지 못했습니다.');
      const user=await github(token.access_token,'/user');
      if(user.login.toLowerCase()!==c.ADMIN_GITHUB_LOGIN.toLowerCase())error(403,'이 계정은 관리자 권한이 없습니다.');
      const repo=await github(token.access_token,`/repos/${c.GITHUB_REPOSITORY}`);if(!repo.permissions?.push)error(403,'저장소 쓰기 권한이 필요합니다.');
      const age=Math.min(28800,Number(token.expires_in)||28800),session={token:token.access_token,login:user.login,id:user.id,csrf:crypto.randomBytes(32).toString('hex'),exp:Date.now()+age*1000};
      res.setHeader('Set-Cookie',[cookie('archive_oauth','',0),cookie('archive_session',seal(session,c.SESSION_SECRET),age)]);return redirect(`${c.SITE_URL}/admin/`);
    }
    const s=unseal(jar.archive_session||'',c.SESSION_SECRET);
    if(!s||!s.token||!s.csrf||s.login?.toLowerCase()!==c.ADMIN_GITHUB_LOGIN.toLowerCase()) {if(action==='session')return json(200,{authenticated:false});error(401,'GitHub 로그인이 필요합니다.');}
    if(action==='session'&&req.method==='GET')return json(200,{authenticated:true,login:s.login,csrf:s.csrf,site:c.SITE_URL});
    if(req.method==='POST'&&(req.headers.origin!==c.SITE_URL||req.headers['x-csrf-token']!==s.csrf))error(403,'올바른 관리자 화면에서 다시 시도해 주세요.');
    if(action==='logout'&&req.method==='POST'){res.setHeader('Set-Cookie',cookie('archive_session','',0));return json(200,{ok:true});}
    if(action==='project'&&req.method==='GET'){const id=url.searchParams.get('id')||'theia';if(!validId(id))error(400,'프로젝트 주소가 올바르지 않습니다.');const snap=await snapshot(c,s,id);return json(200,{project:snap.project,version:snap.blob});}
    if((action==='history'||action==='revision')&&req.method==='GET') {
      const id=url.searchParams.get('id');if(!validId(id))error(400,'프로젝트 주소를 확인해 주세요.');
      if(action==='history'){
        const page=Number(url.searchParams.get('page')||1);if(!Number.isInteger(page)||page<1||page>10000)error(400,'기록 페이지가 올바르지 않습니다.');
        const commits=await github(s.token,`/repos/${c.GITHUB_REPOSITORY}/commits?path=${encodeURIComponent(dataPath(id))}&sha=${encodeURIComponent(c.GITHUB_BRANCH)}&per_page=20&page=${page}`);
        return json(200,{items:commits.map(x=>({sha:x.sha,date:x.commit.author?.date||x.commit.committer?.date,message:x.commit.message.split('\n')[0]})),hasMore:commits.length===20});
      }
      const revision=url.searchParams.get('commit');if(!/^[a-f0-9]{40}$/.test(revision||''))error(400,'버전 번호를 확인해 주세요.');
      const [old,latest]=await Promise.all([snapshot(c,s,id,revision),snapshot(c,s,id)]);
      if(!old.project)error(404,'이 버전에는 프로젝트 데이터가 없습니다.');
      return json(200,{project:old.project,version:latest.blob,restoredFrom:revision});
    }
    if(action==='upload'&&req.method==='POST') {
      const body=await readBody(req),file=imageFile(body.data),blob=await github(s.token,`/repos/${c.GITHUB_REPOSITORY}/git/blobs`,'POST',{content:file.bytes.toString('base64'),encoding:'base64'});
      const ticket=seal({kind:'upload',path:file.path,sha:blob.sha,login:s.login,exp:Date.now()+3600000},c.SESSION_SECRET);
      return json(200,{path:file.path,ticket});
    }
    if(action==='publish'&&req.method==='POST') {
      const body=await readBody(req),p=validate(body.project),snap=await snapshot(c,s,p.id);
      if(!snap.blob&&snap.files.some(f=>f.path===`${p.id}.html`))error(409,'같은 주소의 페이지가 이미 존재합니다.');
      if(body.version!==snap.blob)error(409,'다른 창이나 GitHub에서 내용이 바뀌었습니다. 초안을 보관하고 최신 게시본을 다시 불러와 주세요.');
      if(!Array.isArray(body.uploads)||body.uploads.length>81)error(400,'업로드 목록을 확인해 주세요.');
      const uploads=body.uploads.map(t=>unseal(t,c.SESSION_SECRET));
      if(uploads.some(t=>!t||t.kind!=='upload'||t.login!==s.login))error(400,'업로드가 만료되었습니다. 다시 게시해 주세요.');
      const existing=new Set(snap.files.filter(f=>f.type==='blob').map(f=>f.path));
      for(const b of [...p.blocks,{src:p.cover}])if(b.src&&!existing.has(b.src)&&!uploads.some(u=>u.path===b.src))error(400,'이미지 파일을 찾을 수 없습니다. 다시 업로드해 주세요.');
      if(!p.cover)p.cover=p.blocks.find(b=>b.type==='image')?.src;
      if(!p.cover)error(400,'WORKS에 표시할 썸네일 이미지를 추가해 주세요.');
      const indexEntry=snap.files.find(f=>f.path===INDEX);
      let catalog=[];if(indexEntry){const blob=await github(s.token,`${snap.root}/git/blobs/${indexEntry.sha}`);catalog=JSON.parse(Buffer.from(blob.content,'base64').toString());}
      const item={id:p.id,title:p.title,category:p.category,year:p.year,cover:p.cover};
      const i=catalog.findIndex(x=>x.id===p.id);if(i<0)catalog.unshift(item);else catalog[i]=item;
      const revision=crypto.randomUUID();const saved={...p,revision,updatedAt:new Date().toISOString()};
      const entries=[{path:dataPath(p.id),mode:'100644',type:'blob',content:JSON.stringify(saved,null,2)+'\n'},{path:`${p.id}.html`,mode:'100644',type:'blob',content:render(saved)},{path:INDEX,mode:'100644',type:'blob',content:JSON.stringify(catalog,null,2)+'\n'}];
      for(const u of new Map(uploads.filter(u=>(p.cover===u.path||p.blocks.some(b=>b.src===u.path))).map(u=>[u.path,u])).values())entries.push({path:u.path,mode:'100644',type:'blob',sha:u.sha});
      const tree=await github(s.token,`${snap.root}/git/trees`,'POST',{base_tree:snap.tree,tree:entries});
      const commit=await github(s.token,`${snap.root}/git/commits`,'POST',{message:`Publish ${p.title} (${revision})`,tree:tree.sha,parents:[snap.head],author:{name:s.login,email:`${s.id}+${s.login}@users.noreply.github.com`}});
      await github(s.token,`${snap.root}/git/refs/heads/${encodeURIComponent(c.GITHUB_BRANCH)}`,'PATCH',{sha:commit.sha,force:false});
      const bytes=Buffer.from(entries[0].content),version=crypto.createHash('sha1').update(Buffer.concat([Buffer.from(`blob ${bytes.length}\0`),bytes])).digest('hex');
      return json(200,{revision,commit:commit.sha,version,project:saved,url:`${c.SITE_URL}/${p.id}.html`,message:'GitHub 저장 완료 · 배포 확인 중'});
    }
    if(action==='status'&&req.method==='GET') {
      const id=url.searchParams.get('id')||'theia';if(!validId(id))error(400,'프로젝트 주소를 확인해 주세요.');
      const revision=url.searchParams.get('revision');if(!/^[a-f0-9-]{36}$/.test(revision||''))error(400,'게시 번호를 확인해 주세요.');
      const r=await fetch(`${c.SITE_URL}/${dataPath(id)}?revision=${revision}`,{cache:'no-store',signal:AbortSignal.timeout(10000)});
      let deployed=false;try{deployed=r.ok&&(await r.json()).revision===revision;}catch{}
      return json(200,{deployed,url:`${c.SITE_URL}/${id}.html`});
    }
    error(405,'지원되지 않는 요청입니다.');
  }catch(e){json(e.status||500,{error:e.status?e.message:'요청을 완료하지 못했습니다. 잠시 후 다시 시도해 주세요.'});}
}
module.exports=handler;
module.exports._test={seal,unseal,config};
