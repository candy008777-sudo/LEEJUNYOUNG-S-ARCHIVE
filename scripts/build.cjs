const fs=require('node:fs');const path=require('node:path');
const root=path.resolve(__dirname,'..'),out=path.join(root,'public');
fs.rmSync(out,{recursive:true,force:true});fs.mkdirSync(out);
// Explicit public assets only: server code, environment files, and tests never ship as static files.
for(const name of fs.readdirSync(root)){
  if(/\.(html|css|js|ico|svg|txt)$/.test(name)||['admin','content','images'].includes(name))fs.cpSync(path.join(root,name),path.join(out,name),{recursive:true});
}
console.log('Static website and admin prepared in public/.');
