const {test}=require('node:test'),assert=require('node:assert/strict');
const {validate,render,imageFile}=require('../lib/project.cjs');
const handler=require('../api/admin.js');const seed=require('../content/projects/theia.json');
const secret='test-only-secret-'.repeat(4);
Object.assign(process.env,{SITE_URL:'https://portfolio.example',GITHUB_CLIENT_ID:'test',GITHUB_CLIENT_SECRET:'test',ADMIN_GITHUB_LOGIN:'owner',GITHUB_REPOSITORY:'owner/repo',GITHUB_BRANCH:'main',SESSION_SECRET:secret});
function session(extra={}){return handler._test.seal({token:'test-token',login:'owner',id:12,csrf:'csrf',exp:Date.now()+60000,...extra},secret);}
test('pasted branch whitespace is normalized without altering secrets',()=>{
  const prior=process.env.GITHUB_BRANCH;process.env.GITHUB_BRANCH=' main\n';
  try{assert.equal(handler._test.config().GITHUB_BRANCH,'main');assert.equal(handler._test.config().SESSION_SECRET,secret);}finally{process.env.GITHUB_BRANCH=prior;}
});
async function request(action,{method='GET',body,authenticated=true,csrf='csrf',origin='https://portfolio.example',cookie}={}){
  const req={url:`/api/admin?action=${action}`,method,body,headers:{cookie:cookie??(authenticated?'archive_session='+session():''),origin,'x-csrf-token':csrf}};
  const res={statusCode:200,headers:{},setHeader(k,v){this.headers[k]=v},end(s){this.body=s}};await handler(req,res);return {...res,data:res.body?JSON.parse(res.body):null};
}
test('schema and HTML escaping preserve responsive copy and prevent injected markup',()=>{
  const p=validate({...seed,title:'<script>alert(1)</script>',introMobile:'mobile\n  copy',blocks:[{type:'text',text:'<img onerror=x>',textMobile:'모바일'}]});
  const html=render(p);assert.ok(!html.includes('<script>'));assert.ok(html.includes('&lt;script&gt;'));assert.ok(html.includes('mobile\n  copy'));assert.ok(html.includes('cms-mobile'));assert.ok(html.includes('모바일'));
  for(const src of ['../.env','images/../secret.png','https://evil.test/x.png','images/x.svg'])assert.throws(()=>validate({...seed,blocks:[{type:'image',src}]}));
  assert.throws(()=>validate({...seed,id:'index'}));assert.throws(()=>validate({...seed,bg:'red;display:none'}));
});
test('encrypted sessions reject tampering, expiry, wrong key',()=>{
  const token=session();assert.equal(handler._test.unseal(token,secret).login,'owner');assert.equal(handler._test.unseal(token.slice(0,20)+'x'+token.slice(21),secret),null);assert.equal(handler._test.unseal(token,'bad'),null);assert.equal(handler._test.unseal(session({exp:1}),secret),null);
});
test('image validation checks signatures and content-addressed names',()=>{
  const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';
  assert.match(imageFile(png).path,/^images\/uploads\/[a-f0-9]{64}\.png$/);
  assert.throws(()=>imageFile('data:image/png;base64,PHNjcmlwdD4='));assert.throws(()=>imageFile('data:image/svg+xml;base64,PHN2Zz4='));
});
test('authentication, owner and CSRF guards fail closed',async()=>{
  assert.equal((await request('publish',{method:'POST',body:{},authenticated:false})).statusCode,401);
  assert.equal((await request('publish',{method:'POST',body:{},csrf:'bad'})).statusCode,403);
  assert.equal((await request('publish',{method:'POST',body:{},origin:'https://evil.example'})).statusCode,403);
  assert.equal((await request('publish',{method:'POST',body:{},cookie:'archive_session='+session({login:'outsider'})})).statusCode,401);
  assert.equal((await request('callback&code=x&state=bad',{authenticated:false})).statusCode,403);
  assert.deepEqual((await request('session',{authenticated:false})).data,{authenticated:false});
});
test('publish uses one atomic commit, rejects stale baseline, and retains existing files',async()=>{
  const previous=global.fetch,calls=[];
  global.fetch=async(url,options={})=>{
    calls.push({url,options});let value;
    if(url.includes('/git/ref/heads/'))value={object:{sha:'head'}};
    else if(url.endsWith('/git/commits/head'))value={tree:{sha:'tree'}};
    else if(url.includes('/git/trees/tree?'))value={tree:[{path:'content/projects/theia.json',type:'blob',sha:'version'},{path:seed.cover,type:'blob',sha:'cover'},...seed.blocks.map(b=>({path:b.src,type:'blob',sha:'media'}))]};
    else if(url.endsWith('/git/blobs/version'))value={content:Buffer.from(JSON.stringify(seed)).toString('base64')};
    else if(url.endsWith('/git/trees'))value={sha:'newtree'};
    else if(url.endsWith('/git/commits'))value={sha:'newcommit'};
    else if(url.endsWith('/git/refs/heads/main'))value={};
    else throw Error('Unexpected '+url);
    return {ok:true,status:200,json:async()=>value};
  };
  try{
    const conflict=await request('publish',{method:'POST',body:{project:seed,version:'stale',uploads:[]}});assert.equal(conflict.statusCode,409);assert.equal(calls.filter(x=>x.options.method==='POST').length,0);
    const result=await request('publish',{method:'POST',body:{project:seed,version:'version',uploads:[]}});assert.equal(result.statusCode,200);assert.equal(result.data.commit,'newcommit');assert.match(result.data.version,/^[a-f0-9]{40}$/);
    const tree=JSON.parse(calls.find(x=>x.url.endsWith('/git/trees')).options.body);assert.equal(tree.base_tree,'tree');assert.deepEqual(tree.tree.map(x=>x.path),['content/projects/theia.json','theia.html','content/projects/index.json']);
    const update=JSON.parse(calls.find(x=>x.options.method==='PATCH').options.body);assert.equal(update.force,false);
    const missing=await request('publish',{method:'POST',body:{project:{...seed,blocks:[{type:'image',src:'images/missing.png'}]},version:'version',uploads:[]}});assert.equal(missing.statusCode,400);
  }finally{global.fetch=previous;}
});
test('all existing projects validate, trusted interactions survive without accepting HTML',()=>{
 const catalog=require('../content/projects/index.json');
 for(const item of catalog){const p=validate(require('../content/projects/'+item.id+'.json'));const html=render(p);assert.ok(html.includes(p.title));assert.ok(html.includes('site-copyright'));if(item.id==='nexus'){assert.ok(html.includes('nexus-values'));assert.ok(html.includes('nexus.js'));}if(item.id==='glow-up'){assert.ok(html.includes('glow-scroll'));assert.ok(html.includes('glow-up.js'));}}
 assert.throws(()=>validate({...seed,id:'project-new',blocks:[{type:'special',source:'1',html:'<script>evil</script>'}]}));
 const p=validate({...seed,id:'project-new',blocks:[{type:'text',text:'new'}]});assert.ok(render(p).includes('new'));
});
test('new project creates its page and WORKS catalog atomically, duplicate URL is protected',async()=>{
 const previous=global.fetch,calls=[];let occupied=false;
 global.fetch=async(url,options={})=>{calls.push({url,options});let value;
 if(url.includes('/git/ref/heads/'))value={object:{sha:'head'}};
 else if(url.endsWith('/git/commits/head'))value={tree:{sha:'tree'}};
 else if(url.includes('/git/trees/tree?'))value={tree:[{path:'content/projects/index.json',type:'blob',sha:'catalog'}, {path:seed.blocks[0].src,type:'blob',sha:'media'},...(occupied?[{path:'project-new.html',type:'blob',sha:'old'}]:[])]};
 else if(url.endsWith('/git/blobs/catalog'))value={content:Buffer.from(JSON.stringify([{id:'theia',title:'THEIA'}])).toString('base64')};
 else if(url.endsWith('/git/trees'))value={sha:'newtree'};
 else if(url.endsWith('/git/commits'))value={sha:'newcommit'};
 else if(url.endsWith('/git/refs/heads/main'))value={};else throw Error(url);
 return {ok:true,status:200,json:async()=>value};};
 try{const p={...seed,id:'project-new',cover:seed.blocks[0].src,blocks:[seed.blocks[0]]};const result=await request('publish',{method:'POST',body:{project:p,version:null,uploads:[]}});assert.equal(result.statusCode,200);assert.equal(result.data.url,'https://portfolio.example/project-new.html');
 const tree=JSON.parse(calls.find(x=>x.url.endsWith('/git/trees')).options.body).tree;
 const catalog=JSON.parse(tree.find(x=>x.path==='content/projects/index.json').content);assert.deepEqual(catalog.map(x=>x.id),['project-new','theia']);assert.ok(tree.some(x=>x.path==='project-new.html'));
 occupied=true;assert.equal((await request('publish',{method:'POST',body:{project:p,version:null,uploads:[]}})).statusCode,409);
 }finally{global.fetch=previous;}
});
test('history is private and restores a past draft against the latest baseline without writing',async()=>{
 assert.equal((await request('history&id=theia',{authenticated:false})).statusCode,401);
 assert.equal((await request('history&id=index')).statusCode,400);
 assert.equal((await request('revision&id=theia&commit=invalid')).statusCode,400);
 const previous=global.fetch,calls=[],sha='a'.repeat(40);
 global.fetch=async(url,options={})=>{calls.push({url,options});let value;
 if(url.includes('/commits?path='))value=[{sha,commit:{author:{date:'2026-11-27T12:00:00Z'},message:'Publish THEIA'}}];
 else if(url.includes('/git/ref/heads/'))value={object:{sha:'head'}};
 else if(url.endsWith('/git/commits/head'))value={tree:{sha:'currenttree'}};
 else if(url.endsWith('/git/commits/'+sha))value={tree:{sha:'oldtree'}};
 else if(url.includes('/git/trees/'))value={tree:[{path:'content/projects/theia.json',type:'blob',sha:url.includes('oldtree')?'oldblob':'currentblob'}]};
 else if(url.includes('/git/blobs/'))value={content:Buffer.from(JSON.stringify({...seed,title:url.includes('oldblob')?'Old title':'Current title'})).toString('base64')};
 else throw Error(url);return {ok:true,status:200,json:async()=>value};};
 try{const list=await request('history&id=theia');assert.equal(list.data.items[0].sha,sha);assert.equal(list.data.hasMore,false);
 const old=await request('revision&id=theia&commit='+sha);assert.equal(old.data.project.title,'Old title');assert.equal(old.data.version,'currentblob');assert.equal(calls.some(x=>x.options.method!=='GET'),false);
 }finally{global.fetch=previous;}
});
