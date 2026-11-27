const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const handler=require('../api/admin.js');const root=path.resolve(__dirname,'..');
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.png':'image/png','.mp4':'video/mp4'};
http.createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');if(url.pathname==='/api/admin')return handler(req,res);
  let file=path.resolve(root,'.'+decodeURIComponent(url.pathname));
  if(!file.startsWith(root+path.sep)||/\/(api|lib|tests|scripts)\//.test(url.pathname)||url.pathname.split('/').some(x=>x.startsWith('.'))){res.writeHead(403);return res.end();}
  if(fs.existsSync(file)&&fs.statSync(file).isDirectory())file=path.join(file,'index.html');
  // Reuse existing preview media locally; deployment uses the repository's images/ directory.
  if(url.pathname.startsWith('/images/')){const fallback=path.resolve(root,'../admin-demo/site-source','.'+url.pathname);if(fs.existsSync(fallback))file=fallback;}
  if(!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);return res.end('Not found');}
  res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');res.setHeader('Cache-Control','no-store');fs.createReadStream(file).pipe(res);
}).listen(8768,'127.0.0.1',()=>console.log('http://127.0.0.1:8768/admin/'));
