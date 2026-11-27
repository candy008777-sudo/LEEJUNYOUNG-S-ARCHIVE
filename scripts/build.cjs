const fs=require('node:fs');const path=require('node:path');
const root=path.resolve(__dirname,'..'),out=path.join(root,'public');
fs.rmSync(out,{recursive:true,force:true});fs.mkdirSync(out);
// Explicit public assets only: server code, environment files, and tests never ship as static files.
for(const name of fs.readdirSync(root)){
  if(/\.(html|css|js|ico|svg|txt)$/.test(name)||['admin','content','images'].includes(name))fs.cpSync(path.join(root,name),path.join(out,name),{recursive:true});
}
console.log('Static website and admin prepared in public/.');
// Generate WORKS from the catalog committed atomically with each project.
const {escape}=require('../content/render.js');
const catalog=JSON.parse(fs.readFileSync(path.join(root,'content/projects/index.json'),'utf8'));
const cards=catalog.map(p=>`<article class="project-card"><a class="project-visual" href="${escape(p.id)}.html" aria-label="${escape(p.title)} 프로젝트 보기"><img src="${escape(p.cover)}" alt="${escape(p.title)} 썸네일" width="1376" height="910" loading="lazy" decoding="async"></a><h2 class="project-caption">${escape(p.title)}, ${escape(p.category)}, ${escape(p.year)}</h2></article>`).join('\n');
const works=path.join(out,'works.html');fs.writeFileSync(works,fs.readFileSync(works,'utf8').replace(/(<main class="works-grid">)[\s\S]*?(<\/main>)/,`$1\n${cards}\n$2`));
