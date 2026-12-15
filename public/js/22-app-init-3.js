var BD=()=>{let t=bv(ce);return!t.ducts&&!t.ahus&&!t.rooms&&!(ce.constraints?.shafts||[]).length&&!(ce.constraints?.designConstraints||[]).length},dE=()=>ql!=null&&mn()!==ql&&!BD();
yv(G);
Be();
Vt("select");
Ww();
uI();
ql=mn();
{let t=document.querySelector("#help .card");t&&(t.innerHTML='<h2>Jarvis MEP</h2><p class="muted small">Building: '+oe(window.__BUILDING.name)+', '+window.__BUILDING.counts.storeys+' storeys, '+window.__BUILDING.counts.rooms+' rooms.</p><p class="muted small">Steps are a guide. A change is a preview until you accept it.</p><details><summary>Controls</summary>'+(t.dataset.controls||document.getElementById("help-controls")?.innerHTML||"")+'</details><p class="muted small">Click anywhere to close.</p>')}
{let t=document.getElementById("top"),e=document.getElementById("stepbar");t&&e&&window.ResizeObserver&&new ResizeObserver(()=>{e.style.top=t.getBoundingClientRect().bottom+6+"px"}).observe(t)}
window.__saveHold=!0;
uu=!0;
let __pend=null;
try{__pend=sessionStorage.getItem("jarvis-pending-project")}catch(e){}
let __skipStart=!1;try{__skipStart=sessionStorage.getItem("jarvis-skip-start")==="1";if(__skipStart)sessionStorage.removeItem("jarvis-skip-start")}catch(e){}
if(__pend){try{sessionStorage.removeItem("jarvis-pending-project")}catch(e){}try{Rv(__pend)}catch(err){console.error(err);me("Could not open the project: "+err.message)}}else if(Mw.has("continue")&&cE&&Co){try{Rv(Co.text)}catch(err){console.error(err);me("Could not open the autosave: "+err.message)}}else if(__skipStart){var __newP=0;try{__newP=sessionStorage.getItem("jarvis-new-project")==="1";sessionStorage.removeItem("jarvis-new-project")}catch(e){}if(__newP)window.__freshTool=1;var __kept=0;try{var __bp=Co&&Co.p&&Co.p.building;if(!__newP&&__bp&&__bp.id&&window.__BUILDING&&__bp.id===window.__BUILDING.id&&Co.text){Rv(Co.text);__kept=1;me("Building re-imported. Project edits kept.")}}catch(err){console.error(err)}if(!__kept){try{ce.projectId="p"+Date.now().toString(36)+Math.random().toString(36).slice(2,6)}catch(e){}try{me(__newP?"New project. Building imported.":"Building imported")}catch(e){}}}else if(!Mw.has("fresh")){try{VD()}catch(err){console.error(err)}}else me("New project \u00b7 Project & scope");
setTimeout(function(){try{shDropDetected()}catch(e){}},800);
var rtState=null,rtG=null,rtPick=null,rtGen=0;
var prState=null;
window.__previewN=function(){if(typeof prState!=="undefined"&&prState&&prState.variants&&prState.variants.length)return prState.variants.length;if(typeof rtState!=="undefined"&&rtState&&rtState.kind==="storey"){let n=(rtState.jobs||[]).filter(j=>j.variants&&j.variants.length).length;return n||1}if(typeof rtState!=="undefined"&&rtState&&rtState.variants&&rtState.variants.length)return rtState.variants.length;if(typeof fe!=="undefined"&&fe&&!fe.editMode){let n=(fe.rooms&&fe.rooms.size||0)+(fe.ahus&&fe.ahus.size||0)+(fe.shafts&&fe.shafts.size||0)+(fe.trunks&&fe.trunks.size||0);if(n||fe.kind==="proposal"||fe.kind==="variant")return 1}return 0};
window.__framePreview=function(){let bar=document.getElementById("rtbar");if(bar){bar.classList.add("qflash");setTimeout(()=>bar.classList.remove("qflash"),900)}if(typeof prState!=="undefined"&&prState&&prState.variants&&prState.variants[prState.i]){let v=prState.variants[prState.i];if(isFinite(+v.x)&&isFinite(+v.y)){fr(+v.x,+v.y);return}}if(typeof rtState!=="undefined"&&rtState&&rtState.kind==="storey"&&rtState.jobs){let job=rtState.jobs.find(j=>j.src);if(job&&job.src){fr(+job.src.x,+job.src.y);return}}if(typeof rtState!=="undefined"&&rtState&&rtState.variants&&rtState.variants[rtState.i]){let segs=rtState.variants[rtState.i].result&&rtState.variants[rtState.i].result.segments||[];if(segs.length){let sg=segs[Math.floor(segs.length/2)];fr((+sg.a[0]+sg.b[0])/2,(+sg.a[1]+sg.b[1])/2);return}if(rtState.source&&isFinite(+rtState.source.x)){fr(+rtState.source.x,+rtState.source.y);return}}if(typeof fe!=="undefined"&&fe&&fe.rooms&&fe.rooms.size){let key=[...fe.rooms][0],hit=typeof Xn==="function"&&Xn(key);if(hit&&hit.r){let c=rtCent(hit.r);if(hit.st&&hit.st!==G)Yt(hit.st);fr(c[0],c[1]);return}}if(typeof Jo==="function")Jo(!0)};
window.__labelsOn=!!(Ye.stamps||ds);
window.__rrClashIds=function(){let ids=[];try{for(let row of hL()){if(row.status!=="violated")continue;if(["keepOut","fixedElevation","maxDuctHeight"].indexOf(row.kind)<0)continue;for(let it of row.items||[]){if(!it.sel)continue;let sg=Q().segs[it.sel];if(sg&&sg.routeId)ids.push(it.sel)}}}catch(e){}return ids};
window.__rrFixDuct=function(st,id){rrFixStart(st,id)};
window.__rrReroute=function(st,id){rrReStart(st,id)};
window.__rsStart=rsStart;
window.__jarvisApi=window.jarvis={get BUILDING(){return hv},get state(){return{...ce,nodes:Q().nodes,segs:Q().segs}},get project(){return ce},get calc(){return mt},get checks(){return Wi},openings:()=>Rr,toScreen(t,e,n=Xt()){pn().updateMatrixWorld();let s=Oe(t,e,n+gt).project(pn()),i=ht.domElement.getBoundingClientRect();return[i.left+(s.x+1)/2*i.width,i.top+(1-s.y)/2*i.height]},get frameDeg(){return Yi($s)},get snapStep(){return vn},get lastPreview(){return $y},get draw(){return Jt},get selected(){return ve},pickAt:(t,e)=>wv({clientX:t,clientY:e}),get tool(){return At},perf:Cs,segAngleDeg:_v,wallAngDeg:t=>Yi(sa(t))%180,setView:Zl,setTool:Vt,fitView:kv,undo:Vd,redo:wu,segmentsCSV:qw,focusOn:fr,reset(){ce=Hd(),Dt=[],Os=[],Be()},setStorey:Yt,get activeSt(){return G},get view(){return Ft},get conceptStep(){try{return so().cur}catch(e){return "b"}},get ghostMode(){return gv()},cycleGhost:jw,get visibleStoreys(){return ke.filter(Li)},setVisible:(t,e)=>hr(t,e||{}),get hideActiveBuilding(){return Xl},ghostsShown:()=>Ji.filter(t=>t.ghost&&t.ghost.visible).map(t=>t.id),sceneStats:()=>{let t=0,e=0,n=0,s=0;return mi.traverseVisible(i=>{n++,i.isMesh?t++:i.isLine&&e++,i.isCSS2DObject&&s++}),{vis:n,mesh:t,line:e,lab:s,calls:ht.info.render.calls,tris:ht.info.render.triangles,px:ht.getPixelRatio(),size:[ht.domElement.width,ht.domElement.height]}},riserPiecesShown:()=>Hi.children.filter(t=>t.userData.kind==="riserpiece").length,ghostY:t=>$e[t].ghost?.position.y,get BASE(){return gt},get riserCalc(){return sn},get calcAll(){return Us},STOREY_ORDER:ke,levels:Z0,addRiser(t,e,n,s="top",i="SUP"){return Vn=i,Tv({x:t,y:e},n||Uw(),s)},setRiserSpan(t,e){Ne(()=>za(t,e))},loadedStoreys:()=>Ji.filter(t=>t.data).map(t=>t.id),ghostsBuilt:()=>Ji.filter(t=>t.ghost).map(t=>t.id),room:t=>bn.find(e=>e.no===t),addSource(t,e,n="SUP"){return Vn=n,zw({x:t,y:e}),Object.keys(Q().nodes).pop()},drawDuct(t){Vt("duct"),Na();for(let[e,n]of t)Ow({x:e,y:n},!1);nm()},select(t){ve=t,Be()},get sel(){return ve},moveSelectedBy:Jd,rotateSelected:lm,duplicateSelected:Uv,selPos:()=>Wo(),deleteSelected:()=>Za(),get dampers(){return sn.dampers.map(t=>({key:el(t),x:t.x,y:t.y,st:t.st}))},get handles(){return ei.children.filter(t=>t.userData.kind==="handle").map(t=>t.userData.role)},undoDepth:()=>Dt.length,jarvisSend:Vl,toggleJarvis:Jo,get jarvisOpen(){return Ci},cmd:(t,e={})=>eh([{id:"api",name:t,args:e}],"api")[0],cmds:t=>eh(t.map((e,n)=>({id:"api"+n,name:e.name,args:e.arguments||e.args||{}})),"api"),acceptPreview:()=>{let t=Tu();return Qr("accepted"),Pt(),t},rejectPreview:()=>{let t=Ds();return Qr("rejected"),Pt(),t},get preview(){return fe?{kind:fe.kind,diff:fe.diff||[],calls:(fe.calls||[]).map(t=>({name:t.name,args:t.args})),rooms:fe.rooms?[...fe.rooms]:[],addedSegs:fe.addedSegs?fe.addedSegs.size:0}:null},get messages(){return nn.map(t=>({who:t.who,text:t.text,decided:t.decided||null}))},get history(){return Ir},get log(){return cM},phaseGuide:()=>{let t=Ha();return{phase:t.phase,next:t.next?{phase:t.next.phase,id:t.next.id,label:t.next.label}:null,G:Object.fromEntries(Object.entries(t.G).map(([e,n])=>[e,n.map(s=>({id:s.id,status:s.status,detail:s.detail}))]))}},get constraintEval(){return Ko.map(t=>({id:t.id,kind:t.kind,status:t.status,n:t.n,applied:t.applied,msg:t.msg}))},get violSegs(){return[...Dl]},setJarvisConfig:t=>{Object.assign(Ht,t),xh(),Pt()},get jarvisConfig(){return{...Ht,apiKey:Ht.apiKey?"***":""}},setFetch:t=>{dM=t},setJarvisTab:t=>{Ln=t,t==="phases"&&(Va=Ha()),Pt()},get phaseFilter(){return Pr},setPhaseFilter:t=>{Pr=t,Jl()},LLM_TOOLS:ny,get PHRASES(){return fillSy(sy)},toggleRooms:Xo,get roomsOpen(){return rs},setRoomFilter:Ny,get roomFilter(){return{...ws}},get roomRows(){return Fs.map(t=>({key:t.key,st:t.st,no:t.r.no,name:t.r.name,area:t.r.area,h:t.r.h,ahu:t.ahu,qSup:t.f.qSup,qEta:t.f.qEta,basis:t.sp?.basis||null,value:t.sp?.value,sys:t.sp?.sys||"auto",diffuser:t.diff,terms:t.terms,specTerms:t.sp?.terminals}))},get roomSel(){return[...tt]},setRoomSel(t){tt=new Set(t),Bn(),fs()},bulkRooms:cr,selectRoomsInRect:(t,e,n=!0)=>iM(t,e,n),selectRoomAt:rM,roomFlowsOf:(t,e)=>{let n=$e[t];Nn(n);let s=n.data.rooms.find(i=>i.no===e);return s?Et(t,s,z()):null},DIFFUSERS:Eu,get step(){return tn()},setStep:(t,e=!0)=>Ps(t,{force:e}),get concept(){return z()},get proposal(){return Ki},makeProposal:Ov,acceptProposal:Fv,rejectProposal:Dv,setProposalOff(t,e){$u[t]=e},placeAhu:(t,e)=>im({x:t,y:e}),placeShaft:(t,e)=>$v({x:t,y:e}),snapObject:(t,e,n)=>{let s=Is({x:t,y:e},n);return{x:s.x,y:s.y,label:s.label}},setSnap(t){Ri=t,hs()},get snapActive(){return En()},setAlt(t){Ba=t},setBrush(t){tn()===4?Yr=t:fi=t,Vt("paint"),Id()},bulkAssign:Jw,paintRooms(t){Xi={before:mn(),n:0,last:null};for(let n of t){let s=bn.find(r=>r.no===n);if(!s)continue;let i=this.toScreen(s.c[0],s.c[1],0);Xi.last=null,Lv({clientX:i[0],clientY:i[1]})}let e=Xi;return Xi=null,e.n&&(Dt.push(e.before),Os=[],Be()),e.n},drawTrunk(t,e,n){Vt("trunk"),ao=n||null,pt=null;for(let[s,i]of t)vh({x:s,y:i},!1,e===void 0?null:e);pt&&$o(),ao=null},generateRisers:rm,generateMains:(t,e)=>Kd(t||[G],e||Vn),autoTerminals:t=>Ou(t||Vn,{method:"simple"}),exportConstraints:Zw,projectForSave:()=>Vw(),loadProjectText:t=>Rv(t),get shaftLoads(){return gi},get ahuTotals(){return An},addTerminal(t,e="SUP"){Vn=e;let n=bn.find(s=>s.no===t);return Bw({x:n.c[0],y:n.c[1]}),Object.keys(Q().nodes).filter(s=>Q().nodes[s].kind==="terminal").pop()}};
window.jarvis.airSample=airSample;
window.jarvis.airRows=()=>airAllRows();
window.jarvis.airTryFlow=airTryFlow;
window.jarvis.routeRooms=rtStart;
window.jarvis.routeSelfTest=rtSelfTest;
window.jarvis.proposeRisers=prStart;
Object.defineProperties(window.jarvis,Object.getOwnPropertyDescriptors(g3));
Object.defineProperties(window.jarvis,Object.getOwnPropertyDescriptors({get startDialog(){return!!document.getElementById("startdlg")},get holdAutosave(){return uu},get dirty(){return dE()},newProject:hE,get version(){return window.__proj?__proj.version:"1.1"}}));
Object.defineProperties(window.jarvis,Object.getOwnPropertyDescriptors({v9:B$,v10:wt,v8:{boxSelect:(t,e)=>WM(t,e),get selFilter(){return{...Ru()}},setSelFilter:Wy,renderSelFilter:Nu,selGroups:()=>{let t=Fd();return Object.fromEntries(Object.entries(t).map(([e,n])=>[e,[...n]]))},get roomSel(){return[...tt]},setRoomSel:t=>(tt=new Set(t),Be(),io(),rs&&Bn(),[...tt]),select:t=>(tt=new Set,_t=t.length>1?t:[],ve=t[t.length-1]||null,Be(),t.length),fields:t=>Nd(t).map(e=>({k:e.k,label:e.label,kind:e.kind})),setProp:(t,e,n)=>{let s=Nd(t).find(r=>r.k===e),i=Fd()[t];return cc(()=>{for(let r of i)s.set(r,n);t==="room"&&ix()}),Es++,i.length},getProp:(t,e)=>{let n=Nd(t).find(s=>s.k===e);return Fd()[t].map(s=>n.get(s))},trunkSizes:t=>{let e=z().trunks.find(n=>n.id===t)||z().trunks[0];return e?oo(e):null},trunkMeshes:()=>Zt.children.filter(t=>t.isMesh&&t.userData.kind==="trunk").map(t=>({id:t.userData.id,color:"#"+t.material.color.getHexString(),geo:t.geometry.type})),trunkInsert:(t,e)=>ox(t,e),trunkSegDrag:(t,e,n,s)=>{Ne(()=>K3(t,e,n,s))},snapConn:(t,e)=>KM(t,e),ahuConns:t=>{let e=z().ahus.find(n=>n.id===t)||z().ahus[0];return e?lS(e):null},ahuProc:t=>{let e=z().ahus.find(s=>s.id===t)||z().ahus[0];if(!e)return null;let n=YM(e);return{V:n.V,plant:n.pl,out:Object.fromEntries(Object.entries(n.out).map(([s,i])=>[s,{kw:i.kw,points:i.points.map(r=>({id:r.id,t:+r.s.t.toFixed(2),x:+(r.s.x*1e3).toFixed(2)}))}]))}},ahuSections:t=>{let e=z().ahus.find(n=>n.id===t)||z().ahus[0];return e?Qo(e).map(n=>n.t):null},openAhuEditor:Uu,closeAhuEditor:oc,get ahuEditorOpen(){return!!pi},steps:()=>ZM().map(t=>({...t,line:QM(t.k,t.t)})),workOnStep:Vp,openSteps:ax,setOutline:jM,get wallsBuilt(){return Ul.wallsBuilt},visibleWalls:()=>Ji.filter(t=>t.ghost?.visible&&t.ghost.getObjectByName("w3d")?.visible).length,visiblePlanLines:()=>Ji.filter(t=>t.ghost?.visible&&t.ghost.children[0]?.visible||t.group?.visible&&t.group.getObjectByName("plan")?.visible).length,labelCount:()=>document.querySelectorAll(".lbl").length,camPos:()=>pn().position.toArray().map(t=>+t.toFixed(3)),camTarget:()=>Wl().target.toArray().map(t=>+t.toFixed(3)),meshColors:t=>[...new Set(Zt.children.filter(e=>e.isMesh&&(!t||e.userData.kind===t)).map(e=>"#"+e.material.color.getHexString()))]}}));
Object.defineProperties(window.jarvis,Object.getOwnPropertyDescriptors({v7:{camAt(t,e,n=9,s=.7,i=.6,r){Ft!=="3d"&&Zl("3d");let o=$n,a=Oe(t,e,r??gt);o.target.copy(a),Ls.position.set(a.x+n*Math.cos(i)*Math.cos(s),a.y+n*Math.sin(i),a.z+n*Math.cos(i)*Math.sin(s)),o.update()},teeNodes(){return Object.entries(mu||{}).filter(([t,e])=>e.type==="tee").map(([t,e])=>({id:t,round:!!e.round,red:!!e.red,brRound:e.branches.some(n=>n.r.shape==="round")}))},get ui(){return JSON.parse(JSON.stringify(Ye))},setPanel:DM,setFocus:Np,setBuilding:Du,setStamps:fm,fitBuilding:FM,toggleHx:sc,get hxOpen(){return eo},stampsShown:()=>Od,stampTexts:()=>Pl.filter(t=>t.style.display!=="none").map(t=>t.textContent),solidsVisible:()=>Ji.filter(t=>t.solid?.visible).length,storeyOffset:ii,fittings:()=>{let t={};for(let e in mu){let n=mu[e],s=n.type+(n.round||n.r?.shape==="round"?":round":":rect");if(t[s]=(t[s]||0)+1,n.red){let i=(n.red.rA.shape!==n.red.rB.shape?"transition":"reducer")+":"+(n.red.rB.shape||"rect");t[i]=(t[i]||0)+1}}return t},fittingMeshes:()=>zt.children.filter(t=>t.isMesh&&t.userData.kind==="node").map(t=>t.geometry.type),selectBranch:Fu,branchOf:ex,setDuctProps:ki,selDucts:sh,get groupSel(){return os()},ahuDims:t=>{let e=z().ahus.find(n=>n.id===t)||z().ahus[0];return e?Gn(e):null},hxProcess:()=>pm(),reqOf:(t,e)=>{let n=$e[t]?.data?.rooms.find(s=>s.no===e);return n?{..._d(t,n,z()),...Et(t,n,z())}:null},wt:{toggle:ih,go:gm,next:()=>qa(1),back:()=>qa(-1),skip:nx,preview:ym,accept:vm,reject:sx,edit:BM,get open(){return ic},get state(){return JSON.parse(JSON.stringify(so()))},get cur(){return so().cur},checklist:()=>mm(),md:()=>tx()}}}));
window.jarvisMutate=function(fn){Ne(fn)};
window.__jarvisRedraw=function(){try{Be()}catch(e){}};
window.jarvisRooms=function(){var o=[];for(var id in $e){var m=$e[id]&&$e[id].roomMeshes;if(m)for(var i=0;i<m.length;i++)o.push(m[i]);}return o};
window.__rrSuggest=function(){return St};
window.__rrCalc=function(){return Us};
window.__rrDampers=function(){return sn.dampers||[]};
window.__rrTrunk=function(id,pts){Ne(function(){var t=z().trunks.find(function(x){return x.id===id});if(t)t.pts=pts.map(function(q){return[+q[0],+q[1]]})})};
window.__rrSplit=function(st,id,x,y){if(st&&st!==G)Yt(st);Ne(function(){Cw(id,x,y)})};
window.__rrOpenRules=function(){Vo(!0,"route")};
window.__rrCloseRules=function(){Vo(!1)};
window.__rrSuggestRun=function(level,mode,st){try{di.level=level==="dist"||level==="distribution"?"dist":"main";di.mode=mode==="sketch"?"sketch":"review";st&&(di.storey=st)}catch(e){}return Zp(level,mode,st)};
window.__rrSetMain=function(fn){w_(fn)};
window.__rrFrame=function(deg){if(deg==null)return $s;var a=+deg*Math.PI/180;a=a%(Math.PI/2);if(a<0)a+=Math.PI/2;$s=a;try{hs()}catch(e){}};
window.__airFillToggle=__airFillToggle;
window.__airFillOn=airFillOn;
window.kcOpenFinding=kcOpenFinding;
xI=(function(orig){return function(){var list=[];try{list=orig()}catch(e){list=[]}return p05eFilterFindings(list)}})(xI);
Jl=function(){
  var body=Pe("#checks .body");if(!body)return;
  var stale=[].slice.call(body.children);
  for(var si=0;si<stale.length;si++){
    var ch=stale[si];
    if(ch.id==="kcchk"||ch.id==="rrfind")continue;
    ch.remove();
  }
  var box=document.getElementById("kcchk");
  if(!box){box=document.createElement("div");box.id="kcchk";body.insertBefore(box,body.firstChild)}
  var e={ok:"",info:"",warn:"!",bad:"!"};
  var n=Wi.map(function(r,o){return[r,o]}).filter(function(pair){return!Pr||(typeof aM==="function"&&aM(pair[0]).includes(Pr))});
  var jobs=[];try{jobs=window.__kcPendingResize?window.__kcPendingResize():[]}catch(err){jobs=[]}
  var bad=0,warn=0;
  n.forEach(function(pair){if(pair[0].lvl==="bad")bad++;else if(pair[0].lvl==="warn")warn++});
  if(jobs.length)warn++;
  var head='<div class="kch">Checks <span>'+bad+" bad · "+warn+" warn</span></div>";
  var filt=Pr?'<div class="phfbar">Phase filter: <b>'+oe(Pr)+"</b> · "+n.length+" of "+Wi.length+' <a id="phfoff">show all</a></div>':"";
  var rows=n.length?n.map(function(pair){
    var r=pair[0],o=pair[1];
    var idle=r.status==="not started"||/not started/i.test(r.msg||"");
    var act=idle?'<button type="button" class="mini" data-kc="start" data-i="'+o+'">Start</button>':'<button type="button" class="mini" data-kc="fix" data-i="'+o+'">Fix</button>';
    var key="c"+o;
    var on=(window.__kcSel===key||String(window.__kcSel||"").indexOf(key+".")===0)?" kcsel":"";
    var items=r.items?'<details><summary>'+r.items.length+"</summary>"+r.items.map(function(a,l){return'<a data-c="'+o+'" data-j="'+l+'">'+a.text+"</a>"}).join("")+"</details>":"";
    return'<div class="chk '+r.lvl+on+'" data-k="'+key+'"><button type="button" class="kcrow" data-kc="row" data-i="'+o+'"><b>'+oe(r.rule||"")+"</b> "+(e[r.lvl]||"")+" "+r.msg+'</button><div class="muted small">'+oe(r.why||"")+"</div>"+items+'<div class="pbtns"><button type="button" class="mini" data-kc="show" data-i="'+o+'">Show</button><button type="button" class="mini" data-open="'+o+'">Open step</button><button type="button" class="mini" data-dis="'+o+'">Dismiss</button>'+act+'</div></div>';
  }).join(""):'<div class="muted small">No findings in the current scope.</div>';
  var size=jobs.length?'<div class="chk warn'+(window.__kcSel==="size-up"?" kcsel":"")+'" data-k="size-up"><button type="button" class="kcrow" data-kc="showsize"><b>SIZE-UP</b> Resize '+jobs.length+" upstream segment"+(jobs.length===1?"":"s")+'</button><div class="muted small">Upstream of the edit. Not applied.</div><div class="pbtns"><button type="button" class="mini" data-kc="showsize">Show</button><button type="button" class="mini" data-kc="sizeup">Fix</button></div></div>':"";
  var clean='<div class="pbtns"><button type="button" class="mini" id="kcclean">Clean up joints</button></div>';
  box.innerHTML=head+filt+rows+size+clean;
  var s=box.querySelector("#phfoff");s&&(s.onclick=function(ev){ev.preventDefault();Pr="";Jl()});
  function openCheck(o,item){
    var f=Wi[o];if(!f)return;
    var it=item||(f.items&&f.items[0]);
    kcOpenFinding({key:item?"c"+o+"."+((f.items||[]).indexOf(item)):"c"+o,step:f.step,rule:f.rule,msg:f.msg,why:f.why,items:it?[it]:f.items,storey:it&&(it.storey||it.st),x:it&&it.x,y:it&&it.y,sel:it&&it.sel?{type:Q().segs[it.sel]?"seg":"node",id:it.sel}:null});
  }
  box.querySelectorAll("[data-kc=row],[data-kc=show]").forEach(function(b){b.onclick=function(ev){ev.preventDefault();ev.stopPropagation();openCheck(+b.dataset.i)}});
  box.querySelectorAll("a[data-c]").forEach(function(r){r.onclick=function(ev){ev.preventDefault();var f=Wi[r.dataset.c];var o=f&&f.items&&f.items[r.dataset.j];if(!o)return;openCheck(+r.dataset.c,o)}});
  box.querySelectorAll("[data-open]").forEach(function(b){b.onclick=function(ev){ev.preventDefault();ev.stopPropagation();p05eOpenFinding(Wi[b.dataset.open])}});
  box.querySelectorAll("[data-dis]").forEach(function(b){b.onclick=function(ev){ev.preventDefault();ev.stopPropagation();p05eDismiss(Wi[b.dataset.dis])}});
  box.querySelectorAll("[data-kc=fix]").forEach(function(b){b.onclick=function(ev){ev.preventDefault();ev.stopPropagation();var f=Wi[+b.dataset.i];if(!f){try{me("No finding to fix.")}catch(e){}return}var rule=String(f.rule||"")+" "+String(f.msg||"");var it=f.items&&f.items.filter(function(a){return a&&a.sel&&Q().segs[a.sel]})[0];try{if(/VEL|SIZE|DUCT/.test(rule)&&window.__kcApplyResize&&window.__kcPendingResize&&__kcPendingResize().length){__kcApplyResize();me("Upstream size applied.");return}if(f.rule==="AIR-004"){var nfix=0;Ne(function(){(f.items||[]).forEach(function(it){if(!it)return;var room=typeof kcRoomByKey==="function"?kcRoomByKey(it.key):null;if(!room)return;var st=it.st||it.storey||G;var req=0;try{req=Math.round(+Et(st,room,z()).qSup||0)}catch(e){}if(!(req>0))return;var bag=ce.storeys[st];if(!bag||!bag.nodes)return;var terms=[];for(var id in bag.nodes){var nd=bag.nodes[id];if(nd&&nd.kind==="terminal"&&(!nd.sys||nd.sys==="SUP")&&(nd.roomId===room.id||String(nd.roomNo)===String(room.no)))terms.push(nd)}if(!terms.length){if(room.c){var nid=ni("N");bag.nodes[nid]={id:nid,kind:"terminal",x:+(+room.c[0]).toFixed(3),y:+(+room.c[1]).toFixed(3),sys:"SUP",roomId:room.id,roomNo:room.no,area:room.area,flowOverride:req,auto:1};nfix++}return}var each=Math.floor(req/terms.length),rem=req-each*terms.length;terms.forEach(function(nd,i){nd.flowOverride=each+(i===terms.length-1?rem:0)});nfix++})});try{Be()}catch(e){}me(nfix?"Supply set to the room requirement.":"No room to fix.");return}if(f.rule==="AHU-CONN"){var shafts=(z().shafts||[]).filter(function(s){return s&&s.status!=="ignored"&&s.ahuId});if(!shafts.length){me("No shaft is linked to an AHU. Link a shaft, then connect.");return}var syses=(f.items||[]).map(function(it){return String(it&&it.text||"")});var linked=0;Ne(function(){shafts.forEach(function(sh){var a=(z().ahus||[]).find(function(x){return x.id===sh.ahuId});if(f.st&&a&&a.storey&&a.storey!==f.st)return;syses.forEach(function(sys){if(sys!=="SUP"&&sys!=="ETA"&&sys!=="ODA"&&sys!=="EHA")return;var riser=null;for(var id in (ce.risers||{})){var r=ce.risers[id];if(r&&r.shaftId===sh.id&&r.sys===sys){riser=r;break}}if(!riser&&(sys==="SUP"||sys==="ETA")&&typeof rsMakeRiser==="function")riser=rsMakeRiser(sh,sys,a,null);if(riser&&typeof rsLinkAhu==="function"){try{rsLinkAhu(riser);linked++}catch(e){}}})})});try{Be()}catch(e){}me(linked?"AHU connected to the shaft.":"No shaft is linked. Link a shaft to this AHU first.");return}if(/TERM|CONN|NET|AHU|ROOM|not connected|terminal|unassigned/i.test(rule)){if(typeof rsHookTerms==="function"){rsHookTerms("SUP");rsHookTerms("ETA")}if(typeof P3==="function")P3();try{Be()}catch(e){}me("Connected loose terminals and assigned rooms that still need an AHU.");return}if(it){me("Re-routing "+it.sel+"…");rrFixStart(G,it.sel);return}me("No automatic fix for "+(f.rule||"this finding")+". Open the step and edit it by hand.")}catch(e){try{me("Fix failed.")}catch(e2){}}}});
  box.querySelectorAll("[data-kc=start]").forEach(function(b){b.onclick=function(ev){ev.preventDefault();ev.stopPropagation();var f=Wi[+b.dataset.i];var rule=f&&f.rule||"";try{if(f&&typeof p05eOpenFinding==="function")p05eOpenFinding(f)}catch(e){}if(/FIRE|HYG|DUCT|SIZE|VEL/.test(rule)){try{Vt("duct")}catch(e){}me("Draw the duct. The check runs once a network exists.")}else if(/RISER|SHAFT/.test(rule)){try{Vt("riser")}catch(e){}me("Draw the riser in the shaft.")}else if(/MAIN|AHU/.test(rule)){try{Vt("mtrunk")}catch(e){}me("Main line: click the AHU connector, then the shaft.")}else{try{Vt("duct")}catch(e){}me("Start the missing step.")}}});
  box.querySelectorAll("[data-kc=showsize]").forEach(function(b){b.onclick=function(ev){ev.preventDefault();var j=jobs[0];if(!j)return;window.__kcSel="size-up";if(j.st&&j.st!==G){try{Yt(j.st)}catch(e){}}ve={type:"seg",id:j.id};try{var sg=ce.storeys[j.st].segs[j.id],na=ce.storeys[j.st].nodes[sg.a],nb=ce.storeys[j.st].nodes[sg.b];fr((na.x+nb.x)/2,(na.y+nb.y)/2)}catch(e){}try{if(window.__wheel)window.__wheel.show("props")}catch(e){}try{Be()}catch(e){}}});
  box.querySelectorAll("[data-kc=sizeup]").forEach(function(b){b.onclick=function(ev){ev.preventDefault();ev.stopPropagation();if(window.__kcPreviewResize)window.__kcPreviewResize()}});
  var cleanBtn=box.querySelector("#kcclean");cleanBtn&&(cleanBtn.onclick=function(ev){ev.preventDefault();if(window.__kcJointPreview)window.__kcJointPreview()});
  var count=Pe("#checks .count");if(count)count.textContent=(bad+warn)?String(bad+warn):"—";
  try{window.__kcPaintMarks&&window.__kcPaintMarks()}catch(err){}
};
window.__kcPaintMarks=function(){
  var layer=document.getElementById("kcmarks");
  if(!layer){layer=document.createElement("div");layer.id="kcmarks";document.body.appendChild(layer)}
  var dots=[];
  for(var o=0;o<Wi.length;o++){
    var r=Wi[o];
    if(!r||(r.lvl!=="bad"&&r.lvl!=="warn")||!r.items)continue;
    for(var l=0;l<r.items.length&&dots.length<80;l++){
      var a=r.items[l];
      if(a&&a.x!=null&&a.y!=null&&isFinite(+a.x)&&isFinite(+a.y)){
        var st=a.storey||a.st;
        if(st&&st!==G)continue;
        dots.push({x:+a.x,y:+a.y,lvl:r.lvl,i:o,j:l});
      }
    }
  }
  layer.innerHTML=dots.map(function(d){return'<button type="button" class="kcdot '+d.lvl+'" data-i="'+d.i+'" data-j="'+d.j+'" data-x="'+d.x+'" data-y="'+d.y+'"></button>'}).join("");
  if(!layer._kc){
    layer._kc=1;
    layer.addEventListener("click",function(ev){
      var b=ev.target.closest&&ev.target.closest(".kcdot");
      if(!b)return;
      ev.preventDefault();ev.stopPropagation();
      var f=Wi[+b.dataset.i],a=f&&f.items&&f.items[+b.dataset.j];
      if(!f)return;
      kcOpenFinding({key:"c"+b.dataset.i+"."+b.dataset.j,step:f.step,rule:f.rule,msg:f.msg,why:f.why,items:a?[a]:f.items,x:a&&a.x,y:a&&a.y,sel:a&&a.sel?{type:Q().segs[a.sel]?"seg":"node",id:a.sel}:null});
      if(window.__kcOpenFindings)window.__kcOpenFindings();
    });
  }
};
window.__kcRenderChecks=function(){try{Wi=xI()}catch(e){}try{Jl()}catch(e){}};
try{window.__kcRenderChecks()}catch(e){}
TO=(function(orig){return function(){
  var n=orig();
  ["noAir","noAhu","unconn","err"].forEach(function(k){if(n[k])n[k]=n[k].filter(function(id){return!p05eQuietKey(id)})});
  return n;
}})(TO);
if(typeof Et==="function")Et=(function(orig){return function(st,room,n){try{if(roomQuiet(st,room))return{qSup:0,qEta:0,override:false,spec:true,overflow:0,ovSup:0,ovEta:0}}catch(e){}return orig(st,room,n)}})(Et);
if(typeof airSkip==="function")airSkip=(function(orig){return function(st,room){try{if(roomQuiet(st,room))return true}catch(e){}return orig(st,room)}})(airSkip);
if(typeof rsNeed==="function")rsNeed=(function(orig){return function(r,sys){try{if(roomQuiet(G,r))return 0}catch(e){}return orig(r,sys)}})(rsNeed);
if(typeof cr==="function")cr=(function(orig){return function(){var r=orig.apply(this,arguments);try{airGen++;airCache=null}catch(e){}return r}})(cr);
Cv=function(){
  var on=airFillOn(),e=null;try{e=z()}catch(err){return}
  window.__tintRooms=Cv;
  for(var n=0;n<zr.length;n++){
    var s=zr[n],i=s.userData&&s.userData.room;if(!i||!s.material)continue;
    var inScope=!window.__scopeRoom||window.__scopeRoom(G,i);
    s.userData._scopeBase=1;
    if(!inScope){s.material.color.setHex(ur.none);s.material.transparent=true;s.material.opacity=.25;s.material.depthWrite=false;continue}
    if(!on||roomQuiet(G,i)){s.material.color.setHex(typeof cdRoomHex==="function"?cdRoomHex(i,ur.none):ur.none);s.material.transparent=false;s.material.opacity=1;s.material.depthWrite=true;continue}
    var o={qSup:0,qEta:0};try{o=Et(G,i,e)}catch(err){}
    var l=!o.qSup&&!o.qEta?ur.none:o.qSup?ur.supply:ur.extract;
    s.material.color.setHex(typeof cdRoomHex==="function"?cdRoomHex(i,l):l);
    var air=l!==ur.none;
    s.material.transparent=air;s.material.opacity=air?.42:1;s.material.depthWrite=!air;
  }
  try{var cb=document.getElementById("airfill-cb");if(cb)cb.checked=on}catch(err){}
};
window.__tintRooms=Cv;
kI=function(){
  p05eSyncAliases();
  var box=Pe("#settings .body");
  if(!box)return;
  var c=z(),sz=c.rules&&c.rules.sz||{},aq=c.airQuantities&&c.airQuantities.rules||{};
  var stg=ce.settings||{};
  function zv(key,fb){if(sz[key]!=null&&sz[key]!=="")return sz[key];if(stg[key]!=null)return stg[key];return fb}
  var rows=[["rMax","Max. pressure gradient","Pa/m",.1,sz.rMax!=null?sz.rMax:stg.rmax],["airTempSup","Air temperature supply (ZUL)","\u00B0C",.5,zv("airTempSup",20)],["airTempEta","Air temperature extract (ABL)","\u00B0C",.5,zv("airTempEta",20)],["altitudeM","Site altitude","m",10,zv("altitudeM",0)],["roundMaxMm","Round up to","DN",1,sz.roundMaxMm!=null?sz.roundMaxMm:stg.roundMaxMm||315]];
  box.innerHTML=rows.map(function(r){return'<label class="pin">'+r[1]+' <span><input data-k="'+r[0]+'" type="number" step="'+r[3]+'" value="'+(r[4]==null?"":r[4])+'"> '+r[2]+"</span></label>"}).join("")+'<div class="muted small">Round up to this DN (100\u2013630). Larger ducts are close to square, 50 mm steps. A flat duct (up to 4:1) is only a proposal when a max void is set. Air density follows these temperatures and the altitude. Fitting losses (\u03B6) come from per-fitting tables: bends by radius and angle, tees by flow ratio, transitions by area change. A change recalculates \u0394p.</div><div class="pbtns"><button type="button" class="mini" id="set-rules">Open project rules</button></div>';
  box.querySelectorAll("input,select").forEach(function(n){n.onchange=function(){if(n.value==="")return;var s=+n.value;if(!(s>=0))return;Ne(function(){var rules=xn();rules.sz=rules.sz||{};var bag=z().airQuantities.rules;if(n.dataset.k==="officeSpecific")bag.officeSpecific=s;else rules.sz[n.dataset.k]=s;p05eSyncAliases()})}});
  var b=document.getElementById("set-rules");if(b)b.onclick=function(){try{Vo(true,"checks")}catch(e){}};
};
Be=(function(orig){return function(t){p05eSyncAliases();return orig.call(this,t)}})(Be);
Id=(function(orig){return function(){var r=orig.apply(this,arguments);try{var b=document.getElementById("aq-rules");if(b)b.onclick=function(){try{Vo(true,"air")}catch(e){}};var cb=document.getElementById("airfill-cb");if(cb)cb.checked=airFillOn()}catch(e){}return r}})(Id);
try{
  var leg=document.getElementById("legend");
  if(leg&&!document.getElementById("airfill")){
    var lab=document.createElement("label");
    lab.id="airfill";lab.style.cssText="margin-left:8px;cursor:pointer;font-size:12px";
    lab.innerHTML='<input type="checkbox" id="airfill-cb"> Room air fill';
    leg.appendChild(lab);
    lab.querySelector("input").onchange=function(){if(window.__kcSetTint)window.__kcSetTint(this.checked);else{window.__airFill=this.checked;window.__needDraw=1;try{Be()}catch(e){}}};
  }
}catch(e){}
try{if(z&&z().findings)delete z().findings}catch(e){}
var __kcDrawMem=null;
window.__kcFill=window.__kcFill||{};
window.__kcSysPick=0;
window.__kcDrawDone=0;
window.__kcVelFor=function(kind){
  var k=String(kind||"").toLowerCase();
  var id="VEL-002";
  if(k==="main"||k==="ahu-shaft"||k==="ahu")id="VEL-001";
  else if(k==="branch"||k==="terminal"||k==="flex")id="VEL-003";
  var v=4;
  try{var n=na(z(),id,"v_max_ms");if(n>0)v=+n}catch(e){}
  if(!(v>0))v=id==="VEL-001"?6:id==="VEL-003"?2.5:4;
  return v;
};
window.__kcDutyOf=function(seg,nodes){
  if(!seg)return "dist";
  if(seg.flex)return "flex";
  nodes=nodes||(function(){try{return typeof Q==="function"?Q().nodes:null}catch(e){return null}})();
  var A=nodes&&nodes[seg.a],B=nodes&&nodes[seg.b];
  if((A&&A.kind==="terminal")||(B&&B.kind==="terminal"))return "terminal";
  if((A&&(A.kind==="riser"||A.kind==="source"))||(B&&(B.kind==="riser"||B.kind==="source"))||seg.level==="main"||seg.kind==="ahu-shaft"||seg.duty==="main")return "main";
  return "dist";
};
window.__kcVelLimit=function(seg){
  if(!seg)return window.__kcVelFor("dist");
  var d=window.__kcDutyOf(seg);
  return window.__kcVelFor(d||"dist");
};
window.__kcRiserOther=function(node,net){
  if(!node||!node.riserId||typeof riserLocalQ!=="function")return 0;
  var nodes=net&&net.nodes||{};
  var src=null;
  for(var id in nodes){var n=nodes[id];if(n&&n.kind==="source"&&n.ahuId){src=n;break}}
  if(!src)return 0;
  if(Math.hypot((src.x||0)-(node.x||0),(src.y||0)-(node.y||0))<=1.2)return 0;
  var home=null,here=null;
  try{var ahu=(z().ahus||[]).find(function(a){return a.id===src.ahuId});home=ahu&&ahu.storey}catch(e){}
  for(var st0 in (ce.storeys||{})){var bag0=ce.storeys[st0];if(bag0&&bag0.nodes===nodes){here=st0;break}}
  if(!home||here!==home)return 0;
  var q=0;
  for(var st in (ce.storeys||{})){
    var bag=ce.storeys[st];
    if(!bag||bag.nodes===nodes)continue;
    q+=riserLocalQ(st,node.riserId);
  }
  return Math.round(q);
};
try{sO=(sO||[]).filter(function(r){return r[0]!=="vStorey"&&r[0]!=="vMax"&&r[0]!=="vmax"})}catch(e){}
Cu=function(t){
  var k=window.__kcDutyOf?window.__kcDutyOf(t):"dist";
  if(k==="dist"&&t&&(t.branch||t.level==="branch"))k="terminal";
  return window.__kcVelFor(k);
};
gd=(function(orig){return function(q,e){
  var duty=e&&e._duty||"dist";
  var v=window.__kcVelFor(duty);
  return orig(q,Object.assign({},e||{},{vmax:v,_duty:duty}));
}})(gd);
kC=(function(orig){return function(q,seg,n){
  var duty=window.__kcDutyOf?window.__kcDutyOf(seg):(seg&&seg.flex?"flex":(seg&&seg.duty)||"dist");
  var v=window.__kcVelFor(duty);
  return orig(q,seg,Object.assign({},n||{},{vmax:v,_duty:duty}));
}})(kC);
window.__ahuConnXY=function(id,sys){
  var ahu=null;
  try{ahu=(z().ahus||[]).find(function(a){return a.id===id})}catch(e){ahu=null}
  if(!ahu)return null;
  var map=null;
  try{map=lS(ahu)}catch(e){map=null}
  var c=map&&map[sys];
  if(!c)return null;
  return {x:+c.x,y:+c.y,z:c.z,sys:sys,lbl:c.lbl,side:c.side};
};
rp=function(t){
  var e=[];
  for(var n of (t.shafts||[])){
    if(!n||n.status==="ignored"||!n.ahuId)continue;
    var s=(t.ahus||[]).find(function(i){return i.id===n.ahuId});
    if(!s)continue;
    var systems=kcSystemsOf(n,s).filter(function(sys){return sys==="SUP"||sys==="ETA"});
    if(!systems.length)continue;
    var sp=shaftAt(n,s.storey);
    for(var si=0;si<systems.length;si++){
      var sys=systems[si];
      var xy=null;
      try{xy=lS(s)[sys]}catch(err){xy=null}
      var x0=xy?xy.x:s.x,y0=xy?xy.y:s.y;
      var i=[[x0,y0],[sp.x,y0],[sp.x,sp.y]].map(function(r){return [+r[0].toFixed(2),+r[1].toFixed(2)]});
      try{if(typeof bd==="function")i=bd(i,s.storey,t)}catch(err){}
      e.push({id:"T-"+s.id+"-"+n.id+"-"+sys,kind:"ahu-shaft",storey:s.storey,ahuId:s.id,shaftId:n.id,sys:sys,pts:i,status:"suggested",origin:"jarvis"});
    }
  }
  return e;
};
Wa=(function(orig){return function(){var r=orig.apply(this,arguments);try{kcAhuConns()}catch(e){}return r}})(Wa);
Ow=(function(orig){return function(t){
  var first=!Jt;
  var hit=null;
  if(first){
    kcDropStale();
    try{var mv=Mv(t);hit=mv&&mv.tg}catch(e){}
  }
  var r=orig(t);
  if(first&&Jt){
    var picked=window.__kcSysPick&&window.__kcSysPick>(window.__kcDrawDone||0);
    if(!picked){
      var mem=kcInherit(hit);
      if(mem&&mem.sys){__kcDrawMem=mem;try{Vn=mem.sys}catch(e){}try{me(kcContToast(mem))}catch(e){}}
      else __kcDrawMem=null;
    }else __kcDrawMem={sys:Vn,picked:1};
  }
  return r;
}})(Ow);
Lr=(function(orig){return function(a,b){
  var id=orig(a,b);
  var seg=id&&Q().segs[id];
  if(seg&&__kcDrawMem){
    if(!seg.sys&&__kcDrawMem.sys)seg.sys=__kcDrawMem.sys;
    if(!__kcDrawMem.picked){
      if(__kcDrawMem.shape&&!seg.shape)seg.shape=__kcDrawMem.shape;
      if(__kcDrawMem.dMm&&!seg.dMm)seg.dMm=__kcDrawMem.dMm;
      if(__kcDrawMem.hMm&&!seg.hMm)seg.hMm=__kcDrawMem.hMm;
      if(__kcDrawMem.wMm&&!seg.wMm)seg.wMm=__kcDrawMem.wMm;
      if(__kcDrawMem.duty&&!seg.duty)seg.duty=__kcDrawMem.duty;
    }
  }
  if(seg&&!seg.origin)seg.origin="engineer";
  return id;
}})(Lr);
Na=(function(orig){return function(){__kcDrawMem=null;window.__kcDrawDone=Date.now();return orig()}})(Na);
vh=(function(orig){return function(t,e,n){
  if(!pt)kcDropStale();
  return orig(t,e,n);
}})(vh);
function offerMateMain(tr){
  if(!tr||tr.kind!=="ahu-shaft"||!tr.shaftId||!tr.ahuId)return;
  var sys=tr.sys||"SUP";
  if(sys!=="SUP")return;
  var cons=z();
  var trunks=cons.trunks||(cons.trunks=[]);
  var eta=trunks.filter(function(t){return t&&t.sys==="ETA"&&t.shaftId===tr.shaftId&&t.ahuId===tr.ahuId&&t.status!=="ignored"});
  if(eta.some(function(t){return t.status!=="suggested"}))return;
  if(eta.length){try{me("Matching extract main is already on the main-line list. Confirm it to place the ABL line.")}catch(e0){}return}
  var ahu=(cons.ahus||[]).find(function(a){return a.id===tr.ahuId});
  if(ahu&&ahu.type==="SUP")return;
  var sh=(cons.shafts||[]).find(function(s){return s.id===tr.shaftId});
  var pts=(tr.pts||[]).map(function(p){return [+p[0],+p[1]]});
  if(pts.length<2)return;
  try{
    var xy=window.__ahuConnXY&&__ahuConnXY(tr.ahuId,"ETA");
    if(xy)pts[0]=[+xy.x.toFixed(2),+xy.y.toFixed(2)];
  }catch(e){}
  try{
    if(sh&&typeof rsPlanPoint==="function"){
      var slot=rsPlanPoint(sh,"ETA");
      if(slot)pts[pts.length-1]=[+slot.x.toFixed(2),+slot.y.toFixed(2)];
    }
  }catch(e2){}
  trunks.push({id:"T-"+tr.ahuId+"-"+tr.shaftId+"-ETA",kind:"ahu-shaft",storey:tr.storey||G,ahuId:tr.ahuId,shaftId:tr.shaftId,sys:"ETA",pts:pts,status:"suggested",origin:"offer",gewerk:"ventilation"});
  try{me("Matching extract main suggested. Confirm it on the main-line list to place the ABL line.")}catch(e3){}
}
window.offerMateMain=offerMateMain;
$o=(function(orig){return function(){
  try{
    if(typeof pt!=="undefined"&&pt&&pt.ahuId&&pt.pts&&pt.pts.length>=2&&ao==="main"&&typeof I$==="function"){
      var ahu=(z().ahus||[]).find(function(a){return a.id===pt.ahuId});
      if(ahu){var trimmed=I$(pt.pts.map(function(p){return p.slice()}),ahu);if(trimmed&&trimmed.length>=2)pt.pts=trimmed}
    }
  }catch(e){}
  var n0=0;try{n0=(z().trunks||[]).length}catch(e){}
  var r=orig();
  try{
    var trunks=z().trunks||[];
    if(trunks.length>n0){
      var tr=trunks[trunks.length-1];
      if(tr){tr.status="confirmed";if(!tr.origin)tr.origin="engineer";if(!tr.gewerk)tr.gewerk="ventilation"}
      try{me("Main line saved")}catch(e){}
      try{offerMateMain(tr)}catch(e2){}
    }
  }catch(e){}
  return r;
}})($o);
addEventListener("keydown",function(e){if(e.key==="1"||e.key==="2")window.__kcSysPick=Date.now()},true);
document.addEventListener("click",function(e){var b=e.target&&e.target.closest&&e.target.closest("[data-s]");if(b)window.__kcSysPick=Date.now()},true);
addEventListener("dblclick",function(ev){
  if(typeof Jt!=="undefined"&&Jt){ev.preventDefault();try{ductFinish(typeof ks!=="undefined"&&ks?Nt(ks,Xt()):null)}catch(e){}}
  else if(typeof pt!=="undefined"&&pt){ev.preventDefault();try{trunkFinish(typeof ks!=="undefined"&&ks?Nt(ks,Xt()):null)}catch(e){}}
},true);
window.__kcOppose=function(st,opts){
  opts=opts||{};
  var rec=$e[st];
  if(!rec||!rec.data)return {moved:0};
  var rooms=rec.data.rooms||[];
  var bag=ce.storeys&&ce.storeys[st];
  if(!bag)return {moved:0};
  var nodes=bag.nodes||{},segs=bag.segs||{};
  var allow=null;
  if(opts.rooms){
    allow={};
    if(opts.rooms instanceof Set)opts.rooms.forEach(function(n){allow[n]=1});
    else if(Array.isArray(opts.rooms))opts.rooms.forEach(function(n){allow[n]=1});
  }
  var doors=(rec.data.doors)||(rec.data.block&&rec.data.block.doors)||[];
  var cxB=0,cyB=0,nB=0;
  for(var i=0;i<rooms.length;i++){if(rooms[i].c){cxB+=rooms[i].c[0];cyB+=rooms[i].c[1];nB++}}
  if(nB){cxB/=nB;cyB/=nB}
  var plan=[];
  for(var ri=0;ri<rooms.length;ri++){
    var room=rooms[ri];
    if(allow&&!allow[room.no]&&!allow[room.id])continue;
    var terms=[];
    for(var id in nodes){
      var nd=nodes[id];
      if(!nd||nd.kind!=="terminal")continue;
      if(nd.roomId!==room.id&&nd.roomNo!==room.no)continue;
      if(nd.pinned||nd.pin||nd.role)continue;
      if(nd.auto!==true&&opts.all!==true)continue;
      if(!nd.auto&&opts.all!==true)continue;
      terms.push(nd);
    }
    var sup=terms.filter(function(n){return n.sys==="SUP"});
    var eta=terms.filter(function(n){return n.sys==="ETA"});
    if(!sup.length||!eta.length)continue;
    var pts=room.pts||[];
    if(pts.length<3)continue;
    var minx=Infinity,maxx=-Infinity,miny=Infinity,maxy=-Infinity;
    for(var p=0;p<pts.length;p++){minx=Math.min(minx,pts[p][0]);maxx=Math.max(maxx,pts[p][0]);miny=Math.min(miny,pts[p][1]);maxy=Math.max(maxy,pts[p][1])}
    var longX=(maxx-minx)>=(maxy-miny);
    var W=longX?(maxy-miny):(maxx-minx);
    var off=W<1.2?Math.max(0.15,W/2-0.45):Math.max(0.5,W/4);
    if(off>W/2-0.2)off=Math.max(0.15,W/2-0.2);
    var rcx=(minx+maxx)/2,rcy=(miny+maxy)/2;
    var door=null,bestD=1e9;
    for(var d=0;d<doors.length;d++){
      var dr=doors[d];
      if(!dr||dr.ext)continue;
      var rs=dr.rooms||[];
      if(rs.indexOf(String(room.no))<0&&rs.indexOf(room.no)<0&&rs.indexOf(String(room.id))<0)continue;
      var dd=Math.hypot((dr.x||0)-rcx,(dr.y||0)-rcy);
      if(dd<bestD){bestD=dd;door=dr}
    }
    var aim=door?{x:door.x,y:door.y}:{x:cxB,y:cyB};
    var etaPos,supPos;
    if(longX){etaPos=aim.y>=rcy?maxy-off:miny+off;supPos=aim.y>=rcy?miny+off:maxy-off}
    else{etaPos=aim.x>=rcx?maxx-off:minx+off;supPos=aim.x>=rcx?minx+off:maxx-off}
    function place(list,side){
      var n=list.length,len=longX?(maxx-minx):(maxy-miny),c=longX?rcx:rcy;
      var span=Math.max(0.3,len-0.9);
      for(var k=0;k<n;k++){
        var t=n===1?0.5:k/(n-1);
        var along=c-span/2+span*t;
        var x=longX?along:side,y=longX?side:along;
        var q=kcPullIn(x,y,pts,rcx,rcy);
        plan.push({id:list[k].id,x:+q.x.toFixed(3),y:+q.y.toFixed(3),longX:longX,pts:pts,cx:rcx,cy:rcy});
      }
    }
    place(eta,etaPos);place(sup,supPos);
  }
  if(opts.dry)return {moved:plan.length,plan:plan};
  if(!plan.length)return {moved:0};
  Ne(function(){
    for(var i=0;i<plan.length;i++){
      var job=plan[i];
      var node=nodes[job.id];
      if(!node)continue;
      node.x=job.x;node.y=job.y;
      var segId=null;
      for(var sid in segs){var sg=segs[sid];if(sg&&(sg.a===job.id||sg.b===job.id)){segId=sid;break}}
      if(!segId)continue;
      var sg=segs[segId];
      var otherId=sg.a===job.id?sg.b:sg.a;
      var other=nodes[otherId];
      if(!other)continue;
      var ex=job.longX?job.x:other.x,ey=job.longX?other.y:job.y;
      var q=kcPullIn(ex,ey,job.pts,job.cx,job.cy);
      if(Math.hypot(q.x-job.x,q.y-job.y)<0.05||Math.hypot(q.x-other.x,q.y-other.y)<0.05)continue;
      var jid=ni("N");
      nodes[jid]={id:jid,kind:"joint",gewerk:"ventilation",x:+q.x.toFixed(3),y:+q.y.toFixed(3),sys:node.sys};
      var nid=ni("S");
      var copy={};
      for(var k in sg)copy[k]=sg[k];
      copy.id=nid;copy.a=jid;copy.b=job.id;copy.origin=copy.origin||"engineer";
      if(sg.a===job.id)sg.a=jid;else sg.b=jid;
      segs[nid]=copy;
    }
  });
  try{Be()}catch(e){}
  return {moved:plan.length};
};
Ou=(function(orig){return function(t,e){
  var r=orig.apply(this,arguments);
  try{window.__kcOppose(G,{rooms:e&&e.rooms,all:!(e&&e.rooms)})}catch(err){}
  return r;
}})(Ou);
window.__kcSetSegSize=function(st,id,w,h){
  Ne(function(){
    var seg=ce.storeys[st]&&ce.storeys[st].segs[id];
    if(!seg)return;
    function dim(v){v=v===""||v==null?0:+v;return v>0?Math.round(v/50)*50||50:0}
    var ww=dim(w),hh=dim(h);
    if(ww)seg.wMm=ww;else delete seg.wMm;
    if(hh){if(seg.shape!=="round")seg.hMm=hh}else delete seg.hMm;
    if(seg.wMm||seg.hMm||seg.dMm)seg.sizeLock=1;else delete seg.sizeLock;
  });
  try{Be()}catch(e){}
};
Bp=(function(orig){return function(){
  var r=orig.apply(this,arguments);
  try{
    var el=Pe("#props");
    document.body.classList.toggle("propson",!!(el&&el.style.display==="block"));
    if(!el)return r;
    var old=el.querySelector("#kc-szlock");
    if(old)old.remove();
    if(!ve||ve.type!=="seg")return r;
    var seg=Q().segs[ve.id];
    if(!seg||!seg.sizeLock)return r;
    var d=document.createElement("div");
    d.id="kc-szlock";d.className="muted small";
    d.innerHTML='Size: manual override (kept by sizing) <a href="#" id="kc-szrst">reset</a>';
    el.appendChild(d);
    d.querySelector("#kc-szrst").onclick=function(ev){
      ev.preventDefault();
      Ne(function(){delete seg.sizeLock;delete seg.wMm;delete seg.hMm});
      try{Be()}catch(e){}
    };
  }catch(e){}
  return r;
}})(Bp);
window.__ovfExplicit=function(st,room){
  /* An explicit user decision (room spec, flow override, own method) beats the name heuristic. */
  try{
    var n=z(),key=dt(st,room),aq=n.airQuantities||{},sp=aq.roomSpecs&&aq.roomSpecs[key],ov=aq.overrides&&aq.overrides[key],r=n.rules||{};
    if(sp&&(sp.basis||(sp.sys&&sp.sys!=="auto")))return true;
    if(ov&&(ov.qSup!=null||ov.qEta!=null))return true;
    if(r.roomMethod&&r.roomMethod[key])return true;
  }catch(e){}
  return false;
};
window.__isFoyerHall=function(st,room){
  /* Entrance hall / foyer: a corridor-type room (VF, "Flur ...") that is really a public space (Eingang, Foyer, Empfang, Lobby, Halle) and big enough to need its own air. */
  try{
    if(!room||!isCircRoom(room)||(+room.area||0)<20)return false;
    if(!/eingang|foyer|empfang|lobby|vorhalle|\bhalle\b|atrium/i.test(room.name||""))return false;
    var d=dc(st,room,z()),id=d&&d.cat&&String(d.cat.id||"").toLowerCase();
    return !!id&&!/circ|verkehr|flur|transfer/.test(id);
  }catch(e){return false}
};
window.__ovfOnly=function(st,room){
  if(!room||kcBlocked(st,room))return false;
  if(window.__ovfExplicit(st,room))return false;
  try{var rc=z().rules&&z().rules.roomCat&&z().rules.roomCat[dt(st,room)];if(rc)return /circ|verkehr|flur|transfer/i.test(String(rc))}catch(e){}
  if(window.__isFoyerHall(st,room))return false;
  if(typeof isCircRoom==="function"&&isCircRoom(room))return true;
  try{
    var d=dc(st,room,z());
    var id=d&&d.cat&&String(d.cat.id||"").toLowerCase();
    if(id==="circulation"||id==="circ"||/verkehr|flur/.test(id||""))return true;
  }catch(e){}
  return false;
};
roomQuiet=(function(orig){return function(st,room){
  try{if(kcQuietExtra(st,room))return true}catch(e){}
  return orig(st,room);
}})(roomQuiet);
window.kcCatFlow=kcCatFlow;
etBase=(function(orig){return function(st,room,n){
  try{if(window.__ovfOnly(st,room)||kcBlocked(st,room))return {qSup:0,qEta:0,override:false,spec:false}}catch(e){}
  var cat=null;
  try{cat=kcCatFlow(st,room,n)}catch(e){}
  if(cat){
    var key="";try{key=dt(st,room)}catch(e){}
    var o=n&&n.airQuantities&&n.airQuantities.overrides&&n.airQuantities.overrides[key]||{};
    var l=cat.qSup,c=cat.qEta;
    if(o.qSup!=null)l=o.qSup;
    if(o.qEta!=null)c=o.qEta;
    return {qSup:Math.round(+l||0),qEta:Math.round(+c||0),override:o.qSup!=null||o.qEta!=null,spec:false};
  }
  return orig(st,room,n);
}})(etBase);
window.__kcOverflow=function(){
  var n=z();
  var by={},transfers=[],assumed=0;
  var ids=[];
  try{ids=(typeof Fn==="function"?Fn():[]).map(function(s){return s.id})}catch(e){}
  if(!ids.length){for(var id in $e)ids.push(id)}
  for(var i=0;i<ids.length;i++){
    if(window.__scopeStorey&&!window.__scopeStorey(ids[i]))continue;
    var one=kcOverflowStorey(ids[i],n);
    by[ids[i]]=one;
    transfers=transfers.concat(one.transfers||[]);
    assumed+=one.assumed||0;
  }
  window.__kcOv=by;
  return {byStorey:by,transfers:transfers,assumed:assumed};
};
ovMap=function(t){
  if(ovCache&&ovCache._door)return ovCache;
  var pack=window.__kcOverflow();
  var e={_door:1};
  for(var st in pack.byStorey){
    var sh=pack.byStorey[st].share||{};
    for(var k in sh)e[k]=sh[k];
  }
  return ovCache=e,e;
};
ovShareOf=function(t,e,n){
  try{var m=ovMap(n);var k=dt(t,e);return m[k]||{s:0,e:0,m:0}}catch(err){return {s:0,e:0,m:0}}
};
ovNoteHtml=function(){
  var pack;try{pack=window.__kcOverflow()}catch(e){return ""}
  var html="";
  for(var st in pack.byStorey){
    var one=pack.byStorey[st];
    var zones=(one.zones||[]).map(function(z){return oe(st)+" Σsup "+Math.round(z.sup)+" · Σeta "+Math.round(z.eta)+" · balance "+Math.round(z.balance)}).join("<br>");
    var rows=(one.doors||[]).map(function(d){
      return "<tr><td>"+oe(d.id)+"</td><td>"+oe(d.path)+"</td><td>"+d.flow+"</td><td>"+oe(d.how)+(d.assumed?" *":"")+"</td></tr>";
    }).join("");
    html+="<div><b>"+oe(st)+"</b><div class='muted small'>"+(zones||"no zone")+"</div>"+(rows?"<table class='rtab'><tr><th>Door</th><th>Path</th><th>m³/h</th><th></th></tr>"+rows+"</table>":"<div class='muted small'>No door transfer.</div>")+"</div>";
  }
  return "<div class='ovnote'><b>Overflow</b> <small>Supply and extract meet through circulation. * assumed door. Above 30 m³/h: transfer grille, else door gap.</small>"+(html||"<div class='muted small'>No overflow on this project.</div>")+"</div>";
};
window.__kcSetCatRule=function(id,patch){
  Ne(function(){
    var r=z();
    r.rules=r.rules||{};
    r.rules.catRules=r.rules.catRules||{};
    var cur=r.rules.catRules[id]||{};
    var next={};
    for(var k in cur)next[k]=cur[k];
    for(var k in (patch||{}))next[k]=patch[k];
    r.rules.catRules[id]=next;
  });
  try{airGen++;airCache=null;ovCache=null}catch(e){}
  try{Be()}catch(e){}
};
airFindings=function(){
  var rows=[];try{rows=airAllRows()}catch(e){rows=[]}
  window.__airResults=rows;
  var text={
    "AIR-001":"outdoor air below the category requirement",
    "AIR-002":"outdoor air per person below the minimum",
    "AIR-004":"supply terminals below the room's required supply"
  };
  var by={"AIR-001":[],"AIR-002":[],"AIR-004":[]};
  for(var i=0;i<rows.length;i++){
    var row=rows[i];
    if(!row||row.status!=="FAIL"||!by[row.rule])continue;
    if((row.rule==="AIR-001"||row.rule==="AIR-002")){
      var room=null;
      try{
        var parts=String(row.key||"").split("|");
        var rooms=$e[row.st]&&$e[row.st].data&&$e[row.st].data.rooms||[];
        room=rooms.filter(function(r){return String(r.no)===parts.slice(1).join("|")})[0];
      }catch(e){}
      if(room&&!kcPersonArea(row.st,room))continue;
    }
    by[row.rule].push(row);
  }
  var out=[];
  ["AIR-001","AIR-002","AIR-004"].forEach(function(id){
    var list=by[id];
    if(!list.length)return;
    out.push({
      lvl:"bad",rule:id,step:"air-quantities",
      msg:text[id],
      why:text[id],
      items:list.map(function(row){return {text:(row.no||"")+" "+(row.name||"")+" · "+row.act+" / "+row.req+" m³/h",st:row.st,key:row.key,x:row.x,y:row.y}})
    });
  });
  airCache=out;airCacheKey="partb";
  return out;
};
xI=(function(orig){
  var cache={key:"",t:0,list:null};
  return function(){
    var rev=window.__kcXiRev||0;
    var key=rev+"|"+(window.__scopeRev||0)+"|"+kcStoreys().join(",");
    var now=Date.now();
    if(cache.list&&cache.key===key&&now-cache.t<400)return cache.list;
    if(xI._busy)return cache.list||[];
    xI._busy=1;
    var save={G:G,bn:bn,Ur:Ur,ss:ss,mt:mt,hv:hv,Ew:Ew};
    var all=[];
    try{
      var sts=kcStoreys();
      if(!sts.length)sts=[G];
      for(var pi=0;pi<sts.length;pi++){var prec=$e[sts[pi]];try{if(prec&&!prec.data&&typeof Nn==="function")Nn(prec)}catch(e){}}
      for(var i=0;i<sts.length;i++){
        var id=sts[i],rec=$e[id];
        if(!rec)continue;
        if(rec.data&&!rec.roomById)rec.roomById=Object.fromEntries((rec.data.rooms||[]).map(function(r){return [r.id,r]}));
        G=id;bn=rec.data?rec.data.rooms:[];Ur=rec.roomById||{};ss=rec.data?rec.data.walls:[];Ew=rec.wallGrid;hv=rec.data;mt=Us[id]||mt;
        var part=[];
        try{part=orig()||[]}catch(e){part=[]}
        part.forEach(function(f){
          if(!f)return;
          var copy={};for(var k in f)copy[k]=f[k];
          if(/^AIR-/.test(String(copy.rule||""))||/^AIR-/.test(String(copy.msg||"")))return;
          if(/same duct network|Two AHU\/shaft/.test(String(copy.msg||""))){
            copy.rule="NET-SOURCE";
            copy.msg="On the AHU storey the AHU is the source. Risers there are fed outlets, not a second source.";
            copy.why=copy.msg;
          }
          if(!copy.st)copy.st=id;
          if(copy.items)copy.items=copy.items.map(function(it){var c={};for(var k in it)c[k]=it[k];if(!c.st)c.st=id;return c});
          if(/faster than|VEL-CHECK/.test(String(copy.msg||"")+" "+String(copy.rule||""))){
            var calc=Us[id]&&Us[id].segs||{};
            copy.items=(copy.items||[]).filter(function(it){var seg=calc[it.sel];return seg&&seg.capped});
            copy.rule="VEL-CHECK";
            if(!copy.items.length)return;
          }
          if(/cross walls|opening/i.test(String(copy.msg||""))){
            var items=copy.items||[];
            var cols=items.filter(function(it){return /column/i.test(it.text||"")});
            var opens=items.filter(function(it){return !/column/i.test(it.text||"")});
            if(opens.length)all.push({lvl:"info",rule:"WALL-OPENING",st:id,msg:"Wall openings",items:opens,step:"routing"});
            if(cols.length)all.push({lvl:"warn",rule:"WALL-OPENING",st:id,msg:"Column clash",items:cols,step:"routing"});
            return;
          }
          all.push(copy);
        });
      }
    }finally{
      G=save.G;bn=save.bn;Ur=save.Ur;ss=save.ss;mt=save.mt;hv=save.hv;Ew=save.Ew;
      xI._busy=0;
    }
    try{all=all.concat(airFindings()||[])}catch(e){}
    try{all=all.concat(kcExtraFindings())}catch(e){}
    all.forEach(function(f){
      if(f.items)f.items=f.items.filter(function(it){return !kcOutdoorItem(it)});
    });
    all=all.filter(function(f){
      if(f.items&&!f.items.length&&/terminal|AHU-CONN|WALL/.test(String(f.rule||"")+String(f.msg||"")))return false;
      return true;
    });
    var seen={},dedup=[];
    all.forEach(function(f){
      f.rule=f.rule||p05eRule(f);
      var sig=p05eSig(f);
      if(seen[sig])return;
      seen[sig]=1;dedup.push(f);
    });
    var list=[];
    try{list=p05eFilterFindings(dedup)}catch(e){list=dedup}
    cache={key:key,t:Date.now(),list:list};
    return list;
  };
})(xI);
TO=(function(orig){return function(){
  var n=orig();
  ["noAir","noAhu","unconn","err"].forEach(function(k){
    if(!n[k])return;
    n[k]=n[k].filter(function(id){
      var st=String(id).split("|")[0];
      if(window.__scopeStorey&&!window.__scopeStorey(st))return false;
      var room=kcRoomByKey(id);
      if(room&&window.__scopeRoom&&!window.__scopeRoom(st,room))return false;
      if(room&&window.__ovfOnly(st,room))return false;
      return true;
    });
  });
  var sts=kcStoreys();
  n.storeysNoMain=sts.filter(function(st){return !kcHasMain(st)});
  return n;
}})(TO);
wx=(function(orig){return function(){
  var g=orig();
  try{
    var n=g._sc||TO();
    function item(text){
      var lists=[g.b,g.c,g.d,g.e,g.f,g.h];
      for(var i=0;i<lists.length;i++){
        var items=lists[i]&&lists[i].items||[];
        for(var j=0;j<items.length;j++)if(items[j].text===text)return items[j];
      }
      return null;
    }
    var a=item("Rooms without air quantity");if(a)a.n=(n.noAir||[]).length;
    var u=item("Rooms not connected");if(u)u.n=(n.unconn||[]).length;
    var m=item("Storeys without main line");if(m)m.n=(n.storeysNoMain||[]).length;
    var shafts=(z().shafts||[]).filter(function(s){return s&&s.status!=="ignored"});
    var noR=shafts.filter(function(s){return !kcShaftRiser(s)});
    var noA=shafts.filter(function(s){return !s.ahuId});
    var sr=item("Shafts without risers");if(sr)sr.n=noR.length;
    if(g.e&&g.e.items){
      g.e.items=g.e.items.filter(function(it){return it.text!=="Shaft without AHU"});
      if(noA.length)g.e.items.push({text:"Shaft without AHU",n:noA.length,go:{shaft:noA[0]&&noA[0].id}});
    }
  }catch(e){}
  return g;
}})(wx);
p05eItemQuiet=function(it){
  if(!it)return false;
  var key=it.key||"";
  if(!key&&it.sel&&String(it.sel).indexOf("|")>=0)key=it.sel;
  if(key&&String(key).indexOf("|")>=0){
    try{if(p05eQuietKey(key))return true}catch(e){}
  }
  if(it.x==null)return false;
  try{
    for(var id in $e){
      var rooms=$e[id].data&&$e[id].data.rooms||[];
      for(var i=0;i<rooms.length;i++){
        var r=rooms[i];
        if(r.c&&Math.hypot(r.c[0]-it.x,r.c[1]-it.y)<.5&&roomQuiet(id,r))return true;
      }
    }
  }catch(e){}
  return false;
};
p05eKeep=(function(orig){return function(f){
  if(!f)return false;
  if(f.rule==="RULE-OVERRIDE"||/RULE-OVERRIDE/.test(String(f.msg||"")))return false;
  if(f.lvl==="info"&&f.rule==="WALL-OPENING"){try{return typeof p05eRoutingStep==="function"&&p05eRoutingStep()}catch(e){return false}}
  if(/^AIR-00/.test(String(f.rule||""))){
    var step="";try{step=p05eStepKey()}catch(e){}
    var airOn=step==="air-quantities"||step==="ahu"||step==="system-concept"||(typeof p05eRoutingStep==="function"&&p05eRoutingStep());
    if(!airOn)return false;
  }
  return orig(f);
}})(p05eKeep);
window.__kcDismiss=function(f,reason){
  if(!f)return;
  Ne(function(){
    var bag=z();
    bag.dismissedFindings=bag.dismissedFindings||{};
    bag.dismissedFindings[f.rule||p05eRule(f)]={sig:f.sig||p05eSig(f),reason:reason||"",at:new Date().toISOString()};
    try{cdPush({wt:p05eStepKey(),diff:[]},{result:"dismissed",reason:reason||("Dismissed "+(f.rule||""))})}catch(e){}
  });
};
p05eDismiss=function(f){
  if(!f)return;
  var old=document.getElementById("kcdismiss");
  if(old)old.remove();
  var d=document.createElement("div");
  d.id="kcdismiss";
  d.style.cssText="position:fixed;left:50%;top:38%;transform:translate(-50%,-50%);z-index:90;background:#fff;color:#1b2430;border-radius:12px;padding:12px 14px;width:min(360px,calc(100% - 24px));box-shadow:0 12px 40px rgba(0,0,0,.28);font:13px/1.4 system-ui,sans-serif";
  d.innerHTML="<b>Dismiss "+oe(f.rule||"finding")+"</b><p class='muted small'>Until this result changes.</p><input id='kc-dreason' placeholder='Reason (optional)' style='width:100%;box-sizing:border-box;margin:6px 0;padding:6px 8px'><div style='display:flex;gap:8px;justify-content:flex-end'><button type='button' id='kc-dno'>Cancel</button><button type='button' id='kc-dok'>Dismiss</button></div>";
  document.body.appendChild(d);
  var inp=d.querySelector("#kc-dreason");
  if(inp)inp.focus();
  d.querySelector("#kc-dno").onclick=function(){d.remove()};
  d.querySelector("#kc-dok").onclick=function(){var reason=inp?inp.value:"";d.remove();window.__kcDismiss(f,reason)};
};
window.__kcModelLine=function(){
  var B=window.__BUILDING||{},bc=B.counts||{};
  var name=B.name||"none";
  return "Building model: "+name+(bc.storeys!=null?" · "+bc.storeys+" storeys":"")+(bc.rooms!=null?" · "+bc.rooms+" rooms":"");
};
window.__kcGuideCards=window.__kcGuideCards||{};
window.__kcGuideCards["project-scope"]=function(){
  var name="";
  try{name=(ce&&ce.project)||""}catch(e){}
  var on=false;try{on=airFillOn()}catch(e){}
  return "<label class='pin'>Name <input id='kc-pname' value='"+oe(name)+"'></label><p class='muted small'>Units: SI (m, m³/h, Pa)</p><label class='pin'><input type='checkbox' id='kc-tint'"+(on?" checked":"")+"> Air tint on all storeys</label>";
};
window.__kcSetTint=function(on,step){
  var k=step;
  try{if(!k)k=p05eStepKey()}catch(e){}
  k=k||"air-quantities";
  window.__kcFill[k]=!!on;
  window.__airFill=!!on;
  ["airfill-cb","kc-tint"].forEach(function(id){var n=document.getElementById(id);if(n)n.checked=!!on});
  window.__needDraw=1;
  try{Be()}catch(e){}
};
airFillOn=function(){
  var k="air-quantities";
  try{k=p05eStepKey()||k}catch(e){}
  if(Object.prototype.hasOwnProperty.call(window.__kcFill,k))return !!window.__kcFill[k];
  return k==="air-quantities";
};
window.__airFillOn=airFillOn;
window.__airFillToggle=function(){window.__kcSetTint(!airFillOn())};
i$=(function(orig){return function(room){
  var mesh=orig(Object.assign({},room,{needs:null}));
  return mesh;
}})(i$);
Cv=function(){
  var on=airFillOn(),e=null;try{e=z()}catch(err){return}
  window.__tintRooms=Cv;
  var list=typeof Ji!=="undefined"?Ji:[];
  for(var s=0;s<list.length;s++){
    var storey=list[s];
    var meshes=storey.roomMeshes;
    if(!meshes)continue;
    var stOn=!window.__scopeStorey||window.__scopeStorey(storey.id);
    for(var n=0;n<meshes.length;n++){
      var mesh=meshes[n],room=mesh.userData&&mesh.userData.room;
      if(!room||!mesh.material||!mesh.material.color)continue;
      var inScope=stOn&&(!window.__scopeRoom||window.__scopeRoom(storey.id,room));
      if(!inScope||!on||roomQuiet(storey.id,room)){
        mesh.material.color.setHex(ur.none);
        mesh.material.transparent=!inScope;mesh.material.opacity=inScope?1:.25;mesh.material.depthWrite=!!inScope;
        continue;
      }
      var o={qSup:0,qEta:0};try{o=Et(storey.id,room,e)}catch(err){}
      var col=!o.qSup&&!o.qEta?ur.none:o.qSup?ur.supply:ur.extract;
      mesh.material.color.setHex(col);
      var air=col!==ur.none;
      mesh.material.transparent=air;mesh.material.opacity=air?.42:1;mesh.material.depthWrite=!air;
    }
  }
  try{var cb=document.getElementById("airfill-cb");if(cb)cb.checked=on}catch(err){}
  try{var cb2=document.getElementById("kc-tint");if(cb2)cb2.checked=on}catch(err){}
};
window.__tintRooms=Cv;
hD=(function(orig){return function(t,e){
  var html=orig(t,e);
  if(e&&(e.id==="VEL-001"||e.id==="VEL-002"||e.id==="VEL-003")&&html.indexOf("Active in project")<0){
    html=html.replace("</b>","</b><i class='used'>Active in project</i>");
  }
  return html;
}})(hD);
fO=(function(orig){return function(t){
  var html=orig(t);
  var sz=t.sz||{};
  var aq=z().airQuantities&&z().airQuantities.rules||{};
  var fields=[["rMax","Max. pressure gradient","Pa/m",sz.rMax],["maxW","Max. duct width","m",sz.maxW],["roundMaxMm","Round up to","DN",sz.roundMaxMm!=null?sz.roundMaxMm:315],["airTempSup","Air temperature supply (ZUL)","°C",sz.airTempSup!=null?sz.airTempSup:20],["airTempEta","Air temperature extract (ABL)","°C",sz.airTempEta!=null?sz.airTempEta:20],["altitudeM","Site altitude","m",sz.altitudeM!=null?sz.altitudeM:0],["wallClear","Clearance to wall","m",sz.wallClear]];
  var edit=fields.map(function(f){return "<div class='rbr'><span class='l'>"+oe(f[1])+"</span><input type='number' step='any' data-rbsz='"+f[0]+"' value='"+(f[3]==null?"":f[3])+"'><span class='u'>"+oe(f[2])+"</span></div>"}).join("");
  var vels=["VEL-001","VEL-002","VEL-003"].map(function(id){
    var v="";try{v=na(z(),id,"v_max_ms")}catch(e){}
    return "<div class='rbr'><span class='l'><small class='rid'>"+id+"</small> Active in project</span><span>"+oe(v)+" m/s</span> <a href='#' data-gotolib='1'>Library</a></div>";
  }).join("");
  return html+"<div class='rbsec'><div class='rbh'>Calc rules <small>not velocity</small></div><div class='rbg'>"+edit+"</div><div class='lnote'>Velocity is read from the Library. <a href='#' data-gotolib='1'>Open Library</a></div>"+vels+"</div>";
}})(fO);
document.addEventListener("click",function(ev){
  var a=ev.target&&ev.target.closest&&ev.target.closest("[data-gotolib]");
  if(!a)return;
  ev.preventDefault();
  try{Po="lib";kn()}catch(e){}
},true);
document.addEventListener("change",function(ev){
  var t=ev.target;
  if(!t||!t.dataset)return;
  if(t.dataset.rbsz==="shape"){
    ev.stopPropagation();
    return;
  }
  var zk=t.dataset.rbsz;
  if(zk==="zetaBend"||zk==="zetaStraight"||zk==="zetaBranch"||zk==="zetaTrans"||zk==="rMax"||zk==="maxW"||zk==="wallClear"||zk==="roundMaxMm"){
    var zs=+t.value;
    if(!(zs>=0))return;
    Ne(function(){var rules=xn();rules.sz=rules.sz||{};rules.sz[zk]=zs;try{p05eSyncAliases()}catch(e){}});
    ev.stopPropagation();
    return;
  }
  if(t.dataset.rbsz!=="officeSpecific")return;
  var s=+t.value;
  if(!(s>0))return;
  Ne(function(){var bag=z().airQuantities.rules;bag.officeSpecific=s;try{p05eSyncAliases()}catch(e){}});
},true);
Pt=(function(orig){return function(){
  var r=orig.apply(this,arguments);
  try{kcCatMount()}catch(e){}
  try{kcClampJarvis()}catch(e){}
  return r;
}})(Pt);
Id=(function(orig){return function(){
  var r=orig.apply(this,arguments);
  try{kcGuide()}catch(e){}
  try{kcCatMount()}catch(e){}
  try{var cb=document.getElementById("airfill-cb");if(cb&&cb._kcTint!==1){cb._kcTint=1;cb.onchange=function(){window.__kcSetTint(cb.checked)}}}catch(e){}
  return r;
}})(Id);
Be=(function(orig){return function(t){
  try{kcSyncAhuSources()}catch(e){}
  try{p05eSyncAliases()}catch(e){}
  window.__kcXiRev=(window.__kcXiRev||0)+1;
  ovCache=null;
  var r=orig.call(this,t);
  try{kcDoorLabels()}catch(e){}
  try{kcClampJarvis()}catch(e){}
  return r;
}})(Be);
addEventListener("resize",function(){try{kcClampJarvis()}catch(e){}});
try{
  if(!document.getElementById("settings")){
    var panel=document.createElement("div");
    panel.id="settings";
    panel.className="panel";
    panel.innerHTML='<div class="ttl">Duct \u03B6 <button type="button" class="close" id="setx">\u00D7</button></div><div class="body"></div>';
    document.body.appendChild(panel);
    document.getElementById("setx").onclick=function(){panel.classList.remove("show")};
  }
  if(!document.getElementById("setbtn")){
    var topEl=document.getElementById("top");
    var help=document.getElementById("helpbtn");
    var sb=document.createElement("button");
    sb.id="setbtn";
    sb.type="button";
    sb.className="ib";
    sb.title="Duct \u03B6 \u2014 bend, tee, transition";
    sb.textContent="\u03B6";
    if(topEl&&help)topEl.insertBefore(sb,help);else if(topEl)topEl.appendChild(sb);
  }
  var sb2=document.getElementById("setbtn");
  if(sb2)sb2.onclick=function(){try{ovCloseTransient()}catch(e){}try{kI()}catch(e){}var sp=document.getElementById("settings");if(sp)sp.classList.toggle("show")};
}catch(e){}
try{
  if(!document.getElementById("kccatcss")){
    var st=document.createElement("style");
    st.id="kccatcss";
    st.textContent=".kccatbox{margin-top:8px}.kccatbox table{font-size:11px}.kccatbox input,.kccatbox select{font:11px system-ui,sans-serif}";
    document.head.appendChild(st);
  }
}catch(e){}
try{kcClampJarvis()}catch(e){}

