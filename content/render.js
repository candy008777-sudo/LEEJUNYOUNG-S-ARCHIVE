(function(root){
const escape = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function copy(web,mobile) {return `<span class="cms-web">${escape(web)}</span><span class="cms-mobile">${escape(mobile)}</span>`;}
function render(p) {
  return `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(p.title)} — Leejunyoung's Archive</title><meta name="description" content="${escape(p.intro.slice(0,160))}"><link rel="stylesheet" href="style.css"><link rel="stylesheet" href="content/project.css"></head>
<body class="project-page"${p.colorsEdited?` style="background:${p.bg};color:${p.fg}"`:''}>
<header class="project-header project-columns"><div class="project-heading"><a class="project-logo" href="index.html">LEEJUNYOUNG'S ARCHIVE</a><p class="mobile-stacked-title"><span>${escape(p.title)},</span> <span>${escape(p.category)},</span> <span>${escape(p.year)}</span></p></div><p class="project-intro">${copy(p.intro,p.introMobile)}</p></header>
<main class="cms-content">${p.blocks.map(b=>b.type==='text'?`<section class="project-copy project-columns"><p>${copy(b.text,b.textMobile)}</p></section>`:`<figure class="project-media">${b.type==='image'?`<img src="${escape(b.src)}" alt="${escape(b.alt)}" decoding="async">`:`<video autoplay muted loop playsinline controls preload="metadata" aria-label="프로젝트 영상"><source src="${escape(b.src)}" type="${b.src.endsWith('.webm')?'video/webm':'video/mp4'}"></video>`}</figure>`).join('\n')}</main>
<footer class="site-copyright"><p>© 2026 LEE JUNYOUNG.</p></footer></body></html>`;
}

if(typeof module !== 'undefined') module.exports={render,escape}; else root.ArchiveProject={render,escape};
})(typeof window !== 'undefined' ? window : globalThis);
