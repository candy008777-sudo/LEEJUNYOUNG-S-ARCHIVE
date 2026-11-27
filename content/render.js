(function(root){
const escape = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function copy(web,mobile) {return `<span class="cms-web">${escape(web)}</span><span class="cms-mobile">${escape(mobile)}</span>`;}
function render(p) {
  const templates=typeof module!=='undefined'?require('./templates.json'):(root.ArchiveTemplates||{}),template=templates[p.id];
  function block(b){
    const original=template?.blocks[b.source];
    if(original && original.type===b.type && (b.type==='special'||(b.type==='text'&&b.text===original.text&&(b.textMobile??b.text)===original.text)||(b.src===original.src)))return original.html;
    if(b.type==='text')return `<section class="project-copy project-columns"><p>${copy(b.text,b.textMobile??b.text)}</p></section>`;
    if(b.type==='special')return '';
    return `<figure class="project-media">${b.type==='image'?`<img src="${escape(b.src)}" alt="${escape(b.alt||'프로젝트 이미지')}" decoding="async">`:`<video autoplay muted loop playsinline controls preload="metadata"><source src="${escape(b.src)}" type="${b.src.endsWith('.webm')?'video/webm':'video/mp4'}"></video>`}</figure>`;
  }
  return `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(p.title)} — Leejunyoung's Archive</title><meta name="description" content="${escape(p.intro.slice(0,160))}"><link rel="stylesheet" href="style.css"><link rel="stylesheet" href="content/project.css">${p.id==='nexus'?'<link rel="stylesheet" href="nexus.css">':''}<link rel="stylesheet" href="content/typography.css?v=20261128-sheer"></head>
<body class="${template?.bodyClass||'project-page'}"${p.colorsEdited?` style="background:${p.bg};color:${p.fg}"`:''}>
<header class="project-header project-columns ${template?.headerClass||''}"><div class="project-heading"><a class="project-logo" href="index.html">LEEJUNYOUNG'S ARCHIVE</a><p class="mobile-stacked-title"><span>${escape(p.title)},</span> <span>${escape(p.category)},</span> <span>${escape(p.year)}</span></p></div><p class="project-intro">${copy(p.intro,p.introMobile)}</p></header>
<main class="${template?'cms-template '+template.mainClass:'cms-content'}">${p.blocks.map(block).join('\n')}</main>
${p.id==='nexus'?'<script src="nexus.js"></script>':''}${p.id==='glow-up'&&p.blocks.some(b=>b.type==='special')?'<script src="glow-up.js"></script>':''}
<footer class="site-copyright"><p>© 2026 LEE JUNYOUNG.</p></footer></body></html>`;
}

if(typeof module !== 'undefined') module.exports={render,escape}; else root.ArchiveProject={render,escape};
})(typeof window !== 'undefined' ? window : globalThis);