/* Fire compartments and damper checks. Derived crossings are not saved. */
var KC_FIRE_ATTR=["fire_resistance_min","trigger_temp_c","in_warm_air_heating_supply","used_for_operational_control","proven_cycles","smoke_release","has_access_opening","service_clearance_mm"];
function kcIdClean(v){return String(v==null?"":v).replace(/[<>&]/g,"").trim()}
function kcRuleMsg(id){var r=null;try{r=Ph(id)}catch(e){}return r&&r.msg?r.msg:id}
function kcLim(id,name){try{var v=na(z(),id,name);return v==null||v===""||typeof v==="number"&&!isFinite(v)?null:v}catch(e){return null}}
function kcDevOk(d){return !!(d&&kcIdClean(d.reason)&&kcIdClean(d.by))}
function kcCompById(id){var list=(z().compartments)||[];for(var i=0;i<list.length;i++)if(list[i]&&list[i].id===id)return list[i];return null}
function kcEnsureComp(id){id=kcIdClean(id);if(!id)return null;var c=z();c.compartments=c.compartments||[];var hit=kcCompById(id);if(hit)return hit;hit={id:id,resistanceMin:null};c.compartments.push(hit);return hit}
function kcResOf(id){if(!id)return{state:"none"};var c=kcCompById(id);if(!c)return{state:"missing"};if(c.resistanceMin==null||c.resistanceMin===""||!isFinite(+c.resistanceMin))return{state:"empty"};return{state:"ok",min:+c.resistanceMin}}
function kcPairRes(a,b){if(!a||!b)return{status:"NO_DATA",min:null};var ra=kcResOf(a),rb=kcResOf(b);if(ra.state==="missing"||rb.state==="missing")return{status:"NO_DATA",min:null};if(ra.state!=="ok"||rb.state!=="ok")return{status:"NEEDS_VALUE",min:null};return{status:"ok",min:Math.max(ra.min,rb.min)}}
function kcFireReady(){var c=z();if(((c.compartments)||[]).some(function(x){return x&&x.id}))return true;var ed=c.roomEdits||{};for(var k in ed)if(ed[k]&&ed[k].compartmentId)return true;return(c.shafts||[]).some(function(s){return s&&s.compartmentId})}
function kcRoomAt(st,x,y){var rec=$e[st];if(!rec)return null;try{if(!rec.data&&typeof Nn==="function")Nn(rec)}catch(e){}var rooms=rec.data&&rec.data.rooms||[],best=null;for(var i=0;i<rooms.length;i++){var r=rooms[i];if(!r||!r.pts||r.pts.length<3||!Sn(x,y,r.pts))continue;if(!best||(r.area||0)<(best.area||0))best=r}return best}
function kcCompAt(st,x,y){var c=z(),shafts=c.shafts||[];for(var i=0;i<shafts.length;i++){var sh=shafts[i];if(!sh||sh.status==="ignored"||!sh.compartmentId)continue;if(sh.storeys&&sh.storeys.length&&sh.storeys.indexOf(st)<0)continue;if(sh.outline&&sh.outline.length>2&&Sn(x,y,sh.outline))return{id:String(sh.compartmentId)}}var room=kcRoomAt(st,x,y);if(!room)return{id:null};var ed=(c.roomEdits||{})[ia(st,room)]||{};return{id:ed.compartmentId?String(ed.compartmentId):null}}
function kcWithStorey(st,fn){var save={G:G,bn:bn,Ur:Ur,ss:ss,mt:mt,hv:hv,Ew:Ew};try{var rec=$e[st];if(rec){try{if(!rec.data&&typeof Nn==="function")Nn(rec)}catch(e){}G=st;bn=rec.data?rec.data.rooms:[];Ur=rec.roomById||{};ss=rec.data?rec.data.walls:[];Ew=rec.wallGrid;hv=rec.data;if(typeof Us!=="undefined"&&Us[st])mt=Us[st]}return fn()}finally{G=save.G;bn=save.bn;Ur=save.Ur;ss=save.ss;mt=save.mt;hv=save.hv;Ew=save.Ew}}
function kcInScope(st){try{if(window.__scopeStorey&&!window.__scopeStorey(st))return false}catch(e){}return true}
function kcStoreyIds(){var ids=[];try{if(typeof ke!=="undefined"&&ke&&ke.length)ids=ke.slice()}catch(e){}if(!ids.length)for(var id in ce.storeys)ids.push(id);return ids.filter(kcInScope)}
function kcSegGeom(st,segId){var bag=ce.storeys[st];if(!bag||!bag.segs||!bag.nodes)return null;var seg=bag.segs[segId];if(!seg)return null;var a=bag.nodes[seg.a],b=bag.nodes[seg.b];if(!a||!b)return null;var L=Math.hypot(b.x-a.x,b.y-a.y);if(L<1e-4)return null;return{a:a,b:b,L:L,seg:seg}}
function kcDuctFire(cross){if(cross.trunk){var t=(z().trunks||[]).filter(function(n){return n&&n.id===cross.trunk})[0];if(t&&t.ductFireMin!=null&&t.ductFireMin!==""&&isFinite(+t.ductFireMin))return +t.ductFireMin;return null}var bag=ce.storeys[cross.st],seg=bag&&bag.segs&&bag.segs[cross.seg];if(seg&&seg.ductFireMin!=null&&seg.ductFireMin!==""&&isFinite(+seg.ductFireMin))return +seg.ductFireMin;return null}
function kcRiserXY(rid,st){var bag=ce.storeys[st];if(bag&&bag.nodes){for(var id in bag.nodes){var n=bag.nodes[id];if(n&&n.kind==="riser"&&n.riserId===rid)return{x:n.x,y:n.y,node:id}}}var r=ce.risers[rid]||{};return{x:+r.x||0,y:+r.y||0,node:null}}
function kcRiserSeg(rid,st){var hit=kcRiserXY(rid,st);if(!hit.node)return null;var bag=ce.storeys[st];for(var sid in bag.segs||{}){var s=bag.segs[sid];if(s&&(s.a===hit.node||s.b===hit.node))return{seg:sid,t:s.a===hit.node?0.12:0.88}}return null}
function kcCopyAttr(dst,src){if(!src)return;for(var i=0;i<KC_FIRE_ATTR.length;i++){var k=KC_FIRE_ATTR[i];if(src[k]!=null&&src[k]!=="")dst[k]=src[k]}}
function kcAttachFireDampers(pack){if(!pack||!pack.dampers)return pack;var meta=z().damperMeta||{};for(var i=0;i<pack.dampers.length;i++){var d=pack.dampers[i];d.auto=true;kcCopyAttr(d,meta[el(d)])}var manuals=z().manualDampers||[];for(var j=0;j<manuals.length;j++){var m=manuals[j];if(!m||!m.st||!m.seg)continue;var g=kcSegGeom(m.st,m.seg);if(!g)continue;var t=m.t==null?0.5:Math.max(0.05,Math.min(0.95,+m.t));var rec={manual:true,id:m.id,riser:m.riser||("m:"+m.id),st:m.st,seg:m.seg,x:g.a.x+(g.b.x-g.a.x)*t,y:g.a.y+(g.b.y-g.a.y)*t,ang:Math.atan2(g.b.y-g.a.y,g.b.x-g.a.x),Q:(typeof Us!=="undefined"&&Us[m.st]&&Us[m.st].segs&&Us[m.st].segs[m.seg]&&Us[m.st].segs[m.seg].Q)||0};kcCopyAttr(rec,meta[el(rec)]);pack.dampers.push(rec)}return pack}
function kcPlaceManual(st,seg,t){var c=z();c.manualDampers=c.manualDampers||[];c.fireSeq=(c.fireSeq||0)+1;var id="fd"+c.fireSeq,rec={id:id,st:st,seg:seg,t:t==null?0.5:+t,riser:"m:"+id};c.manualDampers.push(rec);return rec}
function kcRemoveManualSeg(st,seg){var c=z(),keep=[];(c.manualDampers||[]).forEach(function(m){if(m&&m.st===st&&m.seg===seg){if(c.damperMeta)delete c.damperMeta[el(m)];if(c.fireDev)delete c.fireDev[el(m)]}else keep.push(m)});c.manualDampers=keep}
function kcDamperAt(d,c){if(!d||d.x==null)return false;if(c.kind==="slab"){if(d.st!==c.st&&d.st!==c.st2)return false;if(d.riser&&c.riser&&d.riser===c.riser&&!d.manual)return true;var p=d.st===c.st2?{x:c.x2,y:c.y2}:{x:c.x,y:c.y};return Math.hypot(d.x-p.x,d.y-p.y)<=1.25}if(d.st!==c.st)return false;if(c.seg&&d.seg===c.seg&&Math.hypot(d.x-c.x,d.y-c.y)<=1.25)return true;return Math.hypot(d.x-c.x,d.y-c.y)<=0.6}
function kcAttr(d){var meta=(z().damperMeta||{})[el(d)]||{},o={key:el(d)};for(var i=0;i<KC_FIRE_ATTR.length;i++){var k=KC_FIRE_ATTR[i];o[k]=d[k]!=null&&d[k]!==""?d[k]:(meta[k]!=null&&meta[k]!==""?meta[k]:null)}return o}
function kcPushCross(list,seen,row){var ids=[row.idA||"",row.idB||""].sort();var sig=(row.st||"")+"|"+(row.seg||row.trunk||"")+"|"+ids[0]+"|"+ids[1]+"|"+(row.kind==="slab"?(row.st2||""):"");if(row.missingSide)sig+="|miss";if(seen[sig])return;seen[sig]=1;row.key=[row.kind,row.st||"",row.seg||"",row.trunk||"",ids[0],ids[1],row.st2||""].join("|");list.push(row)}
function kcFromEnds(list,seen,st,seg,trunk,geom){var ca=kcCompAt(st,geom.a.x,geom.a.y),cb=kcCompAt(st,geom.b.x,geom.b.y);if(!ca.id&&!cb.id)return;if(ca.id&&cb.id&&ca.id===cb.id)return;var steps=8,prev=ca.id,pt=null;for(var i=1;i<=steps;i++){var t=i/steps,x=geom.a.x+(geom.b.x-geom.a.x)*t,y=geom.a.y+(geom.b.y-geom.a.y)*t,id=kcCompAt(st,x,y).id;if(id!==prev){var tm=Math.max(0.05,Math.min(0.95,(i-0.5)/steps));pt={t:tm,x:geom.a.x+(geom.b.x-geom.a.x)*tm,y:geom.a.y+(geom.b.y-geom.a.y)*tm};break}prev=id}if(!pt)pt={t:0.5,x:(geom.a.x+geom.b.x)/2,y:(geom.a.y+geom.b.y)/2};var missing=!ca.id||!cb.id;kcPushCross(list,seen,{kind:"boundary",st:st,seg:seg||null,trunk:trunk||null,x:pt.x,y:pt.y,t:pt.t,idA:ca.id,idB:cb.id,missingSide:missing,pair:missing?{status:"NO_DATA",min:null}:kcPairRes(ca.id,cb.id),label:st+" "+(ca.id||"?")+" / "+(cb.id||"?")})}
function kcComputeCrossings(){var list=[],seen={};if(!kcFireReady())return list;var sts=kcStoreyIds();for(var si=0;si<sts.length;si++){var st=sts[si],bag=ce.storeys[st];if(!bag||!bag.segs)continue;var opens=[];kcWithStorey(st,function(){if(typeof mI==="function"&&mt&&mt.segs){try{opens=mI()||[]}catch(e){opens=[]}}});for(var oi=0;oi<opens.length;oi++){var op=opens[oi],g=kcSegGeom(st,op.seg);if(!g)continue;var dx=g.b.x-g.a.x,dy=g.b.y-g.a.y,px=-dy/g.L*0.45,py=dx/g.L*0.45;var s1=kcCompAt(st,op.x+px,op.y+py),s2=kcCompAt(st,op.x-px,op.y-py);if(!s1.id&&!s2.id)continue;if(s1.id&&s2.id&&s1.id===s2.id)continue;var missing=!s1.id||!s2.id;kcPushCross(list,seen,{kind:"wall",st:st,seg:op.seg,x:op.x,y:op.y,t:((op.x-g.a.x)*dx+(op.y-g.a.y)*dy)/(g.L*g.L),idA:s1.id,idB:s2.id,missingSide:missing,pair:missing?{status:"NO_DATA",min:null}:kcPairRes(s1.id,s2.id),label:st+" wall "+(s1.id||"?")+" / "+(s2.id||"?")})}for(var sid in bag.segs){var geom=kcSegGeom(st,sid);if(geom)kcFromEnds(list,seen,st,sid,null,geom)}}
  (z().trunks||[]).forEach(function(tr){if(!tr||tr.status==="ignored"||!tr.storey||!kcInScope(tr.storey)||!tr.pts||tr.pts.length<2)return;for(var i=0;i<tr.pts.length-1;i++){var a=tr.pts[i],b=tr.pts[i+1],L=Math.hypot((b[0]||0)-(a[0]||0),(b[1]||0)-(a[1]||0));if(L<1e-4)continue;kcFromEnds(list,seen,tr.storey,null,tr.id,{a:{x:+a[0],y:+a[1]},b:{x:+b[0],y:+b[1]},L:L})}});
  var risers=ce.risers||{};for(var rid in risers){var riser=risers[rid];if(!riser)continue;var order=(riser.storeys||[]).filter(function(st){return kcInScope(st)&&typeof ke!=="undefined"&&ke.indexOf(st)>=0});order.sort(function(a,b){return ke.indexOf(a)-ke.indexOf(b)});for(var i=0;i<order.length-1;i++){var s0=order[i],s1=order[i+1],p0=kcRiserXY(rid,s0),p1=kcRiserXY(rid,s1),c0=kcCompAt(s0,p0.x,p0.y),c1=kcCompAt(s1,p1.x,p1.y);if(!c0.id&&!c1.id)continue;if(c0.id&&c1.id&&c0.id===c1.id)continue;var missing=!c0.id||!c1.id,place=kcRiserSeg(rid,s0)||kcRiserSeg(rid,s1);kcPushCross(list,seen,{kind:"slab",st:s0,st2:s1,seg:place?place.seg:null,t:place?place.t:null,riser:rid,x:p0.x,y:p0.y,x2:p1.x,y2:p1.y,idA:c0.id,idB:c1.id,missingSide:missing,pair:missing?{status:"NO_DATA",min:null}:kcPairRes(c0.id,c1.id),label:s0+"–"+s1+" slab "+(c0.id||"?")+" / "+(c1.id||"?")})}}
  return list}
