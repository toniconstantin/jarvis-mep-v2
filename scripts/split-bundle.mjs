// one-shot, already applied; do not run again
// Mechanical split of the inline bundle of public/jarvis.html into classic scripts. Usage: node scripts/split-bundle.mjs [public-dir]
// Needs `acorn` (npm i -D acorn). Output: js/*.js, css/*.css, jarvis.html rewritten, js/manifest.json.
import * as acorn from 'acorn'; import * as walk from 'acorn-walk'; import fs from 'fs'; import path from 'path';
const dir=path.resolve(process.argv[2]||'public'); const htmlPath=path.join(dir,'jarvis.html');
let html=fs.readFileSync(htmlPath,'utf8');
const MARK='<script>(()=>{if(!window.__BUILDING)return;';
const s0=html.indexOf(MARK); if(s0<0) throw new Error('bundle script not found (already split?)');
const bodyStart=s0+8; const s1=html.indexOf('</script>',html.indexOf('});qD();})();',bodyStart)); if(s1<0) throw new Error('bundle end not found');
const code=html.slice(bodyStart,s1);
const ast=acorn.parse(code,{ecmaVersion:'latest'});
const outer=ast.body[0].expression.callee.body.body;
if(outer[0].type!=='IfStatement') throw new Error('guard missing');
const q=outer.find(n=>n.type==='VariableDeclaration'&&n.declarations[0].id.name==='qD'); const qi=outer.indexOf(q);
if(qi!==outer.length-2||code.slice(outer.at(-1).start,outer.at(-1).end)!=='qD();') throw new Error('unexpected tail');
const inner=q.declarations[0].init.arguments[0].body.body;
// rename inner var Og (collides with outer WebGL constant Og)
const edits=[]; 
const ren=(n,_,anc)=>{ if(n.name!=='Og')return; const p=anc[anc.length-2];
  if(p&&p.type==='MemberExpression'&&p.property===n&&!p.computed)return; if(p&&p.type==='Property'&&p.key===n&&!p.computed&&!p.shorthand)return; if(p&&p.type==='MethodDefinition'&&p.key===n)return;
  if(p&&p.type==='Property'&&p.shorthand){edits.push([n.start,n.end,'Og:Og$q']);return}
  edits.push([n.start,n.end,'Og$q'])};
walk.ancestor(q.declarations[0].init,{Identifier:ren,VariablePattern:ren});
const apply=(n)=>{ let s=code.slice(n.start,n.end); const es=edits.filter(e=>e[0]>=n.start&&e[1]<=n.end).sort((a,b)=>b[0]-a[0]); for(const e of es) s=s.slice(0,e[0]-n.start)+e[2]+s.slice(e[1]-n.start); return s};
const txt=n=>apply(n)+(n.type==='ExpressionStatement'||n.type==='VariableDeclaration'?'':'');
const stmtText=n=>{let s=apply(n); return /[;}]$/.test(s)?s:s+';'};
const oFn=[],oInit=[],iFn=[],iInit=[];
outer.slice(1,qi).forEach(n=>(n.type==='FunctionDeclaration'?oFn:oInit).push(n));
inner.forEach((n,i)=>(n.type==='FunctionDeclaration'?iFn:iInit).push({n,i}));
// domain ranges over inner statement index (first index of each file)
const RANGES=[[0,'app-model',114],[114,'app-network-checks',155],[155,'app-editor-draw',228],[228,'app-project-io',283],[283,'app-air-shaft',364],[364,'app-move-overflow',457],[457,'app-chat-panel',615],[615,'app-terminals-ahu',840],[840,'app-rooms-categories',1056],[1056,'app-air-calc',1189],[1189,'app-rules-library',1279],[1279,'app-routing',1383],[1383,'app-findings-patches',1e9]];
const files=[]; const add=(name,nodes,note)=>{ if(!nodes.length) return; files.push({name,note,text:nodes.map(stmtText).join('\n')+'\n',count:nodes.length,fns:nodes.filter(n=>n.type==='FunctionDeclaration').map(n=>n.id.name)})};
const chunk=(list,max)=>{const out=[];let cur=[],sz=0;for(const n of list){const l=n.end-n.start;if(cur.length&&sz+l>max){out.push(cur);cur=[];sz=0}cur.push(n);sz+=l}if(cur.length)out.push(cur);return out};
// load order: all function declarations first (equals hoisting), then initialisers in original order
chunk(oFn,110000).forEach((c,k)=>add('vendor-fns-'+(k+1),c,'outer function declarations (three.js, helpers, chat/tool schema)'));
for(const [a,name,b] of RANGES) add(name+'-fns',iFn.filter(x=>x.i>=a&&x.i<b).map(x=>x.n),'app function declarations, original order');
chunk(oInit,160000).forEach((c,k)=>add('vendor-init-'+(k+1),c,'outer var statements, original order (one 389 KB statement cannot be cut)'));
chunk(iInit.map(x=>x.n),90000).forEach((c,k)=>add('app-init-'+(k+1),c,'app var/expression statements, original order (runs the old qD() body)'));
fs.mkdirSync(path.join(dir,'js'),{recursive:true});
files.forEach((f,k)=>{f.file='js/'+String(k+1).padStart(2,'0')+'-'+f.name+'.js'; fs.writeFileSync(path.join(dir,f.file),f.text)});
fs.writeFileSync(path.join(dir,'js/manifest.json'),JSON.stringify(files.map(f=>({file:f.file,bytes:f.text.length,statements:f.count,note:f.note,functions:f.fns.slice(0,12)})),null,1));
// CSS
const css=[]; html=html.replace(/<style( id="([^"]+)")?>([\s\S]*?)<\/style>/g,(m,_a,id,body)=>{const f='css/'+(id?id:'app')+'.css'; fs.mkdirSync(path.join(dir,'css'),{recursive:true}); fs.writeFileSync(path.join(dir,f),body); css.push(f); return `<link rel="stylesheet" href="${f}">`});
// html: replace bundle script with ordered loader (classic scripts, document.write keeps parser-blocking order)
const list=files.map(f=>f.file);
const loader='<script>if(window.__BUILDING){["'+list.join('","')+'"].forEach(function(s){document.write(\'<script src="\'+s+\'?v=1"><\\/script>\')})}</script>';
const sIdx=html.indexOf(MARK); const sEnd=html.indexOf('</script>',html.indexOf('});qD();})();'))+9;
html=html.slice(0,sIdx)+loader+html.slice(sEnd);
fs.writeFileSync(htmlPath,html);
console.log(files.map(f=>f.file+' '+Math.round(f.text.length/1000)+'k').join('\n')); console.log('css',css.join(','),'html',html.length);
