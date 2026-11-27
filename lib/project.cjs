const {createHash} = require('node:crypto');
function fail(message) { throw Object.assign(new Error(message), {status:400}); }
function str(value, max, label) {
  if (typeof value !== 'string' || value.length > max) fail(`${label} 형식을 확인해 주세요.`);
  return value;
}
const templates=require('../content/templates.json');
function validId(id){return typeof id==='string' && /^(?:theia|nexus|glow-up|makeup-thumbnails|sheer|hanacard|space-disasters|project-[a-z0-9-]{1,60})$/.test(id);}
function validate(input) {
  if (!input || !validId(input.id)) fail('프로젝트 주소를 확인해 주세요.');
  const p = {id:input.id, title:str(input.title,160,'제목'), category:str(input.category,80,'분류'), year:str(String(input.year),4,'연도'), intro:str(input.intro,20000,'소개 글'), introMobile:str(input.introMobile ?? input.intro,20000,'모바일 소개 글')};
  if (!p.title.trim() || !/^\d{4}$/.test(p.year)) fail('제목과 연도를 확인해 주세요.');
  for (const k of ['bg','fg']) {
    if (!/^#[0-9a-f]{6}$/i.test(input[k])) fail('색상은 6자리 HEX 코드여야 합니다.');
    p[k] = input[k];
  }
  if(input.cover){if(!/^images\/[a-zA-Z0-9_./-]+\.(webp|png|jpe?g|gif)$/i.test(input.cover)||input.cover.includes('..')||input.cover.includes('//'))fail('썸네일 경로를 확인해 주세요.');p.cover=input.cover;}
  p.colorsEdited = input.colorsEdited === true;
  if (!Array.isArray(input.blocks) || input.blocks.length > 80) fail('블록은 최대 80개까지 지원합니다.');
  p.blocks = input.blocks.map(b => {
    const trusted=templates[p.id]?.blocks[b.source];
    const source=trusted && trusted.type===b.type ? {source:String(b.source)} : {};
    if(b.type==='special'){if(!source.source)fail('원본 전용 블록을 찾을 수 없습니다.');return {type:'special',...source,label:trusted.label};}
    if (b.type === 'text') return {type:'text',...source,text:str(b.text,20000,'본문'),textMobile:str(b.textMobile ?? b.text,20000,'모바일 본문')};
    if (!['image','video'].includes(b.type)) fail('지원되지 않는 블록입니다.');
    const src = str(b.src,300,'파일 경로');
    if (!/^images\/[a-zA-Z0-9_./-]+$/.test(src) || src.includes('..') || src.includes('//')) fail('사이트 이미지 폴더의 파일만 사용할 수 있습니다.');
    if (!(b.type === 'image' ? /\.(webp|png|jpe?g|gif)$/i : /\.(mp4|webm)$/i).test(src)) fail('지원되지 않는 파일 형식입니다.');
    return {type:b.type,...source,src,alt:str(b.alt ?? '프로젝트 이미지',300,'대체 텍스트')};
  });
  return p;
}
const {render,escape} = require('../content/render.js');
function imageFile(data) {
  const match = /^data:image\/(webp|png|jpeg|gif);base64,([A-Za-z0-9+/=]+)$/.exec(data || '');
  if (!match) fail('WebP, PNG, JPEG, GIF 이미지만 업로드할 수 있습니다.');
  const bytes = Buffer.from(match[2],'base64');
  if (!bytes.length || bytes.length > 3*1024*1024) fail('이미지는 파일당 3MB 이하로 줄여 주세요.');
  const type=match[1], valid=type==='webp'?bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP':type==='png'?bytes.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')):type==='jpeg'?bytes[0]===255&&bytes[1]===216&&bytes[2]===255:/^GIF8[79]a/.test(bytes.toString('ascii',0,6));
  if (!valid) fail('이미지 내용과 파일 형식이 일치하지 않습니다.');
  return {bytes,path:`images/uploads/${createHash('sha256').update(bytes).digest('hex')}.${type==='jpeg'?'jpg':type}`};
}
module.exports={validate,render,imageFile,escape,validId};