var __kcFireCache={rev:-1,list:null};
function kcFireCrossings(){var rev=window.__kcXiRev||0;if(__kcFireCache.rev===rev&&__kcFireCache.list)return __kcFireCache.list;var list=[];try{list=kcComputeCrossings()}catch(e){list=[]}__kcFireCache={rev:rev,list:list};return list}
function kcDampers(){return(typeof sn!=="undefined"&&sn&&sn.dampers)||[]}
function kcMark(it,rule,d){if(!it)return null;it.rule=rule;if(d){it.x=d.x;it.y=d.y;it.st=d.st;it.sel=d.seg||null}return it}
function kcEval001(cross,dampers){var name=cross.label||"Crossing",base={x:cross.x,y:cross.y,st:cross.st,sel:cross.seg||null,rule:"FIRE-001"};if(cross.missingSide||!cross.pair)return Object.assign(base,{status:"NO_DATA",text:name+" · NO_DATA compartment"});if(cross.pair.status!=="ok")return Object.assign(base,{status:cross.pair.status,text:name+" · "+cross.pair.status+" separating resistance"});if(!(cross.pair.min>0))return null;var has=dampers.some(function(d){return kcDamperAt(d,cross)}),duct=kcDuctFire(cross),ex=(z().fireExempt||{})[cross.key];if(has||(duct!=null&&duct>=cross.pair.min))return Object.assign(base,{status:"PASS",text:name+" · PASS"});if(ex&&(ex.on===true||ex.on==="1"||ex.on===1)){if(kcDevOk(ex))return Object.assign(base,{status:"DEVIATION_APPROVED!",text:name+" · DEVIATION_APPROVED! "+kcIdClean(ex.reason)+" · "+kcIdClean(ex.by)});return Object.assign(base,{status:"FAIL",text:name+" · FAIL FIRE-001 exemption needs justification and approver",place:!!(cross.st&&cross.seg)})}return Object.assign(base,{status:"FAIL",text:name+" · FAIL FIRE-001 no damper in the element and duct resistance is not enough",place:!!(cross.st&&cross.seg)})}
function kcApplyDev(item,key){if(!item||item.status!=="FAIL")return item;var dev=(z().fireDev||{})[key];if(!kcDevOk(dev))return item;item.status="DEVIATION_APPROVED!";item.text=String(item.text).replace("FAIL","DEVIATION_APPROVED!")+" · "+kcIdClean(dev.reason)+" · "+kcIdClean(dev.by);return item}
function kcBool(v){if(v===true||v==="1"||v===1)return true;if(v===false||v==="0"||v===0)return false;return null}
function kcEvalDamper(d,crosses){var a=kcAttr(d),name=(d.st||"")+" "+(d.manual?"damper":"BSK"),out=[],mine=(crosses||[]).filter(function(c){return kcDamperAt(d,c)});var rated=mine.filter(function(c){return c.pair&&c.pair.status==="ok"&&c.pair.min>0}),miss=mine.some(function(c){return !c.pair||c.pair.status!=="ok"||c.missingSide}),elMin=null;rated.forEach(function(c){elMin=elMin==null?c.pair.min:Math.max(elMin,c.pair.min)});var rate=a.fire_resistance_min,i2;if(!mine.length)i2={status:"NO_DATA",text:name+" · NO_DATA no penetrated element"};else if(elMin==null&&miss)i2={status:"NO_DATA",text:name+" · NO_DATA element resistance"};else if(elMin==null)i2={status:"NEEDS_VALUE",text:name+" · NEEDS_VALUE element resistance"};else if(rate==null||rate===""||!isFinite(+rate))i2={status:"NEEDS_VALUE",text:name+" · NEEDS_VALUE fire resistance"};else if(+rate<elMin)i2={status:"FAIL",text:name+" · FAIL FIRE-002 rating below the element"};else i2={status:"PASS",text:name+" · PASS FIRE-002"};out.push(kcApplyDev(kcMark(i2,"FIRE-002",d),a.key));var trig=a.trigger_temp_c,hot=kcBool(a.in_warm_air_heating_supply)===true,lim=kcLim("FIRE-003",hot?"t_warm_air_c":"t_max_c"),i3;if(trig==null||trig===""||!isFinite(+trig))i3={status:"NEEDS_VALUE",text:name+" · NEEDS_VALUE trigger temperature"};else if(lim==null||!isFinite(+lim))i3={status:"NO_DATA",text:name+" · NO_DATA FIRE-003 limit"};else if(+trig>+lim)i3={status:"FAIL",text:name+" · FAIL FIRE-003 trigger above the library limit"};else i3={status:"PASS",text:name+" · PASS FIRE-003"};out.push(kcApplyDev(kcMark(i3,"FIRE-003",d),a.key));var flag=kcBool(a.used_for_operational_control);if(flag===true){var minC=kcLim("FIRE-004","min_cycles"),cyc=a.proven_cycles,i4;if(cyc==null||cyc===""||!isFinite(+cyc))i4={status:"NEEDS_VALUE",text:name+" · NEEDS_VALUE proven cycles"};else if(minC==null||!isFinite(+minC))i4={status:"NO_DATA",text:name+" · NO_DATA FIRE-004 limit"};else if(+cyc<+minC)i4={status:"FAIL",text:name+" · FAIL FIRE-004 cycles below the library minimum"};else i4={status:"PASS",text:name+" · PASS FIRE-004"};out.push(kcApplyDev(kcMark(i4,"FIRE-004",d),a.key))}else if(flag==null)out.push(kcMark({status:"NEEDS_VALUE",text:name+" · NEEDS_VALUE operational control"},"FIRE-004",d));var access=kcBool(a.has_access_opening),clear=a.service_clearance_mm,need=kcLim("HYG-005","service_clearance_mm"),spec=null,i5;try{spec=Am("HYG-005","service_clearance_mm")}catch(e){}if(access===false)i5={status:"FAIL",text:name+" · FAIL HYG-005 no access opening"};else if(access==null)i5={status:"NEEDS_VALUE",text:name+" · NEEDS_VALUE access opening"};else if(need==null||!isFinite(+need)||clear==null||clear===""||!isFinite(+clear))i5={status:"NEEDS_VALUE",text:name+" · NEEDS_VALUE service clearance"};else if(typeof vu==="function"&&spec?vu(spec,+need,+clear):(+clear<+need))i5={status:"FAIL",text:name+" · FAIL HYG-005 service space"};else i5={status:"PASS",text:name+" · PASS HYG-005"};out.push(kcApplyDev(kcMark(i5,"HYG-005",d),a.key));return out}
function kcPack(id,items){var fail=0,nd=0,nv=0,dev=0,pass=0,shown=[];(items||[]).forEach(function(it){if(!it)return;if(it.status==="FAIL")fail++;else if(it.status==="DEVIATION_APPROVED!")dev++;else if(it.status==="NEEDS_VALUE")nv++;else if(it.status==="NO_DATA")nd++;else if(it.status==="PASS")pass++;else nd++;if(it.status&&it.status!=="PASS")shown.push(it)});var bits=[];if(fail)bits.push(fail+" FAIL");if(nv)bits.push(nv+" NEEDS_VALUE");if(nd)bits.push(nd+" NO_DATA");if(dev)bits.push(dev+" DEVIATION_APPROVED!");if(!bits.length)bits.push(pass?"PASS":"NO_DATA");var status=fail?"FAIL":nv?"NEEDS_VALUE":nd?"NO_DATA":dev?"DEVIATION_APPROVED!":"PASS";var lvl=fail?"bad":status==="PASS"?"ok":"warn";var msg=oe(id+" · "+bits.join(" · ")+" — "+kcRuleMsg(id));if(id==="FIRE-001"&&fail)msg+=' <button type="button" class="mini" data-firefix="1">Fix</button>';return{lvl:lvl,rule:id,step:"sizing-checks",status:status,msg:msg,items:shown}}
function kcHasDuct(){var st=ce.storeys||{};for(var k in st){var segs=st[k]&&st[k].segs;if(segs&&Object.keys(segs).length)return true}var trunks=[];try{trunks=z().trunks||[]}catch(e){trunks=[]}for(var i=0;i<trunks.length;i++){var tr=trunks[i];if(tr&&tr.status!=="ignored"&&tr.pts&&tr.pts.length>=2)return true}var risers=ce.risers||{};for(var r in risers)if(risers[r])return true;return false}
function kcIdle(id){return{lvl:"info",rule:id,step:"sizing-checks",status:"not started",msg:oe(id+" · not started"),items:[]}}
function kcFireFindings(){if(!kcHasDuct())return["FIRE-001","FIRE-002","FIRE-003","FIRE-004","HYG-005"].map(kcIdle);var ids=["FIRE-001","FIRE-002","FIRE-003","FIRE-004"];if(!kcFireReady()){var cold=ids.map(function(id){return kcPack(id,[{status:"NO_DATA",text:"NO_DATA no fire compartment is assigned",rule:id}])});cold.push(kcPack("HYG-005",kcHygItems()));return cold}var dampers=kcDampers(),crosses=kcFireCrossings(),a1=[];crosses.forEach(function(c){var it=kcEval001(c,dampers);if(it)a1.push(it)});if(!a1.length)a1.push({status:"PASS",text:"PASS no compartment boundary crossed",rule:"FIRE-001"});var by={"FIRE-002":[],"FIRE-003":[],"FIRE-004":[],"HYG-005":[]};if(!dampers.length){by["FIRE-002"].push({status:"NO_DATA",text:"NO_DATA no fire damper",rule:"FIRE-002"});by["FIRE-003"].push({status:"NO_DATA",text:"NO_DATA no fire damper",rule:"FIRE-003"});by["FIRE-004"].push({status:"NO_DATA",text:"NO_DATA no fire damper",rule:"FIRE-004"});by["HYG-005"].push({status:"NO_DATA",text:"NO_DATA no fire damper",rule:"HYG-005"})}dampers.forEach(function(d){kcEvalDamper(d,crosses).forEach(function(it){if(it&&by[it.rule])by[it.rule].push(it)})});if(!by["FIRE-004"].length)by["FIRE-004"].push({status:"PASS",text:"PASS not used for operational control",rule:"FIRE-004"});return[kcPack("FIRE-001",a1),kcPack("FIRE-002",by["FIRE-002"]),kcPack("FIRE-003",by["FIRE-003"]),kcPack("FIRE-004",by["FIRE-004"]),kcPack("HYG-005",by["HYG-005"])]}
function kcHygItems(){var dampers=kcDampers();if(!dampers.length)return[{status:"NO_DATA",text:"NO_DATA no fire damper",rule:"HYG-005"}];var crosses=kcFireCrossings(),items=[];dampers.forEach(function(d){kcEvalDamper(d,crosses).forEach(function(it){if(it&&it.rule==="HYG-005")items.push(it)})});return items.length?items:[{status:"NO_DATA",text:"NO_DATA damper access",rule:"HYG-005"}]}
function kcFireDismissed(f){var d=(z().dismissedFindings||{})[f.rule];if(!d)return false;try{return d.sig===p05eSig(f)}catch(e){return false}}
function kcFireRuleHtml(){var rows=[];try{rows=kcFireFindings()}catch(e){rows=[]}return'<div class="rbsec"><b>Fire and damper access</b><p class="muted small">One result per rule. Limits are read from the library. A missing value is not a pass. An approved deviation stays visible.</p>'+rows.map(function(f){return'<div class="rbr"><span class="l"><small class="rid">'+oe(f.rule)+'</small> '+oe(f.status||"")+'</span><span class="u">'+((f.items&&f.items.length)||0)+"</span></div>"}).join("")+"</div>"}
function kcCrossingsOn(st,seg){return kcFireCrossings().filter(function(c){return c.st===st&&c.seg===seg})}
function kcWriteExempt(keys,field,val){var c=z();c.fireExempt=c.fireExempt||{};keys.forEach(function(key){var cur=c.fireExempt[key]||{on:false,reason:"",by:""};var next={on:!!cur.on,reason:cur.reason||"",by:cur.by||"",at:new Date().toISOString()};if(field==="on")next.on=val==="1";else if(field==="reason")next.reason=val;else next.by=val;if(next.on||kcIdClean(next.reason)||kcIdClean(next.by))c.fireExempt[key]=next;else delete c.fireExempt[key]})}
function kcRoomComp(a){var x=typeof Xn==="function"?Xn(a):null;if(!x)return null;var u=z().roomEdits||{},k=ia(x.st,x.r);return{x:x,k:k,h:u[k]||null,u:u}}
function kcFireRows(type){if(type==="room")return[{k:"comp",label:"Fire compartment",kind:"text",ph:"id",get:function(a){var r=kcRoomComp(a);return r&&r.h&&r.h.compartmentId||""},set:function(a,v){var r=kcRoomComp(a);if(!r)return;var h=r.u[r.k]||(r.u[r.k]={}),id=kcIdClean(v);z().roomEdits=r.u;if(!id)delete h.compartmentId;else{h.compartmentId=id;kcEnsureComp(id)}if(!Object.keys(h).length)delete r.u[r.k]}},{k:"compMin",label:"Resistance min",kind:"text",ph:"min",get:function(a){var r=kcRoomComp(a),comp=r&&r.h&&r.h.compartmentId?kcCompById(r.h.compartmentId):null;return comp&&comp.resistanceMin!=null?comp.resistanceMin:""},set:function(a,v){var r=kcRoomComp(a);if(!r||!r.h||!r.h.compartmentId)return;var comp=kcEnsureComp(r.h.compartmentId);if(v===""||!isFinite(+v))comp.resistanceMin=null;else comp.resistanceMin=Math.round(+v)}}];if(type==="shaft")return[{k:"comp",label:"Fire compartment",kind:"text",ph:"id",get:function(o){var s=(z().shafts||[]).filter(function(a){return a.id===o})[0];return s&&s.compartmentId||""},set:function(o,v){var s=(z().shafts||[]).filter(function(a){return a.id===o})[0];if(!s)return;var id=kcIdClean(v);if(!id)delete s.compartmentId;else{s.compartmentId=id;kcEnsureComp(id)}}},{k:"compMin",label:"Resistance min",kind:"text",ph:"min",get:function(o){var s=(z().shafts||[]).filter(function(a){return a.id===o})[0],comp=s&&s.compartmentId?kcCompById(s.compartmentId):null;return comp&&comp.resistanceMin!=null?comp.resistanceMin:""},set:function(o,v){var s=(z().shafts||[]).filter(function(a){return a.id===o})[0];if(!s||!s.compartmentId)return;var comp=kcEnsureComp(s.compartmentId);if(v===""||!isFinite(+v))comp.resistanceMin=null;else comp.resistanceMin=Math.round(+v)}}];if(type==="seg"||type==="trunk"){var rows=[{k:"ductFire",label:"Duct fire resistance min",kind:"text",ph:"min",get:function(id){if(type==="trunk"){var t=(z().trunks||[]).filter(function(n){return n.id===id})[0];return t&&t.ductFireMin!=null?t.ductFireMin:""}var seg=Q().segs[id];return seg&&seg.ductFireMin!=null?seg.ductFireMin:""},set:function(id,v){var host=type==="trunk"?(z().trunks||[]).filter(function(n){return n.id===id})[0]:Q().segs[id];if(!host)return;if(v===""||!isFinite(+v))delete host.ductFireMin;else host.ductFireMin=Math.round(+v)}}];if(type==="seg")rows.push({k:"fdPlace",label:"Fire damper",kind:"chk",get:function(id){return(z().manualDampers||[]).some(function(m){return m.st===G&&m.seg===id})},set:function(id,on){if(on){var hit=kcCrossingsOn(G,id)[0];kcPlaceManual(G,id,hit&&hit.t!=null?hit.t:0.5)}else kcRemoveManualSeg(G,id)}});return rows}return[]}
function kcDamperHtml(){var d=kcDampers().filter(function(n){return el(n)===ve.id})[0];if(!d)return"";var a=kcAttr(d),dev=(z().fireDev||{})[a.key]||{},crosses=kcFireCrossings().filter(function(c){return kcDamperAt(d,c)}),ex=crosses.length?(z().fireExempt||{})[crosses[0].key]||{}:{};function sel(label,fk,kind,val,opts){return'<label class="pin">'+label+' <select data-fk="'+fk+'" data-kind="'+kind+'">'+opts.map(function(o){return'<option value="'+o[0]+'"'+(String(val)===o[0]?" selected":"")+'>'+o[1]+"</option>"}).join("")+"</select></label>"}function num(fk,label,val){return'<label class="pin">'+label+' <input data-fk="'+fk+'" data-kind="num" type="number" step="any" value="'+(val==null?"":oe(val))+'"></label>'}function tx(fk,label,val){return'<label class="pin">'+label+' <input data-fk="'+fk+'" data-kind="text" value="'+oe(val||"")+'"></label>'}var bool=function(v){var b=kcBool(v);return b==null?"":b?"1":"0"};var html='<div class="sec2">Damper</div>'+num("fire_resistance_min","Fire resistance min",a.fire_resistance_min)+num("trigger_temp_c","Trigger °C",a.trigger_temp_c)+sel("Warm-air supply","in_warm_air_heating_supply","bool",bool(a.in_warm_air_heating_supply),[["","not set"],["1","yes"],["0","no"]])+sel("Used for control","used_for_operational_control","bool",bool(a.used_for_operational_control),[["","not set"],["1","yes"],["0","no"]])+num("proven_cycles","Proven cycles",a.proven_cycles)+sel("Smoke release","smoke_release","text",a.smoke_release||"",[["","not set"],["none","none"],["fire_damper_with_smoke_release","damper with smoke release"],["smoke_damper","smoke damper"]])+sel("Access opening","has_access_opening","bool",bool(a.has_access_opening),[["","not set"],["1","yes"],["0","no"]])+num("service_clearance_mm","Service clearance mm",a.service_clearance_mm)+tx("dev.reason","Deviation reason",dev.reason)+tx("dev.by","Approver",dev.by);if(crosses.length)html+=sel("Crossing exempt","ex.on","bool",ex.on?"1":"0",[["0","no"],["1","yes"]])+tx("ex.reason","Exemption reason",ex.reason)+tx("ex.by","Exemption approver",ex.by);return html}
function kcWireDamper(root){var d=kcDampers().filter(function(n){return el(n)===ve.id})[0];if(!d)return;var key=el(d);root.querySelectorAll("[data-fk]").forEach(function(n){n.onchange=function(){var fk=n.dataset.fk,kind=n.dataset.kind,val=n.value;Ne(function(){var c=z();if(fk==="dev.reason"||fk==="dev.by"){c.fireDev=c.fireDev||{};var dv=c.fireDev[key]||{reason:"",by:""},nd={reason:dv.reason||"",by:dv.by||"",at:new Date().toISOString()};if(fk==="dev.reason")nd.reason=val.trim();else nd.by=val.trim();if(kcIdClean(nd.reason)||kcIdClean(nd.by))c.fireDev[key]=nd;else delete c.fireDev[key];return}if(fk==="ex.on"||fk==="ex.reason"||fk==="ex.by"){var keys=kcFireCrossings().filter(function(cr){return kcDamperAt(d,cr)}).map(function(cr){return cr.key});kcWriteExempt(keys,fk==="ex.on"?"on":fk==="ex.reason"?"reason":"by",val);return}c.damperMeta=c.damperMeta||{};var cur=c.damperMeta[key]||{},next={};for(var k in cur)next[k]=cur[k];if(kind==="bool"){if(val==="")delete next[fk];else next[fk]=val==="1"}else if(kind==="num"){if(val===""||!isFinite(+val))delete next[fk];else next[fk]=+val}else if(!val)delete next[fk];else next[fk]=val;if(Object.keys(next).length)c.damperMeta[key]=next;else delete c.damperMeta[key]})}})}
function kcFirePropose(){if(typeof fe!=="undefined"&&fe){me("Accept or reject the open preview first");try{bh()}catch(e){}return}var dampers=kcDampers(),todo=kcFireCrossings().filter(function(c){var it=kcEval001(c,dampers);return it&&it.status==="FAIL"&&c.st&&c.seg});if(!todo.length){me("No unprotected crossing to place a damper on");return}fe=Ti();fe.instr="FIRE-001 dampers at unprotected crossings";fe.calls=[{name:"place_fire_dampers",args:{n:todo.length}}];var n=0;todo.forEach(function(c){kcPlaceManual(c.st,c.seg,c.t==null?0.5:c.t);n++});fe.diff=["FIRE-001: "+n+" fire damper(s) at unprotected crossings"];try{Be()}catch(e){}try{Jo(true)}catch(e){}try{Rs("jarvis","Preview: fire dampers at unprotected crossings (FIRE-001). Accept places them. Reject or Esc leaves the model unchanged.",{previewCard:true})}catch(e){}me("Preview. Accept places the dampers. Reject or Esc leaves the model unchanged.")}
V3=(function(orig){return function(t){var rows=[];try{rows=orig(t)||[]}catch(e){rows=[]}var extra=[];try{extra=kcFireRows(t)}catch(e){extra=[]}return rows.concat(extra)}})(V3);
eL=(function(orig){return function(t){var ok=orig(t);try{if(ok&&ve&&ve.type==="damper"&&t&&!t.querySelector("#kcfire")){var box=document.createElement("div");box.id="kcfire";box.innerHTML=kcDamperHtml();var del=t.querySelector("#pdel");if(del&&del.parentNode)del.parentNode.insertBefore(box,del);else t.appendChild(box);kcWireDamper(box)}}catch(e){}return ok}})(eL);
zv=(function(orig){return function(){if(ve&&ve.type==="damper"){var d=kcDampers().filter(function(n){return el(n)===ve.id})[0];if(d&&d.manual){var id=ve.id;Ne(function(){var c=z();c.manualDampers=(c.manualDampers||[]).filter(function(m){return el(m)!==id});if(c.damperMeta)delete c.damperMeta[id];if(c.fireDev)delete c.fireDev[id]});ve=null;me("Fire damper removed");return true}}return orig()}})(zv);
K1=(function(orig){return function(){var pack=orig.apply(this,arguments);try{kcAttachFireDampers(pack)}catch(e){}return pack}})(K1);
xI=(function(orig){return function(){var list=[];try{list=(orig()||[]).slice()}catch(e){list=[]}var fire=[];try{fire=kcFireFindings()||[]}catch(e){fire=[]}fire.forEach(function(f){if(!f||f.lvl==="ok")return;if(kcFireDismissed(f))return;list.push(f)});try{if(window.shaftFindings)list.push.apply(list,shaftFindings())}catch(e){}return list}})(xI);
fO=(function(orig){return function(t){var html="";try{html=orig(t)||""}catch(e){html=""}try{html+=kcFireRuleHtml()}catch(e){}return html}})(fO);
Jl=(function(orig){return function(){orig();try{document.querySelectorAll("#checks [data-firefix]").forEach(function(b){b.onclick=function(ev){ev.preventDefault();ev.stopPropagation();kcFirePropose()}})}catch(e){}}})(Jl);
window.__kcFireCrossings=kcFireCrossings;
window.__kcFireFindings=kcFireFindings;
window.__kcFirePropose=kcFirePropose;
window.__clean3d={on:false,arch:true,sup:true,eta:true,term:true,labels:false};
function cleanSys(sys){var s=sys||"";if(s==="SUP"||s==="ODA"||s==="ZUL")return !!window.__clean3d.sup;if(s==="ETA"||s==="EHA"||s==="ABL")return !!window.__clean3d.eta;return !!(window.__clean3d.sup||window.__clean3d.eta)}
function cleanApply(){var c=window.__clean3d;if(!c||!c.on)return;document.body.classList.add("clean3d");document.body.classList.toggle("clean-nolabels",!c.labels);function vis(m){if(!m||(!m.isMesh&&!m.isLine))return;var ud=m.userData||{},kind=ud.kind||"",sys="";try{if(kind==="seg"&&ud.id&&Q().segs[ud.id])sys=Q().segs[ud.id].sys||"";else if((kind==="node"||kind==="damper")&&ud.id&&Q().nodes[ud.id])sys=Q().nodes[ud.id].sys||"";else if(kind==="trunk"&&ud.id){var tr=(z().trunks||[]).find(function(t){return t.id===ud.id});sys=(tr&&tr.sys)||""}}catch(e){}if(kind==="node"){var n=null;try{n=Q().nodes[ud.id]}catch(e){}if(n&&n.kind==="terminal"){m.visible=!!c.term;return}}if(kind==="seg"||kind==="trunk"||kind==="damper"||kind==="node")m.visible=cleanSys(sys)}try{zt.traverse(vis)}catch(e){}try{if(typeof Hi!=="undefined"&&Hi)Hi.traverse(vis)}catch(e){}try{if(typeof Zt!=="undefined"&&Zt)Zt.traverse(vis)}catch(e){}try{for(var id in $e){var g=$e[id]&&$e[id].group;if(!g)continue;if(!c.arch){if(g.visible){g.userData._cHide=1;g.visible=false}}else if(g.userData&&g.userData._cHide){g.visible=true;g.userData._cHide=0}}}catch(e){}}
function cleanBar(){var c=window.__clean3d,bar=document.getElementById("cleanbar");if(!c.on){if(bar)bar.remove();var btn0=document.getElementById("cleanbtn");if(btn0)btn0.classList.remove("on");return}if(!bar){bar=document.createElement("div");bar.id="cleanbar";document.body.appendChild(bar)}var bits=[["arch","Architecture"],["sup","Supply"],["eta","Extract"],["term","Terminals"],["labels","Labels"]];bar.innerHTML="<b>Clean 3D</b>"+bits.map(function(b){return '<label class="'+(c[b[0]]?"on":"")+'"><input type="checkbox" data-k="'+b[0]+'"'+(c[b[0]]?" checked":"")+">"+b[1]+"</label>"}).join("")+'<button type="button" id="clean-off">Exit</button>';bar.querySelectorAll("input").forEach(function(inp){inp.onchange=function(){c[inp.dataset.k]=inp.checked;if(inp.dataset.k==="labels"){document.body.classList.toggle("clean-nolabels",!inp.checked);try{Ye.stamps=!!inp.checked;ds=!!inp.checked;lo()}catch(e){}}try{Be()}catch(e){}cleanApply();cleanBar()}});bar.querySelector("#clean-off").onclick=function(ev){ev.preventDefault();ev.stopPropagation();window.__cleanToggle(false)};var btn=document.getElementById("cleanbtn");if(btn)btn.classList.add("on")}
window.__cleanToggle=function(on){var c=window.__clean3d;if(on==null)on=!c.on;c.on=!!on;if(!c.on){document.body.classList.remove("clean3d","clean-nolabels");try{Be()}catch(e){}cleanBar();return}try{if(typeof Ft!=="undefined"&&Ft!=="3d"&&typeof Zl==="function")Zl("3d")}catch(e){}try{if(typeof Go!=="undefined"&&Go!=="system"){Go="system";if(typeof Yv==="function")Yv()}}catch(e){}try{Ye.stamps=false;ds=false;if(typeof lo==="function")lo()}catch(e){}try{Be()}catch(e){}cleanApply();cleanBar()};
if(typeof Ww==="function")Ww=(function(orig){return function(){try{if(window.__clean3d&&window.__clean3d.on)cleanApply()}catch(e){}return orig.apply(this,arguments)}})(Ww);
(function(){var topEl=document.getElementById("top");if(!topEl||document.getElementById("cleanbtn"))return;var b=document.createElement("button");b.id="cleanbtn";b.type="button";b.className="ib";b.title="Clean 3D: coloured surfaces per system, no text labels. Layers: architecture, supply, extract, terminals, labels.";b.innerHTML='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="4" width="8" height="7" fill="#2f7de1" stroke="none"/><rect x="13" y="4" width="8" height="7" fill="#f0c400" stroke="none"/><path d="M3 14h18v6H3z"/></svg>';b.onclick=function(ev){ev.preventDefault();ev.stopPropagation();window.__cleanToggle()};var anchor=document.getElementById("colorbtn")||document.getElementById("viewbtn");if(anchor&&anchor.parentNode===topEl)anchor.insertAdjacentElement("afterend",b);else topEl.appendChild(b)})();
try{Be()}catch(e){}
