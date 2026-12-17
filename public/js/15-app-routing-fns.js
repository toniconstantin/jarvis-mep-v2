function rtTargetIds(){let rooms=$e[G]&&$e[G].data&&$e[G].data.rooms||[],ids=[];for(let key of tt){let parts=String(key).split("|"),st=parts[0],no=parts.slice(1).join("|");if(st!==G)continue;let r=rooms.find(rm=>rm.no===no||rm.id===no||dt(G,rm)===key);r&&(!window.__scopeRoom||window.__scopeRoom(G,r))&&ids.push(r.id||r.no)}return [...new Set(ids)]}
function rtActiveRules(){try{let t=z().rules&&z().rules.t||{};return Object.keys(t).filter(k=>t[k])}catch(e){return []}}
function rtBuildInput(src,targets,shaftId){let data=$e[G].data,rooms=(data.rooms||[]).map(r=>({id:r.id,no:r.no||"",name:r.name||"",use:r.use||r.din||r.name||"",category:r.din||r.use||"",polygon:(r.pts||[]).map(p=>[+p[0],+p[1]])}));let blocked=[];for(let r of data.rooms||[]){if(typeof isStairOrLift==="function"&&isStairOrLift(r)&&r.pts&&r.pts.length>=3)blocked.push(r.pts.map(p=>[+p[0],+p[1]]))}for(let sh of z().shafts||[]){if(sh.status==="ignored")continue;if(shaftId&&sh.id===shaftId)continue;if(sh.storeys&&sh.storeys.length&&!sh.storeys.includes(G))continue;let o=shaftAt(sh,G),poly=o.outline&&o.outline.length>=3?o.outline:sh.outline;if(poly&&poly.length>=3)blocked.push(poly.map(p=>[+p[0],+p[1]]))}let i33=window.__i33?window.__i33():null;let koOn=!i33||!i33.rules||i33.rules.keepOn!==!1;if(koOn){let ko=z().rules&&z().rules.keepOut||[];for(let k of ko){if(k.storey&&k.storey!==G)continue;let pts=k.pts||k.outline;if(pts&&pts.length>=3)blocked.push(pts.map(p=>[+p[0],+p[1]]))}for(let p of z().pins||[]){if(p.storey&&p.storey!==G)continue;if(p.pinned===!1)continue;let w=(p.w||400)/2000;blocked.push([[p.x-w,p.y-w],[p.x+w,p.y-w],[p.x+w,p.y+w],[p.x-w,p.y+w]])}}let preferred=[];try{for(let c of z().constraints||[]){if(!c||c.kind!=="preferredCorridor"||typeof Yd!="function")continue;for(let r of Yd(c,G)||[])if(r.pts&&r.pts.length>=3)preferred.push(r.pts.map(p=>[+p[0],+p[1]]))}}catch(e){}let half=(ce.settings&&ce.settings.minW||.2)/2;let out=rtEngine().fromProject({wallKinds:data.wallKinds||["concrete","light","column"],walls:data.walls||[],rooms,source:{x:src.x,y:src.y},targets,blocked,preferred,halfWidth:half,weights:i33&&i33.weights,rules:i33&&i33.rules});if(i33){out.weights=Object.assign({},out.weights||{},i33.weights);out.rules=i33.rules}return out}
function rtRun(){let pick=rtPick;if(!pick||!pick.src)return;let gen=++rtGen,input;try{input=rtBuildInput(pick.src,pick.targets,pick.shaftId)}catch(e){me("Route failed");return}rtBusyBar();let w=new Worker("routing/worker.js?v=11",{type:"module"}),done=0;let timer=setTimeout(()=>{if(done)return;done=1;w.terminate();if(gen===rtGen)rtFail("Routing took too long")},45000);w.onmessage=ev=>{if(done)return;done=1;clearTimeout(timer);w.terminate();if(gen!==rtGen)return;if(!ev.data||!ev.data.ok){rtFail(ev.data&&ev.data.error||"Routing failed");return}rtShow(ev.data.variants,input,pick)};w.onerror=()=>{if(done)return;done=1;clearTimeout(timer);w.terminate();if(gen===rtGen)rtFail("Routing failed")};w.postMessage(input)}
function rtFail(msg){rtBarRemove(),me(msg||"Routing failed")}
function rtBusyBar(){let el=rtBar();el.innerHTML='<span>Routing…</span>'}
function rtBar(){let el=document.getElementById("rtbar");if(!el){el=document.createElement("div");el.id="rtbar";el.style.cssText="position:fixed;left:50%;bottom:48px;transform:translateX(-50%);z-index:78;background:#fff;border:1px solid #d5dbe3;border-radius:10px;padding:8px;box-shadow:0 10px 28px rgba(20,40,70,.18);display:flex;gap:6px;flex-wrap:wrap;align-items:stretch;max-width:min(720px,calc(100% - 16px));font:12px/1.3 system-ui";document.body.appendChild(el)}return el}
function rtBarRemove(){let el=document.getElementById("rtbar");el&&el.remove()}
function rtLine(m){m=m||{};let dp=m.dpPa!=null?" · "+$(m.dpPa,1)+" Pa":"";let note=m.dpNote?" · "+m.dpNote:"";return (m.lengthM||0)+" m · "+(m.bends||0)+" bends · "+(m.penetrations||0)+" penetrations"+dp+note}
function rtShow(variants,input,pick){if(!variants||!variants.length){rtFail("No valid route");return}try{rsDecorate(variants,{rooms:pick&&pick.targets,sys:pick&&pick.sys||Vn,src:pick&&pick.src,anchorId:pick&&pick.anchorId,shaftId:pick&&pick.shaftId})}catch(e){}rtState={variants,i:0,input,source:pick.src,sys:pick.sys||Vn,targets:pick.targets,anchorId:pick.anchorId||null,shaftId:pick.shaftId||null,fromChat:!!pick.fromChat};if(pick.fromChat){let b=variants[0],m=b.metrics||{};try{Rs("jarvis",b.label+": "+m.lengthM+" m, "+m.bends+" bends, "+m.penetrations+" penetrations")}catch(e){}}rtPaintBar();try{Be()}catch(e){}}
function rtPaintBar(){if(!rtState)return;if(rtState.kind==="storey")return rsPaint();if(rtState.kind==="fix"||rtState.kind==="reroute")return rrPrevPaint();let el=rtBar(),v=rtState.variants[rtState.i],m=v.metrics||{};el.innerHTML="";let note=document.createElement("div");note.style.cssText="flex:1 0 100%;color:#334";note.textContent=rtLine(m)+(typeof rsUnreachCount==="function"&&rsUnreachCount(v.result&&v.result.unreachable)?" · "+rsUnreachCount(v.result.unreachable)+" unreachable":"");el.appendChild(note);rtState.variants.forEach((item,idx)=>{let card=document.createElement("button");card.type="button";card.style.cssText="text-align:left;font:inherit;padding:6px 8px;border:1px solid "+(idx===rtState.i?"#18B6D6":"#d5dbe3")+";border-radius:8px;background:"+(idx===rtState.i?"#f3fbfd":"#fff")+";cursor:pointer;min-width:140px";let acc=Math.round((item.metrics.access||0)*100);let badge=(item.badges||[]).map(n=>' <b style="font-size:10px;color:#a16207">'+oe(n)+"</b>").join("");card.innerHTML="<b>"+oe(item.label)+"</b>"+badge+"<div>"+rtLine(item.metrics)+"</div><div>"+acc+"% corridor · score "+item.score+" · Accept</div>";card.onmouseenter=()=>{if(rtState.i===idx)return;rtState.i=idx;rtPaintBar();try{Be()}catch(e){}};card.onclick=()=>{rtState.i=idx;rtAccept()};el.appendChild(card)});let rej=document.createElement("button");rej.type="button";rej.textContent="Reject";rej.style.cssText="font:inherit;padding:6px 8px;border:1px solid #d5dbe3;border-radius:8px;background:#fff;cursor:pointer";rej.onclick=()=>rtAskReject();el.appendChild(rej)}
function rtGhost(){if(!rtG){rtG=new Qn;mi.add(rtG)}rn(rtG);if(prState){prDraw();return}if(!rtState)return;if(rtState.kind==="storey"){rsGhost();return}if(rtState.kind==="reroute"){rrReGhost();return}let v=rtState.variants[rtState.i];if(!v)return;let y=Ft==="2d"?gt+.08:(typeof Xt==="function"?Xt():2.6);let mat=()=>new ar({color:Ea,dashSize:.4,gapSize:.18,transparent:!0,opacity:.8});for(let s of v.result.segments||[]){let line=new ai(new kt().setFromPoints([Oe(s.a[0],s.a[1],y),Oe(s.b[0],s.b[1],y)]),mat());line.computeLineDistances();rtG.add(line)}let rooms=$e[G]&&$e[G].data&&$e[G].data.rooms||[];for(let id of v.result.unreachable||[]){let r=rooms.find(rm=>rm.id===id||rm.no===id);if(r&&r.pts){let d=vsDash(r.pts,15024173,y);d&&rtG.add(d)}}}
function rtPayload(chosen,reason){let JR=rtEngine(),inp=rtState&&rtState.input,vars=(rtState&&rtState.variants||[]).map(v=>({id:v.id,label:v.label,score:v.score,badges:v.badges||[],lengthM:v.metrics.lengthM,bends:v.metrics.bends,penetrations:v.metrics.penetrations,access:v.metrics.access,preferred:v.metrics.preferred,criticalM:v.metrics.criticalM,dpPa:v.metrics.dpPa,dpNote:v.metrics.dpNote||null}));return{storey:G,source:rtState&&rtState.source||null,rooms:rtState&&rtState.targets||[],rules:(inp&&inp.rules)||(window.__i33?window.__i33().rules:rtActiveRules()),weights:(inp&&inp.weights)||(JR&&JR.DEFAULT_WEIGHTS)||null,variants:vars,chosen:chosen||null,rejected:reason||null}}
function rtSum(r){if(!r)return "";if(r.kind==="propose-risers"){let bits=(r.variants||[]).map(v=>v.label+" "+v.runM+"m "+Math.round((v.util||0)*100)+"% "+v.penetrations+"pen");return (r.chosen?"chose "+r.chosen:"rejected"+(r.rejected?": "+r.rejected:""))+(bits.length?" · "+bits.join(" | "):"")}let bits=(r.variants||[]).map(v=>v.label+" "+v.lengthM+"m "+v.bends+"b "+v.penetrations+"p "+v.score);return (r.chosen?"chose "+r.chosen:"rejected"+(r.rejected?": "+r.rejected:""))+(bits.length?" · "+bits.join(" | "):"")}
function rtAccept(){if(!rtState)return;if(rtState.kind==="storey")return rsAccept("all");if(rtState.kind==="fix")return rrFixAccept();if(rtState.kind==="reroute")return rrReAccept();if(fe&&fe.kind==="model"){me("Accept or reject the open preview first");return}let v=rtState.variants[rtState.i],sys=rtState.sys||Vn,routeId="RT"+Date.now().toString(36),src=rtState.source,anchor=rtState.anchorId,rooms=$e[G].data.rooms||[],chosen=v.label,payload=Object.assign(rtPayload(chosen,null),{proposal:routeId});rtState=null;rtPick=null;rtBarRemove();if(rtG)rn(rtG);Ne(()=>{let nodes=new Map;function nodeAt(x,y,kind,extra){let k=(+x).toFixed(2)+","+(+y).toFixed(2);if(nodes.has(k)){let id=nodes.get(k);if(kind==="terminal")Object.assign(Q().nodes[id],{kind:"terminal"},extra||{});return id}let id=mr(kind,+x,+y,Object.assign({sys,routeId},extra||{}));nodes.set(k,id);cdMark("node:"+G+"|"+id,"Jarvis (accepted)");return id}let srcId=anchor&&Q().nodes[anchor]?anchor:nodeAt(src.x,src.y,"source",{name:"Route"});if(Q().nodes[srcId])cdMark("node:"+G+"|"+srcId,"Jarvis (accepted)");for(let s of v.result.segments||[]){let a=nodeAt(s.a[0],s.a[1],"joint",{}),b=nodeAt(s.b[0],s.b[1],"joint",{}),id=Lr(a,b);if(id){Q().segs[id].routeId=routeId;cdMark("seg:"+G+"|"+id,"Jarvis (accepted)")}}for(let t of v.result.terminals||[]){let room=rooms.find(rm=>rm.id===t.roomId||rm.no===t.roomId||rm.no===t.no);let flow=null;try{if(room){let q=Et(G,room,z());flow=sys==="ETA"?q.qEta:q.qSup}}catch(e){}nodeAt(t.x,t.y,"terminal",{roomId:room&&room.id,roomNo:room&&room.no,area:room&&room.area,flowOverride:flow>0?flow:null})}let near=null,bd=1.2;for(let id of nodes.values()){if(id===srcId)continue;let n=Q().nodes[id];if(!n)continue;let d=Math.hypot(n.x-src.x,n.y-src.y);if(d<bd&&d>.02){bd=d;near=id}}if(near){let id=Lr(near,srcId);if(id){Q().segs[id].routeId=routeId;cdMark("seg:"+G+"|"+id,"Jarvis (accepted)")}}fh();for(let id in Q().segs){let sg=Q().segs[id],a=Q().nodes[sg.a],b=Q().nodes[sg.b];if((a&&a.routeId===routeId)||(b&&b.routeId===routeId)){sg.routeId=routeId;cdMark("seg:"+G+"|"+id,"Jarvis (accepted)")}}});cdPush({wt:"g",diff:["Route "+chosen,rtLine(v.metrics||{})]},{result:"accepted",routing:payload});me("Route accepted — "+rtLine(v.metrics||{}))}
function rtAskReject(){if(!rtState&&!prState)return;prState?prDiscard(null,!0):rtDiscard(null,!0);if(typeof whyOptional==="function")whyOptional()}
function rtDiscard(reason,log){let old=document.getElementById("cdwhy");old&&old.remove();if(log&&rtState){let kind=rtState.kind||"rooms";let title=kind==="storey"?"Route storey rejected":kind==="fix"?"Fix rejected":kind==="reroute"?"Reroute rejected":"Route rooms rejected";let routing=kind==="storey"?rsPayload(rtState.jobs||[],reason||null):Object.assign(rtPayload(null,reason||null),{kind:kind});cdPush({wt:"g",diff:[title]},{result:"rejected",reason:reason||null,routing:routing})}rtState=null;rtPick=null;rtGen++;if(At==="rtpick")Vt("select");rtBarRemove();if(rtG)rn(rtG);try{Be()}catch(e){}me(reason?"Route rejected":"Route discarded")}
function rtEditLog(e){try{let before=JSON.parse(e.before),st=before.storeys&&before.storeys[G];if(!st)return;let beforeN=st.nodes||{},afterN=Q().nodes,diffs=[];for(let id in afterN){let a=afterN[id],b=beforeN[id];if(!a||!a.routeId||!b)continue;if(Math.abs(a.x-b.x)>.001||Math.abs(a.y-b.y)>.001)diffs.push({id,routeId:a.routeId,before:[b.x,b.y],after:[a.x,a.y]})}if(!diffs.length)return;cdPush({wt:"g",diff:diffs.slice(0,6).map(d=>d.id+" moved")},{result:"edited",routing:{proposal:diffs[0].routeId,storey:G,geometry:diffs.slice(0,40)},delta:{nodes:diffs.slice(0,40)}})}catch(err){}}
function rtSys(s){s=s||Vn;if(s==="ZUL"||s==="supply")return"SUP";if(s==="ABL"||s==="extract")return"ETA";if(s==="AUL")return"ODA";if(s==="FOL")return"EHA";return s}
function rtIds(rooms){let ids;if(!rooms||rooms==="selection")ids=rtTargetIds();else if(Array.isArray(rooms))ids=rooms.map(String);else ids=String(rooms).split(/[,\s]+/).map(x=>x.trim()).filter(Boolean);if(!window.__scopeRoom)return ids;let data=$e[G]&&$e[G].data&&$e[G].data.rooms||[];return ids.filter(id=>{let r=data.find(rm=>String(rm.id)===String(id)||String(rm.no)===String(id));return !!r&&window.__scopeRoom(G,r)})}
function rtAhuId(riser){if(!riser)return null;if(riser.ahuId)return riser.ahuId;if(!riser.shaftId){let a=(z().ahus||[])[0];return a?a.id:null}let sh=(z().shafts||[]).find(s=>s.id===riser.shaftId);return sh&&sh.ahuId||((z().ahus||[])[0]&&z().ahus[0].id)||null}
function rtAhuRooms(ahuId,sys){if(!ahuId)return[];let bag=z(),map=sys==="ETA"&&bag.roomAssignmentEta&&Object.keys(bag.roomAssignmentEta).length?bag.roomAssignmentEta:bag.roomAssignment||{},rooms=$e[G]&&$e[G].data&&$e[G].data.rooms||[],ids=[];for(let r of rooms)if(map[dt(G,r)]===ahuId&&(!window.__scopeRoom||window.__scopeRoom(G,r)))ids.push(r.id||r.no);return ids}
function rtSelectRooms(ids){let rooms=$e[G]&&$e[G].data&&$e[G].data.rooms||[],keys=[];for(let id of ids){let r=rooms.find(rm=>rm.id===id||rm.no===id);r&&keys.push(dt(G,r))}if(keys.length)tt=new Set(keys)}
function rtRisersOnShaft(shaftId,sys){let out=[];for(let id in ce.risers){let r=ce.risers[id];if(!r||r.shaftId!==shaftId||r.sys!==sys)continue;if(r.storeys&&r.storeys.length&&!r.storeys.includes(G))continue;let nodeId=null,node=null;for(let nid in Q().nodes){let n=Q().nodes[nid];if(n&&n.kind==="riser"&&n.riserId===id){nodeId=nid;node=n;break}}if(!node)continue;out.push({riser:r,nodeId,x:node.x,y:node.y,z:node.z,shaftId,sys:r.sys})}return out}
function rtShaftChoices(sys){let out=[];for(let sh of z().shafts||[]){if(sh.status==="ignored")continue;if(sh.storeys&&sh.storeys.length&&!sh.storeys.includes(G))continue;if(rtRisersOnShaft(sh.id,sys).length)out.push(sh)}return out}
function rtFromRiser(riser,sys,nodeId){if(!riser){me("No riser");return null}if(riser.storeys&&riser.storeys.length&&!riser.storeys.includes(G)){me("Riser does not serve this storey");return null}let node=nodeId?Q().nodes[nodeId]:null,nid=nodeId||null;if(!node){for(let id in Q().nodes){let n=Q().nodes[id];if(n&&n.kind==="riser"&&n.riserId===riser.id){node=n;nid=id;break}}}if(!node){me("No connection on this storey");return null}return{riser,nodeId:nid,x:node.x,y:node.y,z:node.z,shaftId:riser.shaftId||null,sys:riser.sys||sys}}
function rtAskBar(title,items,onPick){let el=rtBar();el.innerHTML="";let note=document.createElement("div");note.style.cssText="flex:1 0 100%;color:#334";note.textContent=title;el.appendChild(note);items.slice(0,4).forEach(it=>{let b=document.createElement("button");b.type="button";b.textContent=it.label;b.style.cssText="font:inherit;padding:6px 8px;border:1px solid #d5dbe3;border-radius:8px;background:#fff;cursor:pointer";b.onclick=()=>onPick(it);el.appendChild(b)})}
function rtFromShaft(sh,sys,opts){let list=rtRisersOnShaft(sh.id,sys);if(!list.length){me("No "+((fn[sys]&&fn[sys].label)||sys).toLowerCase()+" riser in this shaft");return null}if(list.length===1)return list[0];if(opts&&opts.fromChat)return{ask:!0,askResult:{ask:{q:"Which riser?",q_de:"Welche Steigleitung?",options:list.slice(0,4).map(it=>({label:it.riser.name||it.riser.id,calls:[{name:"route_rooms",args:{source:it.riser.id,rooms:opts.rooms||"selection",airType:it.sys}}]}))}}};rtAskBar("Which riser?",list.map(it=>({label:it.riser.name||it.riser.id,item:it})),ch=>{rtLaunch(ch.item,rtTargetIds(),ch.item.sys,!1,"selection")});return null}
function rtPickSource(opts,sys){if(opts.source&&opts.source!=="selection"){let id=String(opts.source);if(ce.risers[id])return rtFromRiser(ce.risers[id],ce.risers[id].sys||sys);let sh=(z().shafts||[]).find(s=>s.id===id||s.name===id);if(sh)return rtFromShaft(sh,sys,opts);let n=Q().nodes[id];if(n&&n.kind==="riser")return rtFromRiser(ce.risers[n.riserId],n.sys||sys,n.id);if(n&&n.kind==="source")return{x:n.x,y:n.y,nodeId:id,sys:n.sys||sys,shaftId:null,riser:null};me("Unknown source");return null}if(ve&&ve.type==="node"){let n=Q().nodes[ve.id];if(n&&n.kind==="riser")return rtFromRiser(ce.risers[n.riserId],n.sys||sys,n.id);if(n&&n.kind==="source")return{x:n.x,y:n.y,nodeId:n.id,sys:n.sys||sys,shaftId:null,riser:null}}if(ve&&ve.type==="shaft"){let sh=(z().shafts||[]).find(s=>s.id===ve.id);if(sh)return rtFromShaft(sh,sys,opts)}if(opts.fromChat){let choices=rtShaftChoices(sys);if(!choices.length){me("No riser for this air type");return null}if(choices.length===1)return rtFromShaft(choices[0],sys,opts);return{ask:!0,askResult:{ask:{q:"Which shaft?",q_de:"Welcher Schacht?",options:choices.slice(0,4).map(sh=>({label:sh.name||sh.id,calls:[{name:"route_rooms",args:{source:sh.id,rooms:opts.rooms||"selection",airType:sys}}]}))}}}}Vt("rtpick");me("Click the source");rtPick={targets:rtIds(opts.rooms),sys,src:null,fromChat:!1};return null}
function rtLaunch(got,targetIds,sys,fromChat,roomsArg){if(!got)return fromChat?{posted:!0}:void 0;if(got.ask)return got.askResult;targetIds=(targetIds||[]).slice();if(got.riser){let ahu=rtAhuId(got.riser);if(!ahu){me("This riser has no AHU");return fromChat?{error:"no AHU",summary:"This riser has no AHU.",summary_de:"Diese Steigleitung hat kein RLT-Gerät.",posted:!0}:void 0}let pre=rtAhuRooms(ahu,got.sys||sys);if(fromChat&&(roomsArg==null||roomsArg==="")&&targetIds.length&&pre.length){let same=targetIds.length===pre.length&&targetIds.every(id=>pre.includes(id));if(!same)return{ask:{q:"Which rooms?",q_de:"Welche Räume?",options:[{label:"Selection ("+targetIds.length+")",calls:[{name:"route_rooms",args:{source:got.riser.id,rooms:"selection",airType:got.sys}}]},{label:ahu+" ("+pre.length+")",calls:[{name:"route_rooms",args:{source:got.riser.id,rooms:pre.join(","),airType:got.sys}}]}]}}}if(!targetIds.length&&pre.length){rtSelectRooms(pre);targetIds=pre.slice()}}if(!targetIds.length){let msg=window.__scopePartial&&window.__scopePartial()?"No rooms in scope on this storey.":"Select the rooms to route";me(msg);return fromChat?{error:"no rooms",summary:msg,posted:!0}:void 0}rtPick={targets:targetIds,sys:got.sys||sys,shaftId:got.shaftId||null,src:{x:got.x,y:got.y},anchorId:got.nodeId||null,fromChat:!!fromChat};rtRun();return fromChat?{posted:!0}:void 0}
function rtStart(opts){opts=opts||{};if(!rtEngine()){me("Routing engine still loading");return opts.fromChat?{posted:!0,error:"loading"}:void 0}if(window.__scopeStorey&&!window.__scopeStorey(G)){me("This storey is outside the scope.");return opts.fromChat?{posted:!0,error:"scope",summary:"This storey is outside the scope."}:void 0}if(prState){prState=null;rtBarRemove();if(rtG)rn(rtG)}let sys=rtSys(opts.airType||Vn),targets=rtIds(opts.rooms),got=rtPickSource(opts,sys);if(!got)return opts.fromChat?{posted:!0}:void 0;return rtLaunch(got,targets,sys,!!opts.fromChat,opts.rooms)}
function rtClick(t){if(!rtPick)return;let sys=rtPick.sys||Vn,hit=typeof wv==="function"?wv(t):null;if(hit&&hit.type==="shaft"){let sh=(z().shafts||[]).find(s=>s.id===hit.id);Vt("select");let got=sh&&rtFromShaft(sh,sys,{fromChat:!1,rooms:"selection"});if(got&&!got.ask)rtLaunch(got,rtPick.targets&&rtPick.targets.length?rtPick.targets:rtTargetIds(),got.sys||sys,!1,"selection");return}if(hit&&hit.type==="node"){let n=Q().nodes[hit.id];if(n&&n.kind==="riser"){Vt("select");let got=rtFromRiser(ce.risers[n.riserId],n.sys||sys,n.id);if(got)rtLaunch(got,rtPick.targets&&rtPick.targets.length?rtPick.targets:rtTargetIds(),got.sys||sys,!1,"selection");return}}let p=Nt(t,0);if(!p)return;rtPick.src={x:p.x,y:p.y};rtPick.anchorId=null;Vt("select");if(!rtPick.targets||!rtPick.targets.length){me("Select the rooms to route");return}rtRun()}
function rtCent(r){if(r.c&&isFinite(+r.c[0]))return r.c;let p=r.pts||[],x=0,y=0;for(let q of p){x+=q[0];y+=q[1]}return p.length?[x/p.length,y/p.length]:[0,0]}
function rtFlow(st,room,sys){try{let q=Et(st,room,z());return sys==="ETA"||sys==="EHA"?q.qEta||0:q.qSup||0}catch(e){return 0}}
function prRooms(sh,ahuId,sys){let out=[],bag=z();for(let st of sh.storeys||[]){let data=$e[st]&&$e[st].data;if(!data)continue;let zones=(bag.zones&&bag.zones[st]||[]).filter(zn=>zn.shaftId===sh.id),zone=zones.length?new Set(zones.flatMap(zn=>zn.rooms||[])):null;let map=sys==="ETA"&&bag.roomAssignmentEta&&Object.keys(bag.roomAssignmentEta).length?bag.roomAssignmentEta:bag.roomAssignment||{};for(let r of data.rooms||[]){if(map[dt(st,r)]!==ahuId)continue;if(zone&&!zone.has(r.no)&&!zone.has(r.id))continue;out.push({st,r})}}return out}
function prInside(sh,span,x,y){for(let st of span){let at=shaftAt(sh,st),poly=at.outline&&at.outline.length>=3?at.outline:null;if(!poly){let dx=at.x-sh.x,dy=at.y-sh.y;poly=(sh.outline||[]).map(p=>[p[0]+dx,p[1]+dy])}if(!poly||poly.length<3||!Sn(x,y,poly))return!1}return!0}
function prPoint(sh,span){if(prInside(sh,span,sh.x,sh.y))return{x:+sh.x.toFixed(3),y:+sh.y.toFixed(3)};let poly=sh.outline||[];if(poly.length<3)return null;let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;for(let p of poly){if(p[0]<x0)x0=p[0];if(p[0]>x1)x1=p[0];if(p[1]<y0)y0=p[1];if(p[1]>y1)y1=p[1]}let best=null,bd=1e9;for(let y=y0;y<=y1+1e-6;y+=.3)for(let x=x0;x<=x1+1e-6;x+=.3){if(!prInside(sh,span,x,y))continue;let d=Math.hypot(x-sh.x,y-sh.y);if(d<bd){bd=d;best={x:+x.toFixed(3),y:+y.toFixed(3)}}}return best}
function prScore(ahuId,sys){let bag=z(),ahu=(bag.ahus||[]).find(a=>a.id===ahuId);if(!ahu)return[];let servedSt=new Set();let map=sys==="ETA"&&bag.roomAssignmentEta&&Object.keys(bag.roomAssignmentEta).length?bag.roomAssignmentEta:bag.roomAssignment||{};for(let k in map)if(map[k]===ahuId)servedSt.add(String(k).split("|")[0]);let shafts=(bag.shafts||[]).filter(sh=>sh.status!=="ignored"&&(sh.storeys||[]).some(st=>servedSt.has(st)));let zoned=shafts.some(sh=>prRooms(sh,ahuId,sys).length);let made=[];for(let sh of shafts){if(Object.values(ce.risers).some(r=>r.shaftId===sh.id&&r.sys===sys))continue;let rooms=prRooms(sh,ahuId,sys);if(!rooms.length&&!zoned){for(let st of sh.storeys||[]){if(!servedSt.has(st))continue;let data=$e[st]&&$e[st].data;if(!data)continue;for(let r of data.rooms||[])if(map[dt(st,r)]===ahuId)rooms.push({st,r})}}rooms=rooms.filter(o=>!window.__scopeStorey||window.__scopeStorey(o.st)&&(!window.__scopeRoom||window.__scopeRoom(o.st,o.r)));if(!rooms.length)continue;let idx=rooms.map(o=>ke.indexOf(o.st)).filter(i=>i>=0);if(!idx.length)continue;let i0=Math.min(...idx),i1=Math.max(...idx);let span=ke.slice(i0,i1+1).filter(st=>(sh.storeys||[]).includes(st));if(!span.length)continue;let pt=prPoint(sh,span);if(!pt)continue;let flow=0,run=0;for(let o of rooms){flow+=rtFlow(o.st,o.r,sys);let c=rtCent(o.r),at=shaftAt(sh,o.st);run+=Math.hypot(c[0]-at.x,c[1]-at.y)}if(!(flow>0))continue;let sized=Jf(flow,ce.settings),need=sized.w*sized.h,used=0;for(let r of Object.values(ce.risers)){if(r.shaftId!==sh.id||r.sys===sys)continue;let w=r.wMm?r.wMm/1e3:ce.settings.minW||.2,h=r.hMm?r.hMm/1e3:w;used+=w*h}let area=+sh.areaM2||0;if(!(area>0))continue;let util=(used+need)/area;if(util>1)continue;let drift=0;for(let a of span)for(let b of span){let pa=shaftAt(sh,a),pb=shaftAt(sh,b);drift=Math.max(drift,Math.hypot(pa.x-pb.x,pa.y-pb.y))}let pens=Math.max(0,span.length-1);let raw=run+util*40+pens*2+drift*8;made.push({id:sh.id,label:sh.name||sh.id,shaftId:sh.id,x:pt.x,y:pt.y,storeys:span,runM:+run.toFixed(1),util:+util.toFixed(3),pens,drift:+drift.toFixed(2),flow:Math.round(flow),raw,ahuAt:ke.indexOf(ahu.storey)<=i0?"bottom":"top"})}made.sort((a,b)=>a.raw-b.raw);made=made.slice(0,3);let lo=made.length?made[0].raw:0,hi=made.length?made[made.length-1].raw:0;for(let v of made)v.score=hi===lo?100:Math.round(100*(hi-v.raw)/(hi-lo));return made}
function prPaint(){if(!prState)return;let el=rtBar(),v=prState.variants[prState.i];el.innerHTML="";let note=document.createElement("div");note.style.cssText="flex:1 0 100%;color:#334";note.textContent=v.runM+" m · "+Math.round(v.util*100)+"% · "+v.pens+" penetrations";el.appendChild(note);prState.variants.forEach((item,idx)=>{let card=document.createElement("button");card.type="button";card.style.cssText="text-align:left;font:inherit;padding:6px 8px;border:1px solid "+(idx===prState.i?"#18B6D6":"#d5dbe3")+";border-radius:8px;background:"+(idx===prState.i?"#f3fbfd":"#fff")+";cursor:pointer;min-width:140px";card.innerHTML="<b>"+oe(item.label)+"</b><div>"+item.runM+" m · "+Math.round(item.util*100)+"% · "+item.pens+" pen</div><div>"+(item.drift<.05?"plumb":item.drift+" m drift")+" · score "+item.score+" · Accept</div>";card.onmouseenter=()=>{if(!prState||prState.i===idx)return;prState.i=idx;prPaint();try{Be()}catch(e){}};card.onclick=()=>{if(!prState)return;prState.i=idx;prAccept()};el.appendChild(card)});let rej=document.createElement("button");rej.type="button";rej.textContent="Reject";rej.style.cssText="font:inherit;padding:6px 8px;border:1px solid #d5dbe3;border-radius:8px;background:#fff;cursor:pointer";rej.onclick=()=>rtAskReject();el.appendChild(rej)}
function prDraw(){if(!prState)return;let v=prState.variants[prState.i];if(!v)return;let mat=()=>new ar({color:Ea,dashSize:.35,gapSize:.16,transparent:!0,opacity:.85});if(Ft==="3d"){let z0=Infinity,z1=-Infinity;for(let st of v.storeys||[]){let fl=$e[st];if(!fl)continue;let zc=fl.OKFF+an(fl).duct+(typeof ii==="function"?ii(st):0);if(zc<z0)z0=zc;if(zc>z1)z1=zc}if(z1>z0){let line=new ai(new kt().setFromPoints([Oe(v.x,v.y,z0),Oe(v.x,v.y,z1)]),mat());line.computeLineDistances();rtG.add(line)}}let fl=$e[G],y=Ft==="2d"?gt+.08:(fl?fl.OKFF+an(fl).duct:Xt()),d=.4;for(let seg of [[[v.x-d,v.y],[v.x+d,v.y]],[[v.x,v.y-d],[v.x,v.y+d]]]){let line=new ai(new kt().setFromPoints([Oe(seg[0][0],seg[0][1],y),Oe(seg[1][0],seg[1][1],y)]),mat());line.computeLineDistances();rtG.add(line)}}
function prPayload(chosen,reason){return{kind:"propose-risers",storey:G,ahuId:prState&&prState.ahuId,airType:prState&&prState.sys,rules:rtActiveRules(),variants:(prState&&prState.variants||[]).map(v=>({label:v.label,shaftId:v.shaftId,score:v.score,runM:v.runM,util:v.util,penetrations:v.pens,align:v.drift,flow:v.flow})),chosen:chosen||null,rejected:reason||null}}
function prAccept(){if(!prState)return;if(fe&&fe.kind==="model"){me("Accept or reject the open preview first");return}let v=prState.variants[prState.i],sys=prState.sys,ahuId=prState.ahuId,sh=(z().shafts||[]).find(s=>s.id===v.shaftId);if(!sh){me("Shaft missing");return}let label=v.label,payload=Object.assign(prPayload(label,null),{}),prop="PR"+Date.now().toString(36);prState=null;rtBarRemove();if(rtG)rn(rtG);Ne(()=>{let id=ni("R"),versatz={};for(let st of v.storeys||[]){let at=shaftAt(sh,st);versatz[st]={dx:+(-(at.x-sh.x)).toFixed(3),dy:+(-(at.y-sh.y)).toFixed(3)}}ce.risers[id]={id,name:(sh.name||sh.id)+" "+(sys==="SUP"?"ZUL":sys==="ETA"?"ABL":sys),sys,x:v.x,y:v.y,storeys:[],ahuAt:v.ahuAt||"bottom",shaftId:sh.id,versatz};za(id,v.storeys);Yl(id,(n,st)=>{n.routeId=prop;if($e[st])n.z=+(vI(st)).toFixed(3);cdMark("node:"+st+"|"+n.id,"Jarvis (accepted)")});payload.proposal=prop;payload.riserId=id});cdPush({wt:"e",diff:["Riser "+label,v.runM+" m · "+Math.round(v.util*100)+"%"]}, {result:"accepted",routing:payload});me("Riser accepted — "+label)}
function prDiscard(reason,log){let old=document.getElementById("cdwhy");old&&old.remove();if(log&&prState)cdPush({wt:"e",diff:["Propose risers rejected"]},{result:"rejected",reason:reason||null,routing:prPayload(null,reason||null)});prState=null;rtBarRemove();if(rtG)rn(rtG);try{Be()}catch(e){}me(reason?"Riser rejected":"Riser discarded")}
function prStart(opts){opts=opts||{};if(!(z().shafts||[]).some(s=>s&&s.status!=="ignored")){me("Add a shaft first (Shaft tool)");return opts.fromChat?{posted:!0,error:"no shaft",summary:"Add a shaft first (Shaft tool)."}:void 0}rtState=null;rtPick=null;rtGen++;if(typeof At!=="undefined"&&At==="rtpick")Vt("select");rtBarRemove();if(rtG)rn(rtG);let sys=rtSys(opts.airType||Vn),ahus=z().ahus||[];if(!ahus.length){me("No AHU");return opts.fromChat?{error:"no AHU",summary:"No AHU.",posted:!0}:void 0}let ahuId=opts.ahuId;if(!ahuId){if(ahus.length===1)ahuId=ahus[0].id;else if(opts.fromChat)return{ask:{q:"Which AHU?",q_de:"Welches RLT-Gerät?",options:ahus.slice(0,4).map(a=>({label:a.id+" · "+(a.name||""),calls:[{name:"propose_risers",args:{ahuId:a.id,airType:sys}}]}))}};else{rtAskBar("Which AHU?",ahus.slice(0,4).map(a=>({label:(a.name||a.id),id:a.id})),it=>prStart({ahuId:it.id,airType:sys}));return}}let made=prScore(ahuId,sys);if(!made.length){me("No shaft can take this riser");return opts.fromChat?{error:"none",summary:"No shaft can take this riser.",posted:!0}:void 0}prState={variants:made,i:0,ahuId,sys,fromChat:!!opts.fromChat};prPaint();try{Be()}catch(e){}if(opts.fromChat){let b=made[0];try{Rs("jarvis",b.label+": "+b.runM+" m, "+Math.round(b.util*100)+"%, "+b.pens+" penetrations")}catch(e){}return{posted:!0}}}
function rtSelfTest(){let JR=rtEngine();if(!JR){me("Routing engine still loading");return}let rows;try{rows=JR.runSelfTest()}catch(e){me("Self-test failed");return}let line=rows.map(r=>(r.pass?"PASS ":"FAIL ")+r.name).join(" · ");me(line);console.log("routing self-test",rows)}
function rsCol(i){return [0x7c5cbf,0xd46a2c,0x1aa5a5,0xc2185b,0x5b6ee1,0x6b8f3a][i%6]}
function rsCent(r){if(r&&r.c&&isFinite(+r.c[0]))return r.c;let p=r&&r.pts||[],x=0,y=0;if(!p.length)return [0,0];for(let q of p){x+=q[0];y+=q[1]}return [x/p.length,y/p.length]}
function rsTrunkPoint(trunk,ids){let rooms=$e[G]&&$e[G].data&&$e[G].data.rooms||[],x=0,y=0,n=0;for(let id of ids){let r=rooms.find(rm=>rm.id===id||rm.no===id);if(!r)continue;let c=rsCent(r);x+=c[0];y+=c[1];n++}if(!n||!trunk.pts||!trunk.pts.length)return trunk&&trunk.pts&&trunk.pts[0]?{x:trunk.pts[0][0],y:trunk.pts[0][1]}:{x:0,y:0};x/=n;y/=n;let best={x:trunk.pts[0][0],y:trunk.pts[0][1]},bd=1e9;for(let i=1;i<trunk.pts.length;i++){let a=trunk.pts[i-1],b=trunk.pts[i],dx=b[0]-a[0],dy=b[1]-a[1],l2=dx*dx+dy*dy||1,t=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/l2)),px=a[0]+t*dx,py=a[1]+t*dy,d=Math.hypot(px-x,py-y);if(d<bd){bd=d;best={x:px,y:py}}}return best}
function rsDistTrunk(x,y,trunk){if(!trunk||!trunk.pts)return 99;let bd=99;for(let i=1;i<trunk.pts.length;i++){let a=trunk.pts[i-1],b=trunk.pts[i],dx=b[0]-a[0],dy=b[1]-a[1],l2=dx*dx+dy*dy||1,t=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/l2));bd=Math.min(bd,Math.hypot(a[0]+t*dx-x,a[1]+t*dy-y))}return bd}
function rsNeed(r,sys){try{let q=Et(G,r,z());return sys==="ETA"||sys==="EHA"?(q.qEta||0):(q.qSup||0)}catch(e){return 0}}
function rsBlocks(input,jobs,self){let rooms=$e[G]&&$e[G].data&&$e[G].data.rooms||[];input.blocked=input.blocked||[];let mine=new Set((self&&self.rooms||[]).map(String));for(let job of jobs){if(job===self)continue;if(self&&job.zone&&self.zone&&job.zone.id===self.zone.id)continue;if(self&&job.shaft&&self.shaft&&job.shaft.id&&job.shaft.id===self.shaft.id)continue;for(let no of job.zone.rooms||[]){if(mine.has(String(no)))continue;let r=rooms.find(rm=>String(rm.no)===String(no)||String(rm.id)===String(no));if(!r||!r.pts||r.pts.length<3)continue;if(/flur|corridor|gang|korridor|diele|foyer|halle/i.test((r.name||"")+" "+(r.use||"")))continue;input.blocked.push(r.pts.map(p=>[+p[0],+p[1]]))}}}
function rsRoute(input,cb){let w=new Worker("routing/worker.js?v=11",{type:"module"}),done=0,timer=setTimeout(()=>{if(done)return;done=1;w.terminate();cb(null,"timeout")},45000);w.onmessage=ev=>{if(done)return;done=1;clearTimeout(timer);w.terminate();if(!ev.data||!ev.data.ok)cb(null,(ev.data&&ev.data.error)||"fail");else cb(ev.data.variants||[])};w.onerror=()=>{if(done)return;done=1;clearTimeout(timer);w.terminate();cb(null,"fail")};w.postMessage(input)}
function rsWant(r,sys){if(!r)return false;try{if(typeof isStairOrLift==="function"&&isStairOrLift(r))return false}catch(e){}if(/schacht|shaft|kern|core/i.test((r.name||"")+" "+(r.no||"")))return false;if(rsNeed(r,sys)>1)return true;try{if(z().roomAssignment[dt(G,r)])return true}catch(e){}try{var bag=ce.storeys&&ce.storeys[G];if(bag&&bag.nodes)for(var id in bag.nodes){var n=bag.nodes[id];if(n&&n.kind==="terminal"&&(n.roomId===r.id||String(n.roomNo)===String(r.no))&&(!sys||!n.sys||n.sys===sys))return true}}catch(e){}return false}
function rsEnsureZones(){var cons=z(),existing=(cons.zones&&cons.zones[G])||[];if(existing.length)return{zones:existing,made:false,nShaft:0,nRiser:0};var rooms=$e[G]&&$e[G].data&&$e[G].data.rooms||[];var shafts=(cons.shafts||[]).filter(function(s){return s&&s.status!=="ignored"&&s.storeys&&s.storeys.includes(G)});var zones=[];try{zones=eu(G,rooms,cons)||[]}catch(e){zones=[]}if(!zones.length&&shafts.length){var sys=rtSys(typeof Vn!=="undefined"?Vn:"SUP");var useful=rooms.filter(function(r){return rsWant(r,sys)});if(useful.length){var built=shafts.map(function(s){return{id:"Z-"+G+"-"+s.id,shaftId:s.id,rooms:[],status:"suggested"}});useful.forEach(function(r){var a=0,best=1e9;shafts.forEach(function(s,i){var p=shaftAt(s,G),d=Math.hypot((r.c?r.c[0]:0)-p.x,(r.c?r.c[1]:0)-p.y);if(d<best){best=d;a=i}});built[a].rooms.push(r.no||r.id)});zones=built.filter(function(zn){return zn.rooms.length})}}var nRiser=0;if(!zones.length&&!shafts.length){var sy0=rtSys(typeof Vn!=="undefined"?Vn:"SUP"),bag={},list=[];["SUP","ETA","ODA","EHA"].forEach(function(sy){var free=typeof rsFreeOnStorey==="function"?rsFreeOnStorey(sy):[];free.forEach(function(g){if(!g||g.shaftId||bag[g.riser.id])return;bag[g.riser.id]=1;list.push(g)})});nRiser=list.length;if(list.length){var useful2=rooms.filter(function(r){return rsWant(r,sy0)});var built2=list.map(function(g){return{id:"Z-"+G+"-"+g.riser.id,shaftId:null,riserId:g.riser.id,rooms:[],status:"suggested"}});useful2.forEach(function(r){var a=0,best=1e9,cx=r.c?r.c[0]:0,cy=r.c?r.c[1]:0;list.forEach(function(g,i){var d=Math.hypot(cx-g.x,cy-g.y);if(d<best){best=d;a=i}});built2[a].rooms.push(r.no||r.id)});zones=built2.filter(function(zn){return zn.rooms.length})}}return{zones:zones,made:!!zones.length,nShaft:shafts.length,nRiser:nRiser}}
function rsStart(opts){opts=opts||{};if(!rtEngine()){me("Routing engine still loading");return opts.fromChat?{posted:!0,error:"loading"}:void 0}let st=opts.storey&&opts.storey!=="active"?opts.storey:G;if($e[st]&&st!==G)Yt(st);if(window.__scopeStorey&&!window.__scopeStorey(G)){me("This storey is outside the scope.");return opts.fromChat?{error:"scope",summary:"This storey is outside the scope.",posted:!0}:void 0}let sys=rtSys(opts.airType||Vn);rtState=null;if(typeof prState!=="undefined")prState=null;let token=++rtGen;rtBarRemove();if(rtG)rn(rtG);let pack=rsEnsureZones(),zones=pack.zones||[];window.__rsSynth=pack.made?zones.map(function(zn){return Object.assign({},zn,{status:"suggested"})}):null;if(!zones.length){let msg=pack.nShaft||pack.nRiser?"Nothing on this storey has supply or extract yet. Give a room air, or place a terminal, then Route storey.":"Add a shaft or a riser, then Route storey connects it to the rooms.";me(msg);return opts.fromChat?{error:"no route",summary:msg,posted:!0}:void 0}if(pack.made)me("Routing "+G+" from the riser to the rooms that already have supply, an AHU or a terminal.");let rooms=$e[G].data.rooms||[],inZ=new Set();for(let zn of zones)for(let no of zn.rooms||[])inZ.add(String(no));let unzoned=[];for(let r of rooms){if(window.__scopeRoom&&!window.__scopeRoom(G,r))continue;if(inZ.has(String(r.no))||inZ.has(String(r.id)))continue;if(rsWant(r,sys))unzoned.push(r.no||r.id)}let systems=[sys];if(systems.indexOf("SUP")<0)systems.push("SUP");if(systems.indexOf("ETA")<0)systems.push("ETA");let jobs=[];for(let zn of zones){let scopeSkip=!!(window.__scopeZone&&!window.__scopeZone(G,zn));let sh=(z().shafts||[]).find(s=>s.id===zn.shaftId)||null;let trunk=(z().trunks||[]).find(t=>t.storey===G&&sh&&t.shaftId===zn.shaftId&&t.pts&&t.pts.length>=2&&t.status!=="ignored"&&t.kind==="storey-main");for(let sy of systems){let risers=sh?rtRisersOnShaft(sh.id,sy):[];if(!risers.length&&zn.riserId&&ce.risers[zn.riserId]&&ce.risers[zn.riserId].sys===sy){let got=rtFromRiser(ce.risers[zn.riserId],sy);if(got)risers=[got]}if(!risers.length&&!sh){let near=typeof rsFreeOnStorey==="function"?rsFreeOnStorey(sy):[];if(near.length)risers=[near[0]]}let ids=[];for(let no of zn.rooms||[]){let r=rooms.find(rm=>String(rm.no)===String(no)||String(rm.id)===String(no));if(r&&(!window.__scopeRoom||window.__scopeRoom(G,r))&&rsServe(r,sy))ids.push(r.id||r.no)}if(!ids.length)continue;let plan=sh&&!risers.length&&typeof rsPlanPoint==="function"?rsPlanPoint(sh,sy):null;jobs.push({zone:zn,shaft:sh,sys:sy,riser:risers[0]||null,plan:plan,rooms:ids,trunk:trunk||null,variants:null,i:0,err:scopeSkip?"out of scope":(!risers.length&&!plan&&!trunk)?"no riser":null,src:null})}}if(!jobs.length){me("Nothing to route on "+G+".");return opts.fromChat?{error:"no route",summary:"Nothing to route on "+G+".",posted:!0}:void 0}rtBusyBar();rsStep(jobs,0,sys,!!opts.fromChat,unzoned,token);return opts.fromChat?{posted:!0}:void 0}
function rsStep(jobs,i,sys,fromChat,unzoned,token){if(token!==rtGen)return;if(i>=jobs.length){rtState={kind:"storey",jobs,sys,unzoned,fromChat,i:0,synthZones:window.__rsSynth||null};if(fromChat){let bits=jobs.filter(j=>j.variants&&j.variants[0]).map(j=>{let m=j.variants[0].metrics||{};return (j.zone.id||"")+": "+(m.lengthM||0)+" m"+(m.dpPa!=null?" · "+$(m.dpPa,1)+" Pa":"")+(m.dpNote?" · "+m.dpNote:"")});try{Rs("jarvis",bits.length?bits.join(" · "):"No zone could be routed")}catch(e){}}rsPaint();try{Be()}catch(e){}return}let job=jobs[i];if(job.err){rsStep(jobs,i+1,sys,fromChat,unzoned,token);return}let src=job.riser?{x:job.riser.x,y:job.riser.y}:(job.plan?job.plan:(job.trunk?rsTrunkPoint(job.trunk,job.rooms):null));if(!src){job.err=rsFailWhy(job,"no riser");rsStep(jobs,i+1,sys,fromChat,unzoned,token);return}job.src=src;let input;try{input=rtBuildInput(src,job.rooms,job.shaft&&job.shaft.id)}catch(e){job.err="fail";rsStep(jobs,i+1,sys,fromChat,unzoned,token);return}rsBlocks(input,jobs,job);input.lane=job.sys==="ETA"||job.sys==="EHA"?0.42:-0.42;try{jmCoop(input,jobs,job)}catch(e){console.warn("coop",e)}try{rsAnnotate(input,job)}catch(e){}rsRoute(input, (vars,err)=>{if(token!==rtGen)return;if(!vars||!vars.length)job.err=rsFailWhy(job,err||"no route");else{try{rsDecorate(vars,job)}catch(e){}job.variants=vars};rsStep(jobs,i+1,sys,fromChat,unzoned,token)})}
function rsUnreachCount(list){
  var rooms=$e[G]&&$e[G].data&&$e[G].data.rooms||[],n=0,seen={};
  (list||[]).forEach(function(id){
    if(id==null||id===""||id==="__fix__")return;
    var r=rooms.find(function(rm){return rm.id===id||rm.no===id||String(rm.no)===String(id)||String(rm.id)===String(id)});
    if(!r||!r.c)return;
    if(/schacht|shaft|kern|core|flur|gang|korridor|corridor|hallway|treppe|stair|lift|aufzug/i.test((r.name||"")+" "+(r.no||"")+" "+(r.use||"")))return;
    try{if(typeof isStairOrLift==="function"&&isStairOrLift(r))return}catch(e){}
    var key=String(r.id||r.no);
    if(seen[key])return;
    seen[key]=1;
    n++;
  });
  return n;
}
function rsPaint(){if(!rtState||rtState.kind!=="storey")return;let el=rtBar();el.innerHTML="";let note=document.createElement("div");note.style.cssText="flex:1 0 100%;color:#334";note.textContent="Route storey"+(rtState.unzoned&&rtState.unzoned.length?" · no zone: "+rtState.unzoned.slice(0,8).join(", "):"");el.appendChild(note);rtState.jobs.forEach((job,idx)=>{let v=job.variants&&job.variants[job.i||0],m=v&&v.metrics||{},name=(job.sys==="ETA"?"ABL · ":job.sys==="SUP"?"ZUL · ":job.sys==="ODA"?"AUL · ":job.sys==="EHA"?"FOL · ":"")+((job.shaft&&job.shaft.name)||(job.zone&&job.zone.id)||"");let line=job.err||!v?(typeof rsFailWhy==="function"?rsFailWhy(job,job.err||"no route"):(job.err||"no route")):(rtLine(m)+((typeof rsUnreachCount==="function"?rsUnreachCount(v.result&&v.result.unreachable):((v.result.unreachable||[]).length))?" · "+rsUnreachCount(v.result.unreachable)+" unreachable":""));let card=document.createElement("button");card.type="button";card.style.cssText="text-align:left;font:inherit;padding:6px 8px;border:1px solid #d5dbe3;border-radius:8px;background:#fff;cursor:pointer;min-width:140px";card.innerHTML="<b>"+oe(name)+"</b><div>"+oe(line)+"</div>"+(v?"<div>Accept</div>":"");if(v)card.onclick=()=>rsAccept(idx);el.appendChild(card)});let all=document.createElement("button");all.type="button";all.textContent="Accept all";all.style.cssText="font:inherit;padding:6px 8px;border:1px solid #18B6D6;border-radius:8px;background:#f3fbfd;cursor:pointer";all.onclick=()=>rsAccept("all");el.appendChild(all);let rej=document.createElement("button");rej.type="button";rej.textContent="Reject";rej.style.cssText="font:inherit;padding:6px 8px;border:1px solid #d5dbe3;border-radius:8px;background:#fff;cursor:pointer";rej.onclick=()=>rtAskReject();el.appendChild(rej)}
function rsGhost(){let y=Ft==="2d"?gt+.08:(typeof Xt==="function"?Xt():2.6);rtState.jobs.forEach((job,idx)=>{let v=job.variants&&job.variants[job.i||0];if(!v)return;let mat=()=>new ar({color:rsCol(idx),dashSize:.4,gapSize:.18,transparent:!0,opacity:.85});for(let s of v.result.segments||[]){let line=new ai(new kt().setFromPoints([Oe(s.a[0],s.a[1],y),Oe(s.b[0],s.b[1],y)]),mat());line.computeLineDistances();rtG.add(line)}})}
function rsNearNode(x,y,trunk,shaftId){let best=null,bd=0.8;for(let id in Q().nodes){let n=Q().nodes[id];if(!n||n.kind==="terminal")continue;if(n.kind==="riser"){let r=ce.risers[n.riserId];if(r&&shaftId&&r.shaftId&&r.shaftId!==shaftId)continue}if(trunk&&rsDistTrunk(n.x,n.y,trunk)>0.7)continue;let d=Math.hypot(n.x-x,n.y-y);if(d<bd){bd=d;best=id}}return best}
function rsWrite(job,sys,salt){let v=job.variants[job.i||0];if(!v||!job.src)return;let routeId="RS"+Date.now().toString(36)+(salt==null?"":salt),src=job.src,rooms=$e[G].data.rooms||[],nodes=new Map();function nodeAt(x,y,kind,extra){if(kind!=="terminal"&&job.riser&&job.riser.nodeId&&Q().nodes[job.riser.nodeId]&&Math.hypot(x-job.riser.x,y-job.riser.y)<0.65)return job.riser.nodeId;if(kind==="terminal"&&extra&&extra.roomId){for(let id in Q().nodes){let n=Q().nodes[id];if(n&&n.kind==="terminal"&&n.sys===sys&&(n.roomId===extra.roomId||String(n.roomNo)===String(extra.roomNo)))return id}}let k=(+x).toFixed(2)+","+(+y).toFixed(2);if(nodes.has(k)){let id=nodes.get(k);if(kind==="terminal"&&Q().nodes[id]&&Q().nodes[id].kind==="joint")Object.assign(Q().nodes[id],{kind:"terminal"},extra||{});return id}let id=mr(kind,+x,+y,Object.assign({sys,routeId},extra||{}));nodes.set(k,id);cdMark("node:"+G+"|"+id,"Jarvis (accepted)");return id}let anchor=job.riser&&job.riser.nodeId&&Q().nodes[job.riser.nodeId]?job.riser.nodeId:rsNearNode(src.x,src.y,null,job.shaft&&job.shaft.id);let srcId=anchor||nodeAt(src.x,src.y,"joint",{});if(Q().nodes[srcId])cdMark("node:"+G+"|"+srcId,"Jarvis (accepted)");for(let s of v.result.segments||[]){let a=nodeAt(s.a[0],s.a[1],"joint",{}),b=nodeAt(s.b[0],s.b[1],"joint",{}),id=Lr(a,b);if(id){Q().segs[id].routeId=routeId;cdMark("seg:"+G+"|"+id,"Jarvis (accepted)")}}for(let t of v.result.terminals||[]){if(t.roomId==="__fix__")continue;let room=rooms.find(rm=>rm.id===t.roomId||rm.no===t.roomId||rm.no===t.no);nodeAt(t.x,t.y,"terminal",{roomId:room&&room.id,roomNo:room&&room.no})}let near=null,bd=8;for(let id of nodes.values()){if(id===srcId)continue;let n=Q().nodes[id];if(!n)continue;let d=Math.hypot(n.x-(job.riser?job.riser.x:src.x),n.y-(job.riser?job.riser.y:src.y));if(d<bd){bd=d;near=id}}if(near){let id=Lr(near,srcId);if(id){Q().segs[id].routeId=routeId;cdMark("seg:"+G+"|"+id,"Jarvis (accepted)")}}}
function rsPayload(jobs,reason){let pack=window.__i33?window.__i33():null;return {kind:"route-storey",storey:G,airType:rtState&&rtState.sys,unzoned:rtState&&rtState.unzoned||[],rules:pack&&pack.rules,weights:pack&&pack.weights,variants:(jobs||[]).map(j=>{let v=j.variants&&j.variants[j.i||0];return {zone:j.zone&&j.zone.id,label:v&&v.label,score:v&&v.score,badges:v&&v.badges||[],lengthM:v&&v.metrics&&v.metrics.lengthM,bends:v&&v.metrics&&v.metrics.bends,penetrations:v&&v.metrics&&v.metrics.penetrations,dpPa:v&&v.metrics&&v.metrics.dpPa,dpNote:v&&v.metrics&&v.metrics.dpNote||null,unreachable:v&&v.result&&v.result.unreachable||[],err:j.err||null}}),chosen:reason?null:"accepted",rejected:reason||null}}
function rsAccept(which){if(!rtState||rtState.kind!=="storey")return;if(fe&&fe.kind==="model"){me("Accept or reject the open preview first");return}let idxs=which==="all"?rtState.jobs.map((_,i)=>i).filter(i=>rtState.jobs[i].variants&&rtState.jobs[i].variants.length):[which];idxs=idxs.filter(i=>rtState.jobs[i]&&rtState.jobs[i].variants&&rtState.jobs[i].variants.length);if(!idxs.length){me("Nothing to accept");return}let jobs=idxs.map(i=>rtState.jobs[i]),sys=rtState.sys,payload=rsPayload(jobs,null);let synth=rtState.synthZones;Ne(()=>{if(synth&&synth.length)z().zones[G]=synth.map(function(zn){return Object.assign({},zn,{status:"confirmed"})});var sysDone={};for(let i=0;i<jobs.length;i++){var sy=jobs[i].sys||sys;try{rsBindJob(jobs[i],sy)}catch(e){}rsWrite(jobs[i],sy,i);sysDone[sy]=1}for(var sy in sysDone){try{rsRecordMain(sy)}catch(e){}}try{rsAssignServed()}catch(e){}});cdPush({wt:"g",diff:["Route storey"].concat(jobs.map(j=>j.zone.id||""))},{result:"accepted",routing:payload});if(which==="all"){rtState=null;rtBarRemove();if(rtG)rn(rtG)}else{rtState.jobs=rtState.jobs.filter((_,i)=>idxs.indexOf(i)<0);if(!rtState.jobs.length){rtState=null;rtBarRemove();if(rtG)rn(rtG)}else rsPaint()}try{Be()}catch(e){}me("Route storey accepted")}
function rrBox(x,y,s){s=s||0.4;return [[x-s,y-s],[x+s,y-s],[x+s,y+s],[x-s,y+s]]}
function rrRunOf(segId){let segs=Q().segs,nodes=Q().nodes,seg=segs[segId];if(!seg)return null;let bag=new Set([segId]);function deg(nid){let n=0;for(let id in segs){let s=segs[id];if(s&&(s.a===nid||s.b===nid))n++}return n}function stop(nid){let n=nodes[nid];if(!n)return true;if(n.pinned)return true;if(n.kind==="terminal"||n.kind==="riser"||n.kind==="source")return true;return deg(nid)!==2}function walk(start){let cur=start,guard=0;while(!stop(cur)&&guard++<50){let next=null;for(let id in segs){if(bag.has(id))continue;let s=segs[id];if(!s||(s.a!==cur&&s.b!==cur))continue;next=id;break}if(!next)break;bag.add(next);let s=segs[next];cur=s.a===cur?s.b:s.a}return cur}let A=walk(seg.a),B=walk(seg.b),a=nodes[A],b=nodes[B];if(!a||!b)return null;let before=[];for(let id of bag){let s=segs[id],na=nodes[s.a],nb=nodes[s.b];if(na&&nb)before.push({id,a:[na.x,na.y],b:[nb.x,nb.y]})}return {aId:A,bId:B,segIds:[...bag],before,ax:a.x,ay:a.y,bx:b.x,by:b.y}}
function rrPointInput(ax,ay,bx,by,extraBlock){let input=rtBuildInput({x:ax,y:ay},["__fix__"],null);input.rooms=(input.rooms||[]).concat([{id:"__fix__",no:"__fix__",name:"End",use:"Flur",polygon:rrBox(bx,by,0.45)}]);input.targets=["__fix__"];input.source={x:ax,y:ay};if(extraBlock){(input.blocked=input.blocked||[]).push(extraBlock)}return input}
function rrCross(a,b,c,d){function cr(p,q,r){return (q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0])}if(!a||!b||!c||!d)return false;return cr(c,d,a)*cr(c,d,b)<0&&cr(a,b,c)*cr(a,b,d)<0}
function rrDelta(before,metrics,walls){let len=0;for(let s of before||[])len+=Math.hypot(s.b[0]-s.a[0],s.b[1]-s.a[1]);let bends=Math.max(0,(before||[]).length-1);let pen0=0;if(walls)for(let s of before||[])for(let w of walls)if(rrCross(s.a,s.b,w.a,w.b))pen0++;return {len:+((metrics.lengthM||0)-len).toFixed(2),bends:(metrics.bends||0)-bends,pen:(metrics.penetrations||0)-pen0}}
function rrPrevPaint(){if(!rtState||!rtState.variants)return;let el=rtBar(),v=rtState.variants[rtState.i]||rtState.variants[0],m=v.metrics||{};el.innerHTML="";let note=document.createElement("div");note.style.cssText="flex:1 0 100%;color:#334";if(rtState.kind==="reroute"){let d=rrDelta(rtState.before,m,rtState.input&&rtState.input.walls);rtState.delta=d;note.textContent=(d.len>=0?"+":"")+d.len+" m · "+(d.bends>=0?"+":"")+d.bends+" bends · "+(d.pen>=0?"+":"")+d.pen+" penetrations"}else note.textContent="Fix · "+rtLine(m);el.appendChild(note);rtState.variants.forEach((item,idx)=>{let card=document.createElement("button");card.type="button";card.style.cssText="text-align:left;font:inherit;padding:6px 8px;border:1px solid "+(idx===rtState.i?"#18B6D6":"#d5dbe3")+";border-radius:8px;background:"+(idx===rtState.i?"#f3fbfd":"#fff")+";cursor:pointer;min-width:140px";let badge=(item.badges||[]).map(n=>' <b style="font-size:10px;color:#a16207">'+oe(n)+"</b>").join("");card.innerHTML="<b>"+oe(item.label)+"</b>"+badge+"<div>"+item.metrics.lengthM+" m · "+item.metrics.bends+" bends · "+item.metrics.penetrations+" pen</div><div>Accept</div>";card.onmouseenter=()=>{if(!rtState||rtState.i===idx)return;rtState.i=idx;rrPrevPaint();try{Be()}catch(e){}};card.onclick=()=>{rtState.i=idx;rtState.kind==="reroute"?rrReAccept():rrFixAccept()};el.appendChild(card)});let rej=document.createElement("button");rej.type="button";rej.textContent="Reject";rej.style.cssText="font:inherit;padding:6px 8px;border:1px solid #d5dbe3;border-radius:8px;background:#fff;cursor:pointer";rej.onclick=()=>rtAskReject();el.appendChild(rej)}
function rrFixStart(st,segId){if(st&&$e[st]&&st!==G)Yt(st);let seg=Q().segs[segId];if(!seg){me("Duct missing");return}if(seg.pinned){me("Duct "+segId+" is pinned – unpin it to fix or reroute it");return}let a=Q().nodes[seg.a],b=Q().nodes[seg.b];if(!a||!b)return;if(!rtEngine()){me("Routing engine still loading");return}rtState=null;rtGen++;rtBusyBar();let input=rrPointInput(a.x,a.y,b.x,b.y,null);rsRoute(input,(vars)=>{if(!vars||!vars.length){rtBarRemove();me("No valid route");return}rtState={kind:"fix",variants:vars,i:0,input,segId,aId:seg.a,bId:seg.b,sys:(a.sys||b.sys||Vn),source:{x:a.x,y:a.y}};rrPrevPaint();try{Be()}catch(e){}})}
function rrWritePath(aId,bId,segments,sys,routeId){let a=Q().nodes[aId],b=Q().nodes[bId];if(!a||!b)return;let nodes=new Map();function nodeAt(x,y){if(Math.hypot(x-a.x,y-a.y)<0.4)return aId;if(Math.hypot(x-b.x,y-b.y)<0.4)return bId;let k=(+x).toFixed(2)+","+(+y).toFixed(2);if(nodes.has(k))return nodes.get(k);let id=mr("joint",+x,+y,{sys,routeId});nodes.set(k,id);cdMark("node:"+G+"|"+id,"Jarvis (accepted)");return id}for(let s of segments||[]){let ia=nodeAt(s.a[0],s.a[1]),ib=nodeAt(s.b[0],s.b[1]);if(ia===ib)continue;let id=Lr(ia,ib);if(id){Q().segs[id].routeId=routeId;cdMark("seg:"+G+"|"+id,"Jarvis (accepted)")}}}
function rrFixAccept(){if(!rtState||rtState.kind!=="fix")return;if(fe&&fe.kind==="model"){me("Accept or reject the open preview first");return}let v=rtState.variants[rtState.i],segId=rtState.segId,aId=rtState.aId,bId=rtState.bId,sys=rtState.sys||Vn,routeId="FX"+Date.now().toString(36);let payload={kind:"fix",storey:G,segId,rules:window.__i33?window.__i33().rules:null,weights:window.__i33?window.__i33().weights:null,chosen:v.label,metrics:v.metrics,variants:(rtState.variants||[]).map(x=>({label:x.label,score:x.score,badges:x.badges||[],lengthM:x.metrics.lengthM,bends:x.metrics.bends,penetrations:x.metrics.penetrations}))};rtState=null;rtBarRemove();if(rtG)rn(rtG);Ne(()=>{if(Q().segs[segId])delete Q().segs[segId];rrWritePath(aId,bId,v.result.segments,sys,routeId)});cdPush({wt:"g",diff:["Fix duct",v.label,rtLine(v.metrics||{})]},{result:"accepted",routing:payload});try{Be()}catch(e){}me("Duct replaced")}
function rrReGhost(){let y=Ft==="2d"?gt+.08:(typeof Xt==="function"?Xt():2.6);let red=()=>new ar({color:0xc2410c,dashSize:.15,gapSize:.12,transparent:!0,opacity:.45});for(let s of rtState.before||[]){let line=new ai(new kt().setFromPoints([Oe(s.a[0],s.a[1],y),Oe(s.b[0],s.b[1],y)]),red());line.computeLineDistances();rtG.add(line)}let v=rtState.variants[rtState.i];if(!v)return;let mat=()=>new ar({color:Ea,dashSize:.4,gapSize:.18,transparent:!0,opacity:.85});for(let s of v.result.segments||[]){let line=new ai(new kt().setFromPoints([Oe(s.a[0],s.a[1],y+.02),Oe(s.b[0],s.b[1],y+.02)]),mat());line.computeLineDistances();rtG.add(line)}}
function rrReStart(st,segId){if(st&&$e[st]&&st!==G)Yt(st);let run=rrRunOf(segId);if(!run){me("Duct missing");return}{let pn=(run.segIds||[]).filter(k=>Q().segs[k]&&Q().segs[k].pinned);if(pn.length){me("This run has "+pn.length+" pinned duct(s) ("+pn.slice(0,3).join(", ")+") – unpin to reroute it");return}}let seg=Q().segs[segId];if(seg&&!seg.routeId){me("Draw stays. Fix is for a manual duct.");return}if(!rtEngine()){me("Routing engine still loading");return}rtState=null;rtGen++;rtBusyBar();let na=seg&&Q().nodes[seg.a],nb=seg&&Q().nodes[seg.b];let mx=na&&nb?(na.x+nb.x)/2:(run.ax+run.bx)/2,my=na&&nb?(na.y+nb.y)/2:(run.ay+run.by)/2;let box=rrBox(mx,my,0.55);let input=rrPointInput(run.ax,run.ay,run.bx,run.by,box);rsRoute(input,(vars)=>{if(!vars||!vars.length){rtBarRemove();me("No valid reroute. A smaller duct might fit — sizes are not changed.");return}rtState={kind:"reroute",variants:vars,i:0,input,run,before:run.before,segIds:run.segIds,aId:run.aId,bId:run.bId,sys:(Q().nodes[run.aId]&&Q().nodes[run.aId].sys)||Vn,source:{x:run.ax,y:run.ay}};rrPrevPaint();try{Be()}catch(e){}})}
function rrReAccept(){if(!rtState||rtState.kind!=="reroute")return;if(fe&&fe.kind==="model"){me("Accept or reject the open preview first");return}let v=rtState.variants[rtState.i],run=rtState.run,sys=rtState.sys||Vn,routeId=(Q().segs[run.segIds[0]]&&Q().segs[run.segIds[0]].routeId)||("RR"+Date.now().toString(36));let delta=rrDelta(rtState.before,v.metrics||{},rtState.input&&rtState.input.walls),payload={kind:"reroute",storey:G,segIds:run.segIds,before:rtState.before,delta,chosen:v.label,metrics:v.metrics,rules:window.__i33?window.__i33().rules:null,weights:window.__i33?window.__i33().weights:null,variants:(rtState.variants||[]).map(x=>({label:x.label,score:x.score,badges:x.badges||[],lengthM:x.metrics.lengthM,bends:x.metrics.bends,penetrations:x.metrics.penetrations}))};rtState=null;rtBarRemove();if(rtG)rn(rtG);Ne(()=>{let drop=new Set();for(let id of run.segIds){let s=Q().segs[id];if(!s)continue;drop.add(s.a);drop.add(s.b);delete Q().segs[id]}drop.delete(run.aId);drop.delete(run.bId);for(let id of drop){let n=Q().nodes[id];if(!n||n.kind!=="joint"||n.pinned)continue;let used=false;for(let sid in Q().segs){let s=Q().segs[sid];if(s.a===id||s.b===id){used=true;break}}if(!used)delete Q().nodes[id]}rrWritePath(run.aId,run.bId,v.result.segments,sys,routeId)});cdPush({wt:"g",diff:["Reroute",(delta.len>=0?"+":"")+delta.len+" m"]},{result:"accepted",routing:payload});try{Be()}catch(e){}me("Run replaced")}

function rsServe(r,sys){if(!r)return false;try{if(typeof isStairOrLift==="function"&&isStairOrLift(r))return false}catch(e){}if(/schacht|shaft|kern|core/i.test((r.name||"")+" "+(r.no||"")))return false;if(rsNeed(r,sys)>1)return true;try{var bag=ce.storeys&&ce.storeys[G];if(bag&&bag.nodes)for(var id in bag.nodes){var n=bag.nodes[id];if(n&&n.kind==="terminal"&&n.sys===sys&&(n.roomId===r.id||String(n.roomNo)===String(r.no)))return true}}catch(e){}return false}
function rsAhuFor(sh){var id=sh&&sh.ahuId,list=z().ahus||[],a=list.find(function(x){return x.id===id});if(a)return a;var on=list.filter(function(x){return x.storey===G});return on[0]||list[0]||null}
function rsPlanPoint(sh,sys){if(!sh)return null;var at=shaftAt(sh,G),cps=[];try{cps=(typeof Di==="function"?Di(sh):[])||[]}catch(e){cps=[]}var cp=null;for(var i=0;i<cps.length;i++)if(cps[i]&&cps[i].sys===sys)cp=cps[i];if(!cp&&cps.length)cp=cps[0];if(!cp)return{x:+at.x,y:+at.y};return{x:+(at.x+(cp.x-sh.x)).toFixed(3),y:+(at.y+(cp.y-sh.y)).toFixed(3)}}
function rsNodeOf(riser,st){st=st||G;var bag=ce.storeys&&ce.storeys[st];if(!bag||!riser)return null;for(var id in bag.nodes){var n=bag.nodes[id];if(n&&n.kind==="riser"&&n.riserId===riser.id)return{id:id,node:n,st:st}}return null}
function rsFreeOnStorey(sys){var out=[];for(var id in (ce.risers||{})){var r=ce.risers[id];if(!r||r.sys!==sys||r.shaftId)continue;if(r.storeys&&r.storeys.length&&r.storeys.indexOf(G)<0)continue;var hit=rsNodeOf(r,G);if(!hit)continue;out.push({riser:r,nodeId:hit.id,x:hit.node.x,y:hit.node.y,shaftId:null,sys:r.sys})}return out}
function rsSpanOf(sh,ahu){var set={};(sh&&sh.storeys||[]).forEach(function(st){set[st]=1});set[G]=1;if(ahu&&ahu.storey)set[ahu.storey]=1;var span=ke.filter(function(st){return set[st]});return span.length?span:[G]}
function rsMakeRiser(sh,sys,ahu,abs){sys=sys||"SUP";ahu=ahu||rsAhuFor(sh);var have=null;for(var id in (ce.risers||{})){var r=ce.risers[id];if(r&&sh&&r.shaftId===sh.id&&r.sys===sys){have=r;break}if(r&&r.sys===sys&&abs&&isFinite(abs.x)&&(!sh||!r.shaftId)){var xy0=typeof riserXY==="function"?riserXY(r,typeof G!=="undefined"?G:(r.storeys&&r.storeys[0])):r;if(Math.hypot((xy0.x||0)-abs.x,(xy0.y||0)-abs.y)<=1.5){have=r;break}}}var span=sh?rsSpanOf(sh,ahu):(ahu&&ahu.storey?[ahu.storey,G].filter(function(st,i,a){return a.indexOf(st)===i&&ke.indexOf(st)>=0}):[G]);span=ke.filter(function(st){return span.indexOf(st)>=0});if(!span.length)span=[G];if(have){if(ahu&&!have.ahuId)have.ahuId=ahu.id;var need=(have.storeys||[]).slice();span.forEach(function(st){if(need.indexOf(st)<0)need.push(st)});need=ke.filter(function(st){return need.indexOf(st)>=0});if(need.length)za(have.id,need);return have}var plan=sh&&typeof rsPlanPoint==="function"?rsPlanPoint(sh,sys):(abs&&isFinite(abs.x)?abs:{x:0,y:0});var at=sh?shaftAt(sh,G):plan;var x=sh?+(sh.x+(plan.x-at.x)).toFixed(3):+plan.x.toFixed(3);var y=sh?+(sh.y+(plan.y-at.y)).toFixed(3):+plan.y.toFixed(3);var rid=ni("R");var ahuAt="bottom";if(ahu&&ahu.storey)ahuAt=ke.indexOf(ahu.storey)<=ke.indexOf(span[0])?"bottom":"top";var lab=sys==="SUP"?"ZUL":sys==="ETA"?"ABL":sys;ce.risers[rid]={id:rid,name:(sh?(sh.name||sh.id):"Riser")+" "+lab,sys:sys,x:x,y:y,storeys:[],ahuAt:ahuAt,shaftId:sh?sh.id:null,ahuId:ahu?ahu.id:null,versatz:{}};za(rid,span);return ce.risers[rid]}
function rsBag(st){return ce.storeys[st]||(ce.storeys[st]={nodes:{},segs:{}})}
function rsPutNode(st,x,y,kind,extra){var bag=rsBag(st),ex=extra||{},best=null,bd=kind==="source"?0.6:0.2;for(var id in bag.nodes){var n=bag.nodes[id];if(!n||n.kind!==kind)continue;if(ex.sys&&n.sys&&n.sys!==ex.sys)continue;if(ex.ahuId&&n.ahuId&&n.ahuId!==ex.ahuId)continue;var d=Math.hypot(n.x-x,n.y-y);if(d<bd){bd=d;best=id}}if(best)return best;var id=ni("N");bag.nodes[id]=Object.assign({id:id,kind:kind,gewerk:"ventilation",x:+(+x).toFixed(3),y:+(+y).toFixed(3),st:st},ex);try{cdMark("node:"+st+"|"+id,"Jarvis (accepted)")}catch(e){}return id}
function rsPutSeg(st,a,b,routeId){if(!a||!b||a===b)return null;var bag=rsBag(st);for(var id in bag.segs){var s=bag.segs[id];if(s&&((s.a===a&&s.b===b)||(s.a===b&&s.b===a)))return id}var nid=ni("S");bag.segs[nid]={id:nid,a:a,b:b,gewerk:"ventilation"};if(routeId)bag.segs[nid].routeId=routeId;try{cdMark("seg:"+st+"|"+nid,"Jarvis (accepted)")}catch(e){}try{if(typeof kcMarkTouch==="function"&&st===G)kcMarkTouch(a,b)}catch(e2){}return nid}
function rsReach(st,a,b){var bag=rsBag(st);if(!bag.nodes[a]||!bag.nodes[b])return false;if(a===b)return true;var adj={};for(var id in bag.segs){var s=bag.segs[id];if(!s)continue;(adj[s.a]||(adj[s.a]=[])).push(s.b);(adj[s.b]||(adj[s.b]=[])).push(s.a)}var seen={},q=[a];seen[a]=1;while(q.length){var u=q.pop();if(u===b)return true;var nbr=adj[u]||[];for(var i=0;i<nbr.length;i++)if(!seen[nbr[i]]){seen[nbr[i]]=1;q.push(nbr[i])}}return false}
function rsOrthoTo(st,aId,x,y,endId,sys,routeId){var bag=rsBag(st),a=bag.nodes[aId];if(!a)return endId||null;if(Math.hypot(a.x-x,a.y-y)<0.05)return endId||aId;var cur=aId;if(Math.abs(a.x-x)>0.05&&Math.abs(a.y-y)>0.05){var bend=rsPutNode(st,x,a.y,"joint",{sys:sys,routeId:routeId||null});rsPutSeg(st,cur,bend,routeId);cur=bend}var dest=endId||rsPutNode(st,x,y,"joint",{sys:sys,routeId:routeId||null});rsPutSeg(st,cur,dest,routeId);return dest}
function rsLinkAhu(riser){if(!riser)return;var ahu=(z().ahus||[]).find(function(a){return a.id===riser.ahuId})||rsAhuFor(null);if(!ahu)return;riser.ahuId=ahu.id;var st=ahu.storey||G;if(!$e[st])return;var span=(riser.storeys||[]).slice();if(span.indexOf(st)<0){span.push(st);span=ke.filter(function(s){return span.indexOf(s)>=0});if(span.length)za(riser.id,span)}var hit=rsNodeOf(riser,st);if(!hit)return;var xy=null;try{if(window.__ahuConnXY)xy=__ahuConnXY(ahu.id,riser.sys)}catch(e){}if(!xy){try{var m=lS(ahu);xy=m&&(m[riser.sys]||m.SUP||m.ETA)}catch(e2){}}var sx=xy?+xy.x:+ahu.x,sy=xy?+xy.y:+ahu.y;var src=null,bag=rsBag(st);for(var id in bag.nodes){var n=bag.nodes[id];if(n&&n.kind==="source"&&n.ahuId===ahu.id&&(!n.sys||n.sys===riser.sys)&&Math.hypot(n.x-sx,n.y-sy)<0.6){src=id;break}}if(!src)src=rsPutNode(st,sx,sy,"source",{sys:riser.sys,ahuId:ahu.id,name:ahu.name||ahu.id});if(!rsReach(st,src,hit.id))rsOrthoTo(st,src,hit.node.x,hit.node.y,hit.id,riser.sys,"AHU"+riser.id);try{rsMirrorAhu(riser)}catch(e3){}}
function rsBindJob(job,sys){sys=job.sys||sys;var sh=job.shaft,ahu=rsAhuFor(sh);if(sh&&sh.ahuId)ahu=(z().ahus||[]).find(function(a){return a.id===sh.ahuId})||ahu;if(sh){var abs=job.plan||(job.riser?{x:job.riser.x,y:job.riser.y}:null);var riser=rsMakeRiser(sh,sys,ahu,abs);var hit=rsNodeOf(riser,G);if(hit)job.riser={riser:riser,nodeId:hit.id,x:hit.node.x,y:hit.node.y,shaftId:sh.id,sys:sys};if(ahu&&riser&&!riser.ahuId)riser.ahuId=ahu.id;try{rsLinkAhu(riser)}catch(e){}}else if(job.riser&&job.riser.riser){if(ahu&&!job.riser.riser.ahuId)job.riser.riser.ahuId=ahu.id;try{rsLinkAhu(job.riser.riser)}catch(e){}}if(job.riser)job.src={x:job.riser.x,y:job.riser.y}}
function rsDupSeg(a,b,sys){var na=Q().nodes[a],nb=Q().nodes[b];if(!na||!nb)return false;for(var id in Q().segs){var s=Q().segs[id];if(!s)continue;if((s.a===a&&s.b===b)||(s.a===b&&s.b===a))return true;var sa=Q().nodes[s.a],sb=Q().nodes[s.b];if(!sa||!sb)continue;if(sys){var ss=(sa.kind!=="terminal"&&sa.sys)||(sb.kind!=="terminal"&&sb.sys)||sa.sys||sb.sys;if(ss&&ss!==sys)continue}var d1=Math.hypot(sa.x-na.x,sa.y-na.y)+Math.hypot(sb.x-nb.x,sb.y-nb.y);var d2=Math.hypot(sa.x-nb.x,sa.y-nb.y)+Math.hypot(sb.x-na.x,sb.y-na.y);if(Math.min(d1,d2)<0.3)return true}return false}
rsWrite=function(job,sys,salt){sys=job.sys||sys;var v=job.variants&&job.variants[job.i||0];if(!v||!job.src)return;var routeId="RS"+Date.now().toString(36)+(salt==null?"":salt);var rooms=($e[G]&&$e[G].data&&$e[G].data.rooms)||[];var nodes=new Map();window.__rsUsedTerm={};var riserNode=job.riser&&job.riser.nodeId;var rn=riserNode&&Q().nodes[riserNode];if(v.source&&rn&&isFinite(+v.source.x)&&Math.hypot(+v.source.x-rn.x,+v.source.y-rn.y)>1.2){rn.x=+v.source.x;rn.y=+v.source.y;if(job.riser){job.riser.x=rn.x;job.riser.y=rn.y}var rid=rn.riserId;if(rid&&ce.risers&&ce.risers[rid]){ce.risers[rid].x=rn.x;ce.risers[rid].y=rn.y}}var rx=rn?rn.x:(job.riser?job.riser.x:job.src.x);var ry=rn?rn.y:(job.riser?job.riser.y:job.src.y);function nodeAt(x,y,kind,extra){extra=extra||{};var nearT=null,ntd=0.55;for(var idt in Q().nodes){var nt=Q().nodes[idt];if(!nt||nt.kind!=="terminal"||(nt.sys&&sys&&nt.sys!==sys))continue;var dtn=Math.hypot(nt.x-x,nt.y-y);if(dtn<ntd){ntd=dtn;nearT=idt}}if(nearT){if(kind==="terminal")window.__rsUsedTerm[nearT]=1;return nearT}if(kind!=="terminal"&&riserNode&&Math.hypot(+x-rx,+y-ry)<1.2)return riserNode;var k=(+x).toFixed(2)+","+(+y).toFixed(2);if(nodes.has(k)){var prev=nodes.get(k),pn=Q().nodes[prev];if(pn&&kind==="terminal"&&pn.kind==="joint")Object.assign(pn,{kind:"terminal"},extra);return prev}var id=mr(kind,+x,+y,Object.assign({sys:sys,routeId:routeId},extra));nodes.set(k,id);try{cdMark("node:"+G+"|"+id,"Jarvis (accepted)")}catch(e){}return id}var srcId=riserNode||nodeAt(job.src.x,job.src.y,"joint",{});if(Q().nodes[srcId])try{cdMark("node:"+G+"|"+srcId,"Jarvis (accepted)")}catch(e){}var segs=v.result.segments||[];for(var i=0;i<segs.length;i++){var s=segs[i],a=nodeAt(s.a[0],s.a[1],"joint",{}),b=nodeAt(s.b[0],s.b[1],"joint",{});if(a===b||rsDupSeg(a,b,sys))continue;var sid=Lr(a,b);if(sid){Q().segs[sid].routeId=routeId;try{cdMark("seg:"+G+"|"+sid,"Jarvis (accepted)")}catch(e){}}}var terms=v.result.terminals||[];for(var ti=0;ti<terms.length;ti++){var t=terms[ti];if(!t||t.roomId==="__fix__")continue;var room=null;for(var ri=0;ri<rooms.length;ri++){var rm=rooms[ri];if(rm.id===t.roomId||rm.no===t.roomId||String(rm.no)===String(t.no)){room=rm;break}}nodeAt(t.x,t.y,"terminal",{roomId:room&&room.id,roomNo:room&&room.no});var tid=nodes.get((+t.x).toFixed(2)+","+(+t.y).toFixed(2));if(!tid)continue;var deg=0;for(var sid in Q().segs){var sg=Q().segs[sid];if(sg&&(sg.a===tid||sg.b===tid))deg++}if(deg)continue;var nearJ=null,njd=0.55,tn=Q().nodes[tid];if(!tn)continue;for(var jid in Q().nodes){var jn=Q().nodes[jid];if(!jn||jid===tid||jn.kind==="terminal")continue;if(jn.sys&&sys&&jn.sys!==sys)continue;var jd=Math.hypot(jn.x-tn.x,jn.y-tn.y);if(jd<njd){njd=jd;nearJ=jid}}if(nearJ&&!rsDupSeg(tid,nearJ,sys))Lr(tid,nearJ)}}
function rsRecordMain(sys){var cons=z();cons.trunks=cons.trunks||[];var adj={};for(var sid in Q().segs){var s=Q().segs[sid];if(!s)continue;(adj[s.a]||(adj[s.a]=[])).push(s.b);(adj[s.b]||(adj[s.b]=[])).push(s.a)}function ok(id){var n=Q().nodes[id];if(!n||n.kind==="riser"||n.kind==="source")return false;if(n.sys!==sys)return false;return true}for(var id in Q().nodes){var n=Q().nodes[id];if(!n||n.kind!=="riser")continue;var r=ce.risers[n.riserId];if(!r||r.sys!==sys)continue;var dup=cons.trunks.some(function(t){return t&&t.storey===G&&t.kind==="storey-main"&&t.status!=="ignored"&&t.sys===sys&&(r.shaftId?t.shaftId===r.shaftId:t.riserId===r.id)});if(dup)continue;var dist={},parent={},q=[id],qh=0;dist[id]=0;var far=id;while(qh<q.length){var u=q[qh++],nbrs=adj[u]||[];for(var i=0;i<nbrs.length;i++){var v=nbrs[i];if(dist[v]!=null||!ok(v))continue;var nu=Q().nodes[u],nv=Q().nodes[v];if(!nu||!nv)continue;dist[v]=dist[u]+Math.hypot(nv.x-nu.x,nv.y-nu.y);parent[v]=u;if(dist[v]>dist[far])far=v;q.push(v)}}if(far===id)continue;var path=[],cur=far,guard=0;while(cur&&guard++<800){path.push(cur);if(cur===id)break;cur=parent[cur]}path.reverse();if(path.length<2||path[0]!==id)continue;cons.trunks.push({id:ni("T"),kind:"storey-main",storey:G,shaftId:r.shaftId||null,riserId:r.id,ahuId:r.ahuId||null,sys:sys,pts:path.map(function(nid){var nn=Q().nodes[nid];return[+nn.x.toFixed(2),+nn.y.toFixed(2)]}),status:"confirmed",gewerk:"ventilation",linked:1,net:1})}}
function rsHookTerms(sys){return;function deg(id){var n=0;for(var sid in Q().segs){var s=Q().segs[sid];if(s&&(s.a===id||s.b===id))n++}return n}var targets=[];for(var id in Q().nodes){var n=Q().nodes[id];if(!n||n.kind==="terminal")continue;if(n.kind==="riser"){var r=ce.risers[n.riserId];if(r&&r.sys===sys)targets.push(n)}else if((n.kind==="joint"||n.kind==="source")&&n.sys===sys)targets.push(n)}for(var id2 in Q().nodes){var t=Q().nodes[id2];if(!t||t.kind!=="terminal"||t.sys!==sys||deg(id2))continue;var best=null,bd=1e9;for(var i=0;i<targets.length;i++){var d=Math.hypot(targets[i].x-t.x,targets[i].y-t.y);if(d<bd){bd=d;best=targets[i]}}if(!best)continue;rsOrthoTo(G,best.id,t.x,t.y,id2,sys,t.routeId||("HK"+sys))}}
rsEnsureZones=function(){var cons=z(),existing=(cons.zones&&cons.zones[G])||[],shafts=(cons.shafts||[]).filter(function(s){return s&&s.status!=="ignored"&&s.storeys&&s.storeys.indexOf(G)>=0}),free=rsFreeOnStorey("SUP").concat(rsFreeOnStorey("ETA")),rooms=($e[G]&&$e[G].data&&$e[G].data.rooms)||[];if(existing.length)return{zones:existing,made:false,nShaft:shafts.length,nRiser:free.length};var zones=[];try{zones=eu(G,rooms,cons)||[]}catch(e){zones=[]}if(!zones.length&&shafts.length){var sys=rtSys(typeof Vn!=="undefined"?Vn:"SUP"),useful=rooms.filter(function(r){return rsWant(r,sys)});if(useful.length){var built=shafts.map(function(s){return{id:"Z-"+G+"-"+s.id,shaftId:s.id,rooms:[],status:"suggested"}});useful.forEach(function(r){var a=0,best=1e9;shafts.forEach(function(s,i){var p=shaftAt(s,G),d=Math.hypot((r.c?r.c[0]:0)-p.x,(r.c?r.c[1]:0)-p.y);if(d<best){best=d;a=i}});built[a].rooms.push(r.no||r.id)});zones=built.filter(function(zn){return zn.rooms.length})}}if(!zones.length&&free.length){var sys2=rtSys(typeof Vn!=="undefined"?Vn:"SUP"),useful2=rooms.filter(function(r){return rsWant(r,sys2)}),frees=rsFreeOnStorey(sys2);if(!frees.length)frees=free.slice();if(frees.length&&useful2.length){var built2=frees.map(function(f,i){return{id:"Z-"+G+"-R"+i,shaftId:null,riserId:f.riser.id,rooms:[],status:"suggested"}});useful2.forEach(function(r){var a=0,best=1e9;frees.forEach(function(f,i){var d=Math.hypot((r.c?r.c[0]:0)-f.x,(r.c?r.c[1]:0)-f.y);if(d<best){best=d;a=i}});built2[a].rooms.push(r.no||r.id)});zones=built2.filter(function(zn){return zn.rooms.length})}}return{zones:zones,made:!!zones.length,nShaft:shafts.length,nRiser:free.length}}
function rsOrtho(a,b){if(!a||!b)return[];if(Math.hypot(a.x-b.x,a.y-b.y)<0.05)return[a];if(Math.abs(a.x-b.x)<0.05||Math.abs(a.y-b.y)<0.05)return[a,b];return[a,{x:+b.x,y:+a.y},b]}
function rsAbsorb(sys){return;var risers=[];for(var id in Q().nodes){var n=Q().nodes[id];if(!n||n.kind!=="riser")continue;var rr=ce.risers[n.riserId];if(rr&&rr.sys===sys)risers.push(id)}if(!risers.length)return;function flood(root){var adj=vv(),seen={},st=[root];seen[root]=1;while(st.length){var id=st.pop();(adj[id]||[]).forEach(function(sg){var s=Q().segs[sg];if(!s)return;var o=s.a===id?s.b:s.a;if(!seen[o]){seen[o]=1;st.push(o)}})}return seen}var safe={};risers.forEach(function(id){var s=flood(id);for(var k in s)safe[k]=1});for(var pass=0;pass<24;pass++){var best=null,bd=80,root=null;for(var id in Q().nodes){if(safe[id])continue;var n=Q().nodes[id];if(!n||n.sys!==sys)continue;if(n.kind!=="joint"&&n.kind!=="terminal"&&n.kind!=="source")continue;for(var i=0;i<risers.length;i++){var rn=Q().nodes[risers[i]];if(!rn)continue;var d=Math.hypot(n.x-rn.x,n.y-rn.y);if(d<bd){bd=d;best=id;root=risers[i]}}}if(!best||!root)break;var a=Q().nodes[root],b=Q().nodes[best],path=rsOrtho({x:a.x,y:a.y},{x:b.x,y:b.y}),cur=root;for(var i=1;i<path.length;i++){var p=path[i],nxt=i===path.length-1?best:mr("joint",p.x,p.y,{sys:sys,routeId:"JN"+sys});if(nxt!==cur){var sid=Lr(cur,nxt);if(sid){Q().segs[sid].sys=sys;Q().segs[sid].duty="main"}}cur=nxt}var extra=flood(root);for(var k in extra)safe[k]=1}}
function riserMigrate(){if(window.__riserBusy)return;if(typeof ce==="undefined"||!ce||typeof z!=="function"||typeof ke==="undefined")return;var c;try{c=z()}catch(e){return}if(!c||(c.riserModel||0)>=2)return;window.__riserBusy=1;try{var any=false;for(var id in (ce.risers||{})){if(ce.risers[id]){any=true;break}}if(any){c.riserModel=2;return}(c.shafts||[]).forEach(function(sh){if(!sh||sh.status==="ignored")return;["SUP","ETA"].forEach(function(sys){var exists=false;for(var id in (ce.risers||{})){var r=ce.risers[id];if(r&&r.shaftId===sh.id&&r.sys===sys)exists=true}if(exists)return;try{rsMakeRiser(sh,sys,rsAhuFor(sh))}catch(e){}})});c.riserModel=2}finally{window.__riserBusy=0}}
function linkDrawnMain(tr){if(!tr||tr.linked||!tr.pts||tr.pts.length<2||tr.kind==="link")return;var sys=tr.sys||(typeof Vn!=="undefined"?Vn:"SUP");var cons=z();var sh=(cons.shafts||[]).find(function(s){return s.id===tr.shaftId});var ahu=(cons.ahus||[]).find(function(a){return a.id===tr.ahuId})||rsAhuFor(sh);var end=tr.pts[tr.pts.length-1];var riser=tr.riserId&&ce.risers[tr.riserId];if(!riser&&sh)riser=rsMakeRiser(sh,sys,ahu,{x:+end[0],y:+end[1]});if(!riser){var bd=1.5;for(var id in (ce.risers||{})){var r=ce.risers[id];if(!r||r.sys!==sys)continue;if(r.storeys&&r.storeys.length&&r.storeys.indexOf(tr.storey||G)<0)continue;var xy=typeof riserXY==="function"?riserXY(r,tr.storey||G):r;var d=Math.hypot(xy.x-end[0],xy.y-end[1]);if(d<bd){bd=d;riser=r}}}if(!riser)return;if(ahu&&!riser.ahuId)riser.ahuId=ahu.id;var hit=rsNodeOf(riser,tr.storey||G);if(!hit)return;if(ahu&&ahu.storey&&ahu.storey!==(tr.storey||G)){try{rsLinkAhu(riser)}catch(e){}}var sx=tr.pts[0][0],sy=tr.pts[0][1],same=ahu&&(!ahu.storey||ahu.storey===(tr.storey||G));if(same){var xy2=null;try{if(window.__ahuConnXY)xy2=__ahuConnXY(ahu.id,sys)}catch(e){}if(!xy2){try{var m=lS(ahu);xy2=m&&(m[sys]||m.SUP||m.ETA)}catch(e2){}}if(xy2){sx=+xy2.x;sy=+xy2.y;tr.pts[0]=[+sx.toFixed(2),+sy.toFixed(2)]}}tr.pts[tr.pts.length-1]=[+hit.node.x.toFixed(2),+hit.node.y.toFixed(2)];var st=tr.storey||G;var cur;if(same)cur=rsPutNode(st,sx,sy,"source",{sys:sys,ahuId:ahu.id,name:ahu.name||ahu.id});else cur=rsPutNode(st,tr.pts[0][0],tr.pts[0][1],"joint",{sys:sys,routeId:tr.id});for(var i=1;i<tr.pts.length;i++){var p=tr.pts[i],last=i===tr.pts.length-1,nxt=last?hit.id:rsPutNode(st,p[0],p[1],"joint",{sys:sys,routeId:tr.id});rsPutSeg(st,cur,nxt,tr.id);cur=nxt}tr.linked=1;tr.net=1;tr.riserId=riser.id;tr.sys=sys;if(ahu)tr.ahuId=ahu.id;try{rsMirrorAhu(riser)}catch(e3){}}

function rsFloodIds(roots){var adj=vv(),seen={},st=(roots||[]).filter(function(id){return Q().nodes[id]});st.forEach(function(id){seen[id]=1});var i=0;while(i<st.length){var id=st[i++];(adj[id]||[]).forEach(function(sg){var s=Q().segs[sg];if(!s)return;var o=s.a===id?s.b:s.a;if(o&&Q().nodes[o]&&!seen[o]){seen[o]=1;st.push(o)}})}return seen}
function rsRiserNodes(sys){var ids=[];for(var id in Q().nodes){var n=Q().nodes[id];if(!n||n.kind!=="riser")continue;var r=ce.risers[n.riserId];if(!r)continue;if(sys&&r.sys!==sys)continue;ids.push(id)}return ids}
function rsCloseAll(){return;var all=rsRiserNodes(null);if(!all.length)return;for(var pass=0;pass<40;pass++){var owned=rsFloodIds(all),seen={},best=null;for(var id in Q().nodes){if(owned[id]||seen[id]||!Q().nodes[id])continue;var comp=[],st=[id],sysCount={},hasTerm=0,foreign=0,hasSeg=0;seen[id]=1;while(st.length){var u=st.pop();comp.push(u);var nu=Q().nodes[u];if(nu&&nu.sys)sysCount[nu.sys]=(sysCount[nu.sys]||0)+1;if(nu&&nu.kind==="terminal")hasTerm=1;if(nu&&nu.kind==="riser")foreign=1;var adj=vv();if((adj[u]||[]).length)hasSeg=1;(adj[u]||[]).forEach(function(sg){var s=Q().segs[sg];if(!s)return;var o=s.a===u?s.b:s.a;if(o&&!seen[o]&&!owned[o]&&Q().nodes[o]){seen[o]=1;st.push(o)}})}if(foreign||(!hasSeg&&!hasTerm))continue;var want=null,wn=0;for(var k in sysCount)if(sysCount[k]>wn){wn=sysCount[k];want=k}var list=want?rsRiserNodes(want):all,root=null,node=null,bd=120;for(var i=0;i<list.length;i++){var rn=Q().nodes[list[i]];if(!rn)continue;for(var j=0;j<comp.length;j++){var cn=Q().nodes[comp[j]];if(!cn)continue;var d=Math.hypot(cn.x-rn.x,cn.y-rn.y);if(d<bd){bd=d;root=list[i];node=comp[j]}}}if(!root||!node)continue;if(!best||bd<best.d)best={root:root,node:node,d:bd}}if(!best)break;var a=Q().nodes[best.root],b=Q().nodes[best.node],rr=a&&ce.risers[a.riserId],sys=(rr&&rr.sys)||(b&&b.sys)||"SUP";rsOrthoTo(G,best.root,b.x,b.y,best.node,sys,"JN"+sys);if(b&&!b.sys)b.sys=sys}}
function rsAssignServed(){var c=z();c.roomAssignment=c.roomAssignment||{};c.roomAssignmentEta=c.roomAssignmentEta||{};var rooms=($e[G]&&$e[G].data&&$e[G].data.rooms)||[],byId={},byNo={};rooms.forEach(function(r){if(r.id!=null)byId[r.id]=r;if(r.no!=null)byNo[String(r.no)]=r});for(var id in Q().nodes){var n=Q().nodes[id];if(!n||n.kind!=="terminal")continue;var room=(n.roomId!=null&&byId[n.roomId])||(n.roomNo!=null&&byNo[String(n.roomNo)])||null;if(!room)continue;var key=dt(G,room),pick=null,bd=1e9,ids=rsRiserNodes(n.sys||null);for(var i=0;i<ids.length;i++){var rn=Q().nodes[ids[i]],rr=rn&&ce.risers[rn.riserId];if(!rr||!rr.ahuId)continue;if(n.sys&&rr.sys!==n.sys)continue;var d=Math.hypot(rn.x-n.x,rn.y-n.y);if(d<bd){bd=d;pick=rr}}if(!pick){for(var rid in ce.risers){var rr2=ce.risers[rid];if(rr2&&rr2.ahuId&&(!n.sys||rr2.sys===n.sys)){pick=rr2;break}}}if(!pick)continue;if(n.sys==="ETA"){if(!c.roomAssignmentEta[key])c.roomAssignmentEta[key]=pick.ahuId}else if(!c.roomAssignment[key])c.roomAssignment[key]=pick.ahuId;if(!c.roomAssignment[key])c.roomAssignment[key]=pick.ahuId}}
function rsMirrorAhu(riser){if(!riser)return;var ahu=null;try{ahu=(z().ahus||[]).find(function(a){return a.id===riser.ahuId})}catch(e){}var storeys=riser.storeys&&riser.storeys.length?riser.storeys.slice():Object.keys(ce.storeys||{});storeys.forEach(function(st){if(!$e[st])return;var h=null;try{h=rsNodeOf(riser,st)}catch(e){h=null}if(!h||!h.node)return;if(ahu){h.node.ahuId=ahu.id;if(!h.node.sys)h.node.sys=riser.sys}var b=rsBag(st),drop=[];for(var id2 in b.nodes){var n2=b.nodes[id2];if(!n2||n2.kind!=="source")continue;if(ahu&&n2.ahuId&&n2.ahuId!==ahu.id)continue;if(n2.sys&&riser.sys&&n2.sys!==riser.sys)continue;if(Math.hypot((n2.x||0)-h.node.x,(n2.y||0)-h.node.y)>0.25)continue;drop.push(id2)}drop.forEach(function(id2){for(var sid in b.segs){var sg=b.segs[sid];if(sg&&(sg.a===id2||sg.b===id2))delete b.segs[sid]}delete b.nodes[id2]})})}
function rsMirrorStoreys(){for(var id in (ce.risers||{})){try{rsMirrorAhu(ce.risers[id])}catch(e){}}}

function rsRoomQ(id,sys){
  if(!id||id==="__fix__")return 0;
  let rooms=($e[G]&&$e[G].data&&$e[G].data.rooms)||[];
  let r=rooms.find(rm=>String(rm.id)===String(id)||String(rm.no)===String(id));
  if(!r)return 0;
  try{let q=Et(G,r,z());if(!q)return 0;return sys==="ETA"||sys==="EHA"?(+q.qEta||0):(+q.qSup||0)}catch(e){return 0}
}
function rsJobRiser(job){
  if(!job)return null;
  if(job.riser&&job.riser.riser)return job.riser.riser;
  if(job.riser&&job.riser.id&&ce.risers[job.riser.id])return ce.risers[job.riser.id];
  if(job.anchorId){try{let n=Q().nodes[job.anchorId];if(n&&n.kind==="riser"&&ce.risers[n.riserId])return ce.risers[n.riserId]}catch(e){}}
  return null;
}
function rsEdgeAng(eDown,eUp,node){
  function other(e){if(e.a===node)return e.b;if(e.b===node)return e.a;return e.down===node?e.up:e.down}
  let A=other(eDown),B=other(eUp);
  if(!A||!B)return Math.PI;
  let ax=A.x-node.x,ay=A.y-node.y,bx=B.x-node.x,by=B.y-node.y;
  let al=Math.hypot(ax,ay)||1,bl=Math.hypot(bx,by)||1,dot=(ax*bx+ay*by)/(al*bl);
  return Math.acos(Math.max(-1,Math.min(1,dot)));
}
function rsPathDp(segments,terminals,source,sys){
  let kk=(x,y)=>(+x).toFixed(2)+","+(+y).toFixed(2);
  let nodes=new Map();
  function touch(x,y){let k=kk(x,y);if(!nodes.has(k))nodes.set(k,{k:k,x:+x,y:+y,e:[]});return nodes.get(k)}
  let edges=(segments||[]).map(function(s){
    let a=touch(s.a[0],s.a[1]),b=touch(s.b[0],s.b[1]);
    let e={a:a,b:b,L:Math.hypot(b.x-a.x,b.y-a.y),Q:0,nTerm:0};
    a.e.push(e);b.e.push(e);return e;
  });
  if(!source)return{dp:0,by:"velocity"};
  let sk=null,sd=1e9;
  for(let n of nodes.values()){let d=Math.hypot(n.x-source.x,n.y-source.y);if(d<sd){sd=d;sk=n}}
  if(!sk)return{dp:0,by:"velocity"};
  let seen=new Set([sk.k]),q=[sk],parent=new Map();
  for(let i=0;i<q.length;i++){
    let n=q[i];
    for(let e of n.e){
      let o=e.a===n?e.b:e.a;
      if(seen.has(o.k))continue;
      seen.add(o.k);parent.set(o.k,e);e.down=o;e.up=n;q.push(o);
    }
  }
  let terms=[];
  for(let t of terminals||[]){
    let best=null,bd=1.5;
    for(let n of nodes.values()){let d=Math.hypot(n.x-t.x,n.y-t.y);if(d<bd){bd=d;best=n}}
    if(!best)continue;
    let Q=rsRoomQ(t.roomId,sys)||rsRoomQ(t.no,sys)||0;
    terms.push({node:best,Q:Q});
  }
  for(let t of terms){
    let n=t.node,guard=0;
    while(n&&n!==sk&&guard++<500){
      let e=parent.get(n.k);if(!e)break;
      e.Q+=t.Q;e.nTerm=(e.nTerm||0)+1;n=e.up;
    }
  }
  let anyF=false;
  let st={};
  try{st=ce.settings||{}}catch(err){}
  let isMain=new Set();
  for(let e of edges){if((e.a===sk||e.b===sk)&&e.Q>1&&(e.nTerm||0)>1)isMain.add(e)}
  for(let pass=0;pass<6;pass++){
    for(let e of edges){
      if(isMain.has(e)||!(e.Q>1))continue;
      let mq=0,touch=false;
      for(let n of [e.a,e.b])for(let o of n.e){if(o!==e&&isMain.has(o)){touch=true;if((o.Q||0)>mq)mq=o.Q}}
      if(touch&&mq>0&&Math.abs(e.Q-mq)/Math.max(e.Q,mq)<0.15)isMain.add(e);
    }
  }
  for(let e of edges){
    let duty=e.nTerm<=1?"terminal":(isMain.has(e)?"main":"dist");
    let vmax=5;
    try{vmax=window.__kcVelFor?__kcVelFor(duty):5}catch(err){}
    e.sz=window.sizeSection?sizeSection(e.Q,{vmax:vmax,rmax:st.rmax,k:st.k,maxW:st.maxW,step:st.step,duty:duty,branch:duty==="terminal"||duty==="branch"||duty==="flex"}):{w:.1,h:.1,v:0,R:0,by:"velocity"};
    if(e.sz.by==="friction")anyF=true;
  }
  let zBend=st.zetaBend!=null?+st.zetaBend:.3;
  let zS=st.zetaStraight!=null?+st.zetaStraight:.15;
  let zBr=st.zetaBranch!=null?+st.zetaBranch:(st.zetaTee!=null?+st.zetaTee:.6);
  let zTr=st.zetaTrans!=null?+st.zetaTrans:.1;
  function dyn(v){return typeof wl==="function"?wl(v):.6*v*v}
  let sysE=(typeof sk!=="undefined"&&sk&&sk.sys)||"SUP";
  let worst=0;
  for(let t of terms){
    let dp=0,n=t.node,guard=0;
    while(n&&n!==sk&&guard++<500){
      let e=parent.get(n.k);
      if(!e||!e.sz)break;
      dp+=(e.sz.R||0)*(e.L||0);
      let up=e.up;
      if(up&&up!==sk){
        let e2=parent.get(up.k);
        if(e2&&e2.sz){
          let ang=rsEdgeAng(e,e2,up),deg=up.e.length;
          let defl=Math.PI-ang;
          let pf=rsPf(sysE,deg>=3?"tee":(deg===2&&defl>.35?"bend":null),defl*180/Math.PI,ang>2.6,Object.assign({Q:e.Q},e.sz),Object.assign({Q:e2.Q},e2.sz));
          if(pf!=null)dp+=pf;
          else{
          if(deg>=3)dp+=(ang>2.6?zS:zBr)*dyn(e.sz.v||0);
          else if(deg===2){if(defl>.35)dp+=zBend*Math.min(defl*180/Math.PI,180)/90*dyn(e.sz.v||0)}
          let a1=(e.sz.w||0)*(e.sz.h||0),a2=(e2.sz.w||0)*(e2.sz.h||0);
          let shapeChange=e.sz.shape&&e2.sz.shape&&e.sz.shape!==e2.sz.shape;
          if((a1>0&&a2>0&&Math.max(a1,a2)/Math.min(a1,a2)>1.2)||shapeChange)dp+=zTr*dyn(e.sz.v||0);
          }
        }
      }
      n=up;
    }
    if(dp>worst)worst=dp;
  }
  return{dp:+worst.toFixed(1),by:anyF?"friction":"velocity"};
}
function rsPf(sys,node,angDeg,straight,child,parent){
  var st=(ce&&ce.settings)||{};
  if(!window.JarvisPhys||!JarvisPhys.useTable(st))return null;
  var dp=0;
  JarvisPhys.fittingsAt({st:st,sys:sys||"SUP",node:node,angle:angDeg,straight:!!straight,child:child,parent:parent}).forEach(function(it){dp+=it.dp});
  return dp;
}
function rsLinkDp(st,sys,riser){
  if(!st||!riser||typeof Us=="undefined"||!Us[st])return null;
  let calc=Us[st],bag=ce.storeys&&ce.storeys[st];
  if(!calc||!bag||!bag.nodes||!bag.segs)return null;
  let riserNode=null;
  for(let id in bag.nodes){let n=bag.nodes[id];if(n&&n.kind==="riser"&&n.riserId===riser.id&&(!sys||!n.sys||n.sys===sys)){riserNode=id;break}}
  if(!riserNode)return null;
  let segs=calc.segs||{},cur=riserNode,dp=0,any=false,guard=0;
  let stg=ce.settings||{};
  let zBend=stg.zetaBend!=null?+stg.zetaBend:.3,zS=stg.zetaStraight!=null?+stg.zetaStraight:.15,zBr=stg.zetaBranch!=null?+stg.zetaBranch:(stg.zetaTee!=null?+stg.zetaTee:.6);
  while(cur&&guard++<80){
    let n=bag.nodes[cur];
    if(n&&cur!==riserNode&&(n.kind==="source"||n.ahuId))break;
    let seg=null;
    for(let id in segs){if(segs[id]&&segs[id].down===cur&&segs[id].connected){seg=segs[id];break}}
    if(!seg)return any?dp:null;
    dp+=(seg.R||0)*(seg.L||0);any=true;
    let up=seg.up,fit=calc.fitting||{},ang=calc.fitAngle||{};
    let pfL=null;
    if(up&&(fit[up]==="bend"||fit[up]==="tee")){let par=null;for(let id2 in segs){if(segs[id2]&&segs[id2].down===up){par=segs[id2];break}}pfL=rsPf(sys||seg.sys,fit[up],ang[up]||90,false,seg,par)}
    if(pfL!=null)dp+=pfL;
    else{
    if(up&&fit[up]==="bend")dp+=zBend*Math.min(ang[up]||90,180)/90*(typeof wl==="function"?wl(seg.v||0):0);
    else if(up&&fit[up]==="tee")dp+=zBr*(typeof wl==="function"?wl(seg.v||0):0);
    if(zS&&up&&fit[up]==="tee"&&ang[up]>150)dp+=(zS-zBr)*(typeof wl==="function"?wl(seg.v||0):0);
    }
    cur=up;
  }
  return any?dp:null;
}
function rsJobPendingQ(riser,sys){
  var q=0;
  try{
    if(typeof rtState==="undefined"||!rtState||rtState.kind!=="storey"||!rtState.jobs)return 0;
    var rooms=$e[G]&&$e[G].data&&$e[G].data.rooms||[];
    var key=(sys==="ETA"||sys==="EHA")?"qEta":"qSup";
    var seen={};
    for(var i=0;i<rtState.jobs.length;i++){
      var j=rtState.jobs[i];
      if(!j||!j.rooms)continue;
      if(sys&&j.sys&&j.sys!==sys)continue;
      var jr=j.riser&&(j.riser.riser||j.riser);
      if(riser&&jr&&jr.id&&jr.id!==riser.id)continue;
      for(var k=0;k<j.rooms.length;k++){
        var id=j.rooms[k];
        if(seen[id])continue;
        var room=rooms.find(function(rm){return rm.id===id||String(rm.no)===String(id)||rm.no===id});
        if(!room)continue;
        var linked=false;
        try{
          var bag=ce.storeys&&ce.storeys[G];
          if(bag&&bag.nodes){
            for(var nid in bag.nodes){
              var nd=bag.nodes[nid];
              if(!nd||nd.kind!=="terminal")continue;
              if(nd.roomId!==room.id&&String(nd.roomNo)!==String(room.no))continue;
              if(sys&&nd.sys&&nd.sys!==sys)continue;
              for(var sid in bag.segs){var sg=bag.segs[sid];if(sg&&(sg.a===nid||sg.b===nid)){linked=true;break}}
              if(linked)break;
            }
          }
        }catch(e1){}
        if(linked)continue;
        seen[id]=1;
        var f=Et(G,room,z());
        q+=+f[key]||0;
      }
    }
  }catch(e){return 0}
  return q;
}
function rsDesignQ(riser,sys){
  sys=sys||(riser&&riser.sys)||"SUP";
  var q=0;
  if(riser&&typeof riserLocalQ==="function"){
    for(var st in (ce.storeys||{})){try{q+=riserLocalQ(st,riser.id)}catch(e){}}
  }
  if(q>1)return Math.round(q);
  var pending=0;
  try{pending=rsJobPendingQ(riser,sys)}catch(e2){}
  if(pending>1)return Math.round(q+pending);
  return Math.round(q);
}
window.rsDesignQ=rsDesignQ;
function rsMainsQ(ahu,sys,riser){
  var list=[];
  for(var id in (ce.risers||{})){
    var r=ce.risers[id];
    if(!r||(sys&&r.sys&&r.sys!==sys))continue;
    if(riser&&riser.shaftId&&r.shaftId!==riser.shaftId)continue;
    if(ahu&&r.ahuId&&ahu.id&&r.ahuId!==ahu.id)continue;
    list.push(r);
  }
  if(riser&&!list.some(function(r){return r.id===riser.id}))list.push(riser);
  var connected=0;
  for(var i=0;i<list.length;i++){
    var q=0;
    for(var st in (ce.storeys||{})){try{q+=riserLocalQ(st,list[i].id)}catch(e){}}
    if(q>1)connected+=q;
  }
  if(connected>1){
    var pending=0;
    try{pending=rsJobPendingQ(riser,sys)}catch(e){}
    return Math.round(connected+(pending>1?pending:0));
  }
  return rsDesignQ(list[0]||riser,sys);
}
function pathIncludesMain(st,sourceId){
  var bag=ce.storeys&&ce.storeys[st];
  var node=bag&&bag.nodes&&bag.nodes[sourceId];
  if(!node||node.kind==="riser")return false;
  if(node.kind!=="source"||!node.ahuId)return false;
  for(var id in bag.nodes){
    var n=bag.nodes[id];
    if(n&&n.kind==="riser"&&Math.hypot((n.x||0)-node.x,(n.y||0)-node.y)<=1.2)return false;
  }
  return true;
}
window.pathIncludesMain=pathIncludesMain;
function rsFailWhy(job,err){
  err=err||(job&&job.err)||"no route";
  if(err==="timeout")return "No route: the search timed out. Try fewer rooms or a closer shaft.";
  if(/no riser/i.test(err))return "No route: this storey has no riser. Draw the main line or place a riser in the shaft.";
  try{
    var sh=job&&job.shaft;
    var pt=job&&(job.plan||job.src||(job.riser&&{x:job.riser.x,y:job.riser.y}));
    if(sh&&pt&&window.__shaftHitsWall&&__shaftHitsWall(pt.x,pt.y))return "No route: the shaft sits on a wall. Move it into a free room and try again.";
    if(sh&&window.__shaftHitsWall&&__shaftHitsWall(+sh.x,+sh.y))return "No route: the shaft sits on a wall. Move it into a free room and try again.";
  }catch(e){}
  if(/no route|fail/i.test(String(err)))return "No route: no free path from the shaft to these rooms.";
  return String(err);
}
window.rsFailWhy=rsFailWhy;
function critPathText(){
  var bits=[];
  ["SUP","ETA"].forEach(function(sys){
    var c=typeof sysCritPa==="function"?sysCritPa(sys):null;
    if(!c||!(c.dp>0))return;
    var name=sys==="SUP"?"ZUL":"ABL";
    var n=typeof $==="function"?$(c.dp,1):(+c.dp).toFixed(1);
    bits.push(name+" "+n+" Pa");
  });
  return bits.join(" · ");
}
window.critPathText=critPathText;
function rsRiserDp(riser,ahuSt,here){
  if(!riser)return null;
  let i0=ke.indexOf(ahuSt),i1=ke.indexOf(here);
  if(i0<0||i1<0||i0===i1)return null;
  let lo=Math.min(i0,i1),hi=Math.max(i0,i1),dp=0,any=false,v=0;
  let pack=typeof sn!=="undefined"&&sn&&sn.risers?sn.risers[riser.id]:null;
  if(pack&&pack.pieces){
    for(let p of pack.pieces){
      if(!(p.Q>1))continue;
      let a=ke.indexOf(p.from),b=ke.indexOf(p.to);
      if(a<0||b<0)continue;
      let plo=Math.min(a,b),phi=Math.max(a,b);
      if(plo<lo||phi>hi)continue;
      dp+=(p.R||0)*(p.L||0);if(p.v)v=p.v;any=true;
    }
  }
  let z=(ce.settings&&ce.settings.zetaBranch!=null)?+ce.settings.zetaBranch:((ce.settings&&ce.settings.zetaTee)||.6);
  if(any&&dp>0.05){
    dp+=((window.JarvisPhys&&JarvisPhys.useTable(ce.settings||{}))?JarvisPhys.teeZeta("branch",.25,riser.sys==="ETA"||riser.sys==="EHA"):z)*(typeof wl==="function"?wl(v,riser.sys):.6*v*v);
    return dp;
  }
  let L=0;
  try{
    if(typeof vI==="function"){
      let z0=vI(ahuSt),z1=vI(here);
      if(isFinite(z0)&&isFinite(z1))L=Math.abs(z1-z0);
    }
  }catch(e){}
  if(!(L>0.2))L=Math.abs(i1-i0)*3.2;
  let Q=rsDesignQ(riser,riser.sys);
  if(!(Q>1)||typeof sizeRiserPiece!=="function")return null;
  let sz=sizeRiserPiece(riser,Q,ce.settings||{});
  v=sz&&sz.v||0;
  return (sz&&sz.R||0)*L+((window.JarvisPhys&&JarvisPhys.useTable(ce.settings||{}))?JarvisPhys.teeZeta("branch",.25,riser.sys==="ETA"||riser.sys==="EHA"):z)*(typeof wl==="function"?wl(v,riser.sys):0);
}
function rsTrunkMainPa(ahu,sys,riser){
  if(!ahu||typeof sizeAware!="function")return null;
  let trunks=[];
  try{trunks=(z().trunks||[]).filter(t=>t&&t.kind==="ahu-shaft"&&t.ahuId===ahu.id&&(!t.sys||t.sys===sys)&&t.status!=="ignored")}catch(e){trunks=[]}
  if(!trunks.length)return null;
  let Q=0;
  try{Q=rsMainsQ(ahu,sys,riser)}catch(e){Q=0}
  if(!(Q>0)){try{let g=typeof gi!=="undefined"&&gi&&riser&&gi[riser.shaftId];if(g)Q=sys==="ETA"?(g.qEta||0):(g.qSup||0)}catch(e){}}
  if(!(Q>0))return null;
  let vmax=5;
  try{vmax=window.__kcVelFor?__kcVelFor("main"):5}catch(e){}
  let sz=sizeAware(Q,{vmax:vmax,rmax:ce.settings&&ce.settings.rmax,k:ce.settings&&ce.settings.k,maxW:ce.settings&&ce.settings.maxW});
  let zB=ce.settings&&ce.settings.zetaBend!=null?+ce.settings.zetaBend:.3;
  let dp=0;
  for(let t of trunks){
    let pts=t.pts||[],L=0;
    for(let i=1;i<pts.length;i++)L+=Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]);
    dp+=(sz.R||0)*L;
    if(window.JarvisPhys&&JarvisPhys.useTable(ce.settings||{})){
      for(let i=1;i<pts.length-1;i++){
        let ax=pts[i][0]-pts[i-1][0],ay=pts[i][1]-pts[i-1][1],bx=pts[i+1][0]-pts[i][0],by=pts[i+1][1]-pts[i][1];
        let c=(ax*bx+ay*by)/((Math.hypot(ax,ay)||1)*(Math.hypot(bx,by)||1));
        let defl=Math.acos(Math.max(-1,Math.min(1,c)))*180/Math.PI;
        if(defl>1)dp+=JarvisPhys.bendZeta(defl,{rd:ce.settings.bendRd,shape:sz.shape,w:sz.w,h:sz.h})*wl(sz.v||0,sys);
      }
    }else dp+=Math.max(0,pts.length-2)*zB*(typeof wl==="function"?wl(sz.v||0):0);
  }
  return dp;
}
function rsUpstreamPa(job){
  let riser=rsJobRiser(job);
  if(!riser)return{dp:0,note:null};
  let ahu=null;
  try{
    let id=riser.ahuId;
    if(!id&&job.shaft&&job.shaft.ahuId)id=job.shaft.ahuId;
    if(!id&&job.shaftId){let sh=(z().shafts||[]).find(s=>s.id===job.shaftId);if(sh)id=sh.ahuId}
    ahu=(z().ahus||[]).find(a=>a.id===id);
  }catch(e){ahu=null}
  if(!ahu||!ahu.storey)return{dp:0,note:null};
  let sys=(job&&job.sys)||riser.sys;
  function mainOf(st){let link=rsLinkDp(st,sys,riser);return link!=null?link:rsTrunkMainPa(ahu,sys,riser)}
  if(ahu.storey===G)return{dp:mainOf(G)||0,note:null};
  let blocked=false;
  try{if(window.__scopeStorey&&!window.__scopeStorey(ahu.storey))blocked=true}catch(e){}
  let main=mainOf(ahu.storey);
  let rise=rsRiserDp(riser,ahu.storey,G);
  if(blocked&&main==null&&rise==null)return{dp:0,note:"upstream not in scope"};
  return{dp:(main||0)+(rise||0),note:null};
}
function rsDecorate(vars,job){
  if(!vars||!vars.length||typeof sizeSection!="function")return;
  job=job||{};
  let sys=job.sys||(typeof Vn!="undefined"?Vn:"SUP");
  let src=job.src||(job.riser&&isFinite(+job.riser.x)?{x:+job.riser.x,y:+job.riser.y}:null);
  let up=rsUpstreamPa(Object.assign({sys:sys},job));
  for(let v of vars){
    if(!v||!v.metrics||v.metrics._sized)continue;
    let res=v.result||{};
    let vsrc=v.source&&isFinite(+v.source.x)?{x:+v.source.x,y:+v.source.y}:src;
    let dp=rsPathDp(res.segments||[],res.terminals||[],vsrc,sys);
    if(v.metrics._score0==null)v.metrics._score0=+v.score||0;
    v.metrics.dpPa=up.note?dp.dp:+((dp.dp||0)+(up.dp||0)).toFixed(1);
    if(up.note)v.metrics.dpNote=up.note;else delete v.metrics.dpNote;
    v.metrics.dpBy=dp.by;
    v.metrics._sized=1;
    v.score=+(v.metrics._score0+(v.metrics.dpPa||0)*0.4).toFixed(2);
    if(!(v.score>0))v.score=1;
  }
  let keep=[];
  for(let v of vars){
    if(!v||!v.result)continue;
    if(v.result.linked===false)continue;
    let flow=false,terms=v.result.terminals||[];
    for(let t of terms){
      let q=0;
      try{q=(typeof rsRoomQ==="function"?(rsRoomQ(t.roomId,sys)||0)+(rsRoomQ(t.no,sys)||0):0)}catch(e){}
      if(q>1)flow=true;
    }
    if(flow&&!(v.metrics&&v.metrics.dpPa>0))continue;
    keep.push(v);
  }
  if(keep.length&&keep.length<vars.length){vars.length=0;for(let v of keep)vars.push(v)}
  vars.sort(function(a,b){return (a.score||0)-(b.score||0)});
}
window.rsDecorate=rsDecorate;
function rsJoinOne(st,riser){
  if(!st||!riser||!$e[st])return false;
  var bag=ce.storeys&&ce.storeys[st];
  if(!bag||!bag.nodes)return false;
  var hit=null;
  try{hit=rsNodeOf(riser,st)}catch(e){hit=null}
  if(!hit)return false;
  var adj={};
  for(var id in bag.nodes)adj[id]=[];
  for(var sid in bag.segs){var sg=bag.segs[sid];if(!sg||!adj[sg.a]||!adj[sg.b])continue;adj[sg.a].push(sg.b);adj[sg.b].push(sg.a)}
  var seen={},q=[hit.id];seen[hit.id]=1;
  for(var i=0;i<q.length;i++){var nb=adj[q[i]]||[];for(var j=0;j<nb.length;j++)if(!seen[nb[j]]){seen[nb[j]]=1;q.push(nb[j])}}
  window.__rsHealTried=window.__rsHealTried||{};
  var skip={};
  for(var guard=0;guard<8;guard++){
    var best=null,bd=80;
    for(var id2 in bag.nodes){
      if(seen[id2]||skip[id2])continue;
      var n=bag.nodes[id2];
      if(!n||n.kind!=="terminal")continue;
      if(n.sys&&riser.sys&&n.sys!==riser.sys)continue;
      var d=Math.hypot(n.x-hit.node.x,n.y-hit.node.y);
      if(d<bd){bd=d;best=id2}
    }
    if(!best)return false;
    var comp={},cq=[best];
    for(var i2=0;i2<cq.length;i2++){
      var u=cq[i2];if(comp[u]||seen[u])continue;comp[u]=1;
      var nb2=adj[u]||[];
      for(var j2=0;j2<nb2.length;j2++)if(!seen[nb2[j2]]&&!comp[nb2[j2]])cq.push(nb2[j2]);
    }
    var node=best,nd=bd;
    for(var cid in comp){
      var cn=bag.nodes[cid];if(!cn)continue;
      var d2=Math.hypot(cn.x-hit.node.x,cn.y-hit.node.y);
      if(d2<nd){nd=d2;node=cid}
    }
    var hasSeg=false;for(var sid3 in bag.segs){var sg3=bag.segs[sid3];if(sg3&&comp[sg3.a]&&comp[sg3.b]){hasSeg=true;break}}
    if(!hasSeg){for(var cid3 in comp)skip[cid3]=1;continue}
    var key=st+"|"+riser.id+"|"+node;
    if(window.__rsHealTried[key]){for(var cid2 in comp)skip[cid2]=1;continue}
    window.__rsHealTried[key]=1;
    if(typeof rsOrthoTo==="function")rsOrthoTo(st,hit.id,bag.nodes[node].x,bag.nodes[node].y,node,riser.sys,"JN"+riser.sys);
    else rsPutSeg(st,hit.id,node,"JN"+riser.sys);
    return true;
  }
  return false;
}
function rsHealConnect(){
  return;
  if(window.__rsHealing)return;
  if(typeof Jt!=="undefined"&&Jt)return;
  if(typeof pt!=="undefined"&&pt)return;
  var sig="",nSeg=0;
  try{
    var risers=ce&&ce.risers||{};
    var ids=Object.keys(risers).sort();
    sig=ids.map(function(id){var r=risers[id];return id+":"+(r&&r.ahuId||"")}).join("|");
    var trunks=(z().trunks||[]);
    sig+="#"+trunks.map(function(t){return t&&(t.id+":"+t.status+":"+(t.sys||""))}).join(",");
    for(var st in (ce.storeys||{}))nSeg+=Object.keys((ce.storeys[st]&&ce.storeys[st].segs)||{}).length;
  }catch(e){return}
  if(window.__rsHealSig===sig&&!(nSeg>(window.__rsHealN||0)))return;
  if(window.__rsHealSig!==sig)window.__rsHealTried={};
  window.__rsHealSig=sig;
  window.__rsHealN=nSeg;
  window.__rsHealing=1;
  try{
    var bagR=ce&&ce.risers||{};
    for(var id in bagR){
      var r=bagR[id];
      if(!r||!r.ahuId)continue;
      var sts=r.storeys&&r.storeys.length?r.storeys:[];
      for(var si=0;si<sts.length;si++){
        var st=sts[si];
        if(st!==G)continue;
        if(!$e[st])continue;
        for(var pass=0;pass<24;pass++){if(!rsJoinOne(st,r))break}
      }
    }
  }catch(e2){}
  window.__rsHealing=0;
}
window.rsHealConnect=rsHealConnect;
function sysCritPa(sys){
  var worst=null;
  if(typeof Us==="undefined"||!Us)return null;
  for(var st in Us){
    var calc=Us[st];
    if(!calc||!calc.systems)continue;
    for(var i=0;i<calc.systems.length;i++){
      var sy=calc.systems[i];
      if(!sy||(sys&&sy.sys!==sys)||!sy.crit)continue;
      var dp=+sy.crit.dp||0,up=0,riser=null,ahu=null;
      try{
        var bag=ce.storeys&&ce.storeys[st];
        var node=bag&&bag.nodes&&bag.nodes[sy.source];
        if(node&&node.kind==="riser")riser=ce.risers[node.riserId];
        else if(node&&node.ahuId){
          ahu=(z().ahus||[]).find(function(a){return a.id===node.ahuId});
        }
        if(riser&&riser.ahuId)ahu=(z().ahus||[]).find(function(a){return a.id===riser.ahuId});
        if(!riser&&ahu){
          for(var rid in (ce.risers||{})){
            var rr=ce.risers[rid];
            if(!rr||rr.ahuId!==ahu.id)continue;
            if(sy.sys&&rr.sys&&rr.sys!==sy.sys)continue;
            riser=rr;break;
          }
        }
        if(ahu){
          var includes=false;
          try{includes=pathIncludesMain(st,sy.source)}catch(e2){}
          var main=includes?0:(rsTrunkMainPa(ahu,sy.sys,riser)||0);
          var rise=riser?(rsRiserDp(riser,ahu.storey,st)||0):0;
          up=main+rise;
        }
      }catch(e){}
      var total=dp+up;
      if(!worst||total>worst.dp)worst={dp:+total.toFixed(1),storey:st,sys:sy.sys,name:sy.name,dpStorey:+dp.toFixed(1),up:+up.toFixed(1),L:sy.crit.L||0};
    }
  }
  return worst;
}
window.sysCritPa=sysCritPa;
function rsRefreshDp(){
  if(typeof rtState==="undefined"||!rtState)return;
  var stg=ce&&ce.settings||{};
  var sig=[stg.zetaBend,stg.zetaStraight,stg.zetaBranch,stg.zetaTrans,stg.zetaTee,stg.rmax,stg.vmax,stg.roundMaxMm].join("|");
  if(window.__dpSig===sig)return;
  window.__dpSig=sig;
  function bump(vars,job){
    (vars||[]).forEach(function(v){if(v&&v.metrics)delete v.metrics._sized});
    try{rsDecorate(vars,job||{})}catch(e){}
  }
  if(rtState.kind==="storey"&&rtState.jobs){
    rtState.jobs.forEach(function(j){if(j&&j.variants)bump(j.variants,j)});
    try{rsPaint()}catch(e){}
  }else if(rtState.variants){
    bump(rtState.variants,{sys:rtState.sys,src:rtState.source,shaftId:rtState.shaftId,anchorId:rtState.anchorId});
    try{rtPaintBar()}catch(e){}
  }
}
Be=(function(orig){return function(t){
  window.__riserQCache=new Map();
  window.__riserSecGen=(window.__riserSecGen||0)+1;
  try{if(!t||!t.light){try{rsMirrorStoreys()}catch(e0){}rsHealConnect()}}catch(e){}
  var r=orig.apply(this,arguments);
  try{rsRefreshDp()}catch(e2){}
  return r;
}})(Be);
P_=(function(orig){return function(){
  var r=orig.apply(this,arguments);
  try{
    var hud=document.getElementById("hud");
    if(!hud||typeof sysCritPa!=="function")return r;
    var bits=[];
    ["SUP","ETA","ODA","EHA"].forEach(function(sys){
      var c=sysCritPa(sys);
      if(!c||!(c.dp>0))return;
      var name=sys==="SUP"?"ZUL":sys==="ETA"?"ABL":sys==="ODA"?"AUL":"FOL";
      bits.push(name+" \u0394p AHU \u2192 terminal "+(typeof $==="function"?$(c.dp,1):(+c.dp).toFixed(1))+" Pa");
    });
    var el=document.getElementById("hudcrit");
    if(!bits.length){if(el)el.remove();return r}
    if(!el){el=document.createElement("div");el.id="hudcrit";el.className="hudsys";hud.appendChild(el)}
    el.innerHTML='<div class="hudname">Critical path</div><div class="muted small">'+bits.join(" \u00B7 ")+"</div>";
  }catch(e){}
  return r;
}})(P_);
function rsAnnotate(input,job){
  if(!input||!job)return;
  var want={};
  (job.rooms||[]).forEach(function(id){want[String(id)]=1});
  var terms=[],nodes=(typeof Q==="function"&&Q()&&Q().nodes)||{};
  for(var id in nodes){
    var n=nodes[id];
    if(!n||n.kind!=="terminal"||(n.sys&&job.sys&&n.sys!==job.sys))continue;
    if(!want[String(n.roomId)]&&!want[String(n.roomNo)])continue;
    if(!isFinite(+n.x)||!isFinite(+n.y))continue;
    terms.push({x:+n.x,y:+n.y,roomId:n.roomId,no:n.roomNo});
  }
  if(terms.length)input.terminals=terms;
  // the other system's grilles in the same rooms: runs keep clear of them
  var avoid=[];
  for(var id2 in nodes){var m=nodes[id2];if(!m||m.kind!=="terminal"||!m.sys||!job.sys||m.sys===job.sys)continue;if(!want[String(m.roomId)]&&!want[String(m.roomNo)])continue;if(isFinite(+m.x)&&isFinite(+m.y))avoid.push([+m.x,+m.y])}
  if(avoid.length)input.avoidPts=avoid;
  var drawn=[],trunks=(typeof z==="function"&&z()&&z().trunks)||[];
  for(var i=0;i<trunks.length;i++){
    var t=trunks[i];
    if(!t||t.status==="ignored"||!t.pts||t.pts.length<2)continue;
    if(t.storey&&t.storey!==G)continue;
    if(t.sys&&job.sys&&t.sys!==job.sys)continue;
    if(t.branch)continue;
    var main=t.kind==="ahu-shaft"||t.kind==="storey-main"||t.level==="main"||t.duty==="main";
    if(!main)continue;
    drawn.push(t.pts.map(function(p){return [+p[0],+p[1]]}));
  }
  if(drawn.length)input.drawnList=drawn;
  var data=$e[G]&&$e[G].data;
  var ol=data&&data.outline&&data.outline[0]&&data.outline[0].outer;
  if(ol&&ol.length>=3)input.outline=ol.map(function(p){return [+p[0],+p[1]]});
  if(job.shaft&&typeof shaftAt==="function"){
    var o=shaftAt(job.shaft,G),poly=o&&o.outline&&o.outline.length>=3?o.outline:job.shaft.outline;
    if(poly&&poly.length>=3){
      var a=0;
      for(var k=0;k<poly.length;k++){
        var p=poly[k],q=poly[(k+1)%poly.length];
        var px=p&&p.x!=null?+p.x:+p[0],py=p&&p.y!=null?+p.y:+p[1];
        var qx=q&&q.x!=null?+q.x:+q[0],qy=q&&q.y!=null?+q.y:+q[1];
        a+=px*qy-qx*py;
      }
      if(Math.abs(a)/2>=3)input.freeShaft=poly.map(function(p){return [p&&p.x!=null?+p.x:+p[0],p&&p.y!=null?+p.y:+p[1]]});
    }
  }
}
rsPaint=function(){
  if(!rtState||rtState.kind!=="storey")return;
  var el=rtBar();
  el.innerHTML="";
  var note=document.createElement("div");
  note.style.cssText="flex:1 0 100%;color:#334";
  note.textContent="Route storey"+(rtState.unzoned&&rtState.unzoned.length?" · no zone: "+rtState.unzoned.slice(0,8).join(", "):"");
  el.appendChild(note);
  function sysName(sys){return sys==="ETA"?"ABL · ":sys==="SUP"?"ZUL · ":sys==="ODA"?"AUL · ":sys==="EHA"?"FOL · ":""}
  rtState.jobs.forEach(function(job,idx){
    var head=sysName(job.sys)+((job.shaft&&job.shaft.name)||(job.zone&&job.zone.id)||"");
    var vars=job.variants||[];
    if(job.err||!vars.length){
      var bad=document.createElement("button");
      bad.type="button";
      bad.style.cssText="text-align:left;font:inherit;padding:6px 8px;border:1px solid #d5dbe3;border-radius:8px;background:#fff;cursor:default;min-width:140px";
      bad.innerHTML="<b>"+oe(head)+"</b><div>"+oe(typeof rsFailWhy==="function"?rsFailWhy(job,job.err||"no route"):(job.err||"no route"))+"</div>";
      el.appendChild(bad);
      return;
    }
    vars.slice(0,3).forEach(function(v,vi){
      var m=v.metrics||{};
      var un=typeof rsUnreachCount==="function"?rsUnreachCount(v.result&&v.result.unreachable):((v.result&&v.result.unreachable||[]).length);
      var line=(v.label?v.label+" · ":"")+rtLine(m)+(un?" · "+un+" unreachable":"");
      var card=document.createElement("button");
      card.type="button";
      card.style.cssText="text-align:left;font:inherit;padding:6px 8px;border:1px solid "+(vi===(job.i||0)?"#18B6D6":"#d5dbe3")+";border-radius:8px;background:"+(vi===(job.i||0)?"#f3fbfd":"#fff")+";cursor:pointer;min-width:160px";
      card.innerHTML="<b>"+oe(head)+"</b><div>"+oe(line)+"</div><div>score "+oe(String(v.score!=null?v.score:""))+" · Accept</div>";
      card.onmouseenter=function(){if(!rtState||!rtState.jobs||!rtState.jobs[idx])return;rtState.jobs[idx].i=vi;try{if(rtG)rn(rtG);rsGhost()}catch(e){}};
      card.onclick=function(){if(!rtState||!rtState.jobs||!rtState.jobs[idx])return;rtState.jobs[idx].i=vi;rsAccept(idx)};
      el.appendChild(card);
    });
  });
  var all=document.createElement("button");
  all.type="button";
  all.textContent="Accept all";
  all.style.cssText="font:inherit;padding:6px 8px;border:1px solid #18B6D6;border-radius:8px;background:#f3fbfd;cursor:pointer";
  all.onclick=function(){rsAccept("all")};
  el.appendChild(all);
  var rej=document.createElement("button");
  rej.type="button";
  rej.textContent="Reject";
  rej.style.cssText="font:inherit;padding:6px 8px;border:1px solid #d5dbe3;border-radius:8px;background:#fff;cursor:pointer";
  rej.onclick=function(){rtAskReject()};
  el.appendChild(rej);
};

/* P24c-fix2: a Route storey card is priced on exactly the network Accept
   writes. Each variant is written into the live model (same rsBindJob /
   rsWrite / rsRecordMain / rsAssignServed chain as rsAccept, then the same
   settle passes), the storey is calculated with Ml, and the model is put back. */
function rsStoreyCalc(st){var o=$e[st];return Ml({nodes:Q(st).nodes,segs:Q(st).segs,settings:ce.settings,roomQ:z_(st),segMaxH:Zd(st)},o&&o.data?o.data.rooms:[])}
function rsWantTerms(job,sys){var want={},out=[];(job.rooms||[]).forEach(function(id){want[String(id)]=1});var nodes=Q().nodes;for(var id in nodes){var n=nodes[id];if(!n||n.kind!=="terminal"||(n.sys&&sys&&n.sys!==sys))continue;if(!want[String(n.roomId)]&&!want[String(n.roomNo)])continue;out.push(id)}return out}
function rsTrial(job,v){
  if(window.__rsTrial||!job||!job.src)return null;
  var sys=job.sys||"SUP",snap=mn(),keepUs=Us,res=null;
  var tj=Object.assign({},job,{variants:[v],i:0,riser:job.riser?Object.assign({},job.riser):null,src:Object.assign({},job.src)});
  window.__rsTrial=1;
  try{
    var before={};for(var sid in Q().segs)before[sid]=1;
    var want=rsWantTerms(job,sys);
    Us=Object.assign({},keepUs);
    try{rsBindJob(tj,sys)}catch(e){}
    rsWrite(tj,sys,"t");
    try{rsRecordMain(sys)}catch(e){}
    try{rsAssignServed()}catch(e){}
    var recalc=function(){Us[G]=rsStoreyCalc(G)};
    recalc();
    try{window.__routeSettleSync&&window.__routeSettleSync(recalc)}catch(e){}
    recalc();
    var U=Us[G],fed={};
    (U.paths||[]).forEach(function(p){fed[p.terminal]=1});
    var dp=0;(U.systems||[]).forEach(function(s){if(s&&s.sys===sys&&s.crit&&+s.crit.dp>dp)dp=+s.crit.dp});
    var L=0,b=Q();for(var sid2 in b.segs){if(before[sid2])continue;var s=b.segs[sid2],na=b.nodes[s.a],nb=b.nodes[s.b];if(na&&nb)L+=Math.hypot(na.x-nb.x,na.y-nb.y)}
    var un=[],seen={};
    want.forEach(function(tid){if(fed[tid])return;var n=b.nodes[tid];var rid=n&&(n.roomId||n.roomNo);if(rid==null||seen[rid])return;seen[rid]=1;un.push({room:rid,no:n.roomNo,why:(v.result&&v.result.why&&v.result.why[rid])||((v.result.terminals||[]).some(function(t){return String(t.roomId)===String(rid)})?"branch not joined to the trunk":"not reached by this trunk")})});
    res={dp:+dp.toFixed(1),L:+L.toFixed(1),conn:want.filter(function(t){return fed[t]}).length,want:want.length,un:un};
  }catch(e){console.warn("route trial",e);res=null}
  finally{
    ce=JSON.parse(snap);
    try{Na()}catch(e){}
    Us=keepUs;
    try{kcTouch=new Set()}catch(e){}
    window.__rsTrial=0;
  }
  return res;
}
rsDecorate=function(vars,job){
  if(!vars||!vars.length)return;
  job=job||{};
  for(var i=0;i<vars.length;i++){var v=vars[i];if(!v||!v.metrics||!v.result)continue;if(v.metrics._sized&&v.metrics._trial)continue;
    var t=rsTrial(job,v);
    if(t){v.metrics.dpPa=t.dp;v.metrics.lengthM=t.L;v.metrics.connected=t.conn;v.metrics.wanted=t.want;v.metrics.unreach=t.un.length;v.result.unreachable=t.un.map(function(u){return u.room});v.result.unreach=t.un;delete v.metrics.dpNote;v.metrics._trial=1}
    v.metrics._sized=1;
    var m=v.metrics;v._cost=(m.lengthM||0)+(m.dpPa||0)*0.6+(m.bends||0)+(m.penetrations||0)*2;
  }
  var best=Math.max.apply(null,vars.map(function(v){return (v&&v.metrics&&v.metrics.connected)||0}));
  if(best>0){var keep=vars.filter(function(v){return v&&v.metrics&&v.metrics.connected>0});vars.length=0;keep.forEach(function(v){vars.push(v)})}
  vars.sort(function(a,b){var ua=(a.metrics&&a.metrics.unreach)||0,ub=(b.metrics&&b.metrics.unreach)||0;if(ua!==ub)return ua-ub;return (a._cost||0)-(b._cost||0)});
  var lo=Math.min.apply(null,vars.map(function(v){return v._cost||1}))||1;
  var u0=(vars[0]&&vars[0].metrics&&vars[0].metrics.unreach)||0;
  vars.forEach(function(v){var u=(v.metrics&&v.metrics.unreach)||0;v.score=Math.max(1,Math.round(100*lo/(v._cost||lo))-10*(u-u0))});
  if(job.variants===vars)job.i=0;
};
window.rsDecorate=rsDecorate;
rsPaint=function(){
  if(!rtState||rtState.kind!=="storey")return;
  var el=rtBar();el.innerHTML="";
  var note=document.createElement("div");note.style.cssText="flex:1 0 100%;color:#334";
  note.textContent="Route storey · cards show the network Accept writes"+(rtState.unzoned&&rtState.unzoned.length?" · no zone: "+rtState.unzoned.slice(0,8).join(", "):"");
  el.appendChild(note);
  function sysName(s){return s==="ETA"?"ABL · ":s==="SUP"?"ZUL · ":s==="ODA"?"AUL · ":s==="EHA"?"FOL · ":""}
  rtState.jobs.forEach(function(job,idx){
    var head=sysName(job.sys)+((job.shaft&&job.shaft.name)||(job.zone&&job.zone.id)||"");
    var vars=job.variants||[];
    if(job.err||!vars.length){var bad=document.createElement("button");bad.type="button";bad.style.cssText="text-align:left;font:inherit;padding:6px 8px;border:1px solid #d5dbe3;border-radius:8px;background:#fff;cursor:default;min-width:140px";bad.innerHTML="<b>"+oe(head)+"</b><div>"+oe(typeof rsFailWhy==="function"?rsFailWhy(job,job.err||"no route"):job.err||"no route")+"</div>";el.appendChild(bad);return}
    vars.slice(0,3).forEach(function(v,vi){
      var m=v.metrics||{},un=(v.result&&v.result.unreach)||[];
      var line=(v.label?v.label+" · ":"")+rtLine(m)+(m.wanted?" · "+m.connected+"/"+m.wanted+" terminals":"")+(un.length?" · "+un.length+" unreachable":"");
      var why=un.slice(0,3).map(function(u){return (u.no||u.room)+": "+u.why}).join("; ")+(un.length>3?" …":"");
      var sel=vi===(job.i||0);
      var card=document.createElement("button");card.type="button";
      card.style.cssText="text-align:left;font:inherit;padding:6px 8px;border:1px solid "+(sel?"#18B6D6":"#d5dbe3")+";border-radius:8px;background:"+(sel?"#f3fbfd":"#fff")+";cursor:pointer;min-width:160px;max-width:320px";
      card.title=un.map(function(u){return (u.no||u.room)+": "+u.why}).join("\n");
      card.innerHTML="<b>"+oe(head)+"</b><div>"+oe(line)+"</div>"+(why?"<div class=\"rsunwhy\" style=\"color:#a15c00;font-size:11px\">"+oe(why)+"</div>":"")+"<div>score "+oe(String(v.score!=null?v.score:""))+(vi===0?" · best":"")+" · Accept</div>";
      card.onmouseenter=function(){if(!rtState||!rtState.jobs||!rtState.jobs[idx])return;rtState.jobs[idx].i=vi;try{if(rtG)rn(rtG);rsGhost()}catch(e){}};
      card.onclick=function(){if(!rtState||!rtState.jobs||!rtState.jobs[idx])return;rtState.jobs[idx].i=vi;rsAccept(idx)};
      el.appendChild(card);
    });
  });
  var all=document.createElement("button");all.type="button";all.textContent="Accept all";all.style.cssText="font:inherit;padding:6px 8px;border:1px solid #18B6D6;border-radius:8px;background:#f3fbfd;cursor:pointer";
  all.onclick=function(){if(rtState&&rtState.jobs)rtState.jobs.forEach(function(j){j.i=0});rsAccept("all")};el.appendChild(all);
  var rej=document.createElement("button");rej.type="button";rej.textContent="Reject";rej.style.cssText="font:inherit;padding:6px 8px;border:1px solid #d5dbe3;border-radius:8px;background:#fff;cursor:pointer";rej.onclick=function(){rtAskReject()};el.appendChild(rej);
};

/* P24d — two shafts per system, clean angles, card selection.
   - A duplicate is only a duplicate inside this riser's own network: the
     second shaft's trunk of the same system is no longer dropped where it
     shares the corridor with the first one (that left it at 0 m³/h).
   - Trunk joints never snap onto terminals (that zig-zagged trunks through
     terminals and could join two risers' networks); only the router's own
     branch ends become the room's terminal.
   - After writing, every duct that is not a multiple of 45° is straightened:
     short skews move the joint (and its short run), otherwise an L bend.
   - Clicking a card selects it, its Accept button accepts that one card,
     hover only previews; Accept all writes each job's selected card. */
function rsOwnNet(startId){
  var seen=new Set();if(!startId||!Q().nodes[startId])return seen;
  var adj={};for(var sid in Q().segs){var s=Q().segs[sid];if(!s)continue;(adj[s.a]||(adj[s.a]=[])).push(s.b);(adj[s.b]||(adj[s.b]=[])).push(s.a)}
  var st=[startId];seen.add(startId);
  while(st.length){var u=st.pop();var nb=adj[u]||[];for(var i=0;i<nb.length;i++)if(!seen.has(nb[i])){var nn=Q().nodes[nb[i]];if(nn&&nn.kind==="source")continue;seen.add(nb[i]);st.push(nb[i])}}
  return seen;
}
function rsDupOwn(a,b,own){
  var na=Q().nodes[a],nb=Q().nodes[b];if(!na||!nb)return false;
  for(var id in Q().segs){var s=Q().segs[id];if(!s)continue;
    if((s.a===a&&s.b===b)||(s.a===b&&s.b===a))return true;
    if(!own.has(s.a)||!own.has(s.b))continue;
    var sa=Q().nodes[s.a],sb=Q().nodes[s.b];if(!sa||!sb)continue;
    var d1=Math.hypot(sa.x-na.x,sa.y-na.y)+Math.hypot(sb.x-nb.x,sb.y-nb.y);
    var d2=Math.hypot(sa.x-nb.x,sa.y-nb.y)+Math.hypot(sb.x-na.x,sb.y-na.y);
    // short stubs (weld pieces of 0.1-0.2 m) are never duplicates of each other
    var lim=Math.min(0.3,0.4*Math.min(Math.hypot(na.x-nb.x,na.y-nb.y),Math.hypot(sa.x-sb.x,sa.y-sb.y)));
    if(Math.min(d1,d2)<lim)return true}
  return false;
}
function rsOdd(a,b){var dx=Math.abs(b.x-a.x),dy=Math.abs(b.y-a.y),l=Math.hypot(dx,dy);if(l<0.02)return false;if(Math.min(dx,dy)<=0.01)return false;if(Math.abs(dx-dy)<=0.012*l)return false;return true}
function rsStraighten(created,routeId,sys){
  var segsAt=function(id){var out=[];for(var sid in Q().segs){var s=Q().segs[sid];if(s&&(s.a===id||s.b===id))out.push(sid)}return out};
  var movable=function(id){var n=Q().nodes[id];return !!(n&&created.has(id)&&n.kind==="joint"&&!n.pinned)};
  function tryChain(id,horiz,val,skip){
    // move node id (and the nodes on its straight run) so that its y (horiz) or x equals val
    var run=[id],seen=new Set([id]),k=0;
    while(k<run.length){var u=run[k++],nu=Q().nodes[u];
      var ss=segsAt(u);
      for(var i=0;i<ss.length;i++){var sid=ss[i];if(sid===skip)continue;var s=Q().segs[sid],o=s.a===u?s.b:s.a,no=Q().nodes[o];if(!no)return false;
        var dx=Math.abs(no.x-nu.x),dy=Math.abs(no.y-nu.y);
        var along=horiz?dy<=0.01&&dx>0.01:dx<=0.01&&dy>0.01;   // same run: moves with us
        var across=horiz?dx<=0.01:dy<=0.01;                   // perpendicular: stays straight
        if(along){if(seen.has(o))continue;if(!movable(o))return false;seen.add(o);run.push(o);if(run.length>4)return false}
        else if(!across)return false}}
    run.forEach(function(nid){var n=Q().nodes[nid];if(horiz)n.y=+(+val).toFixed(3);else n.x=+(+val).toFixed(3)});
    return true;
  }
  for(var pass=0;pass<3;pass++){
    var changed=0;
    for(var sid in Q().segs){var s=Q().segs[sid];if(!s||s.routeId!==routeId)continue;
      var a=Q().nodes[s.a],b=Q().nodes[s.b];if(!a||!b||!rsOdd(a,b))continue;
      var dx=Math.abs(b.x-a.x),dy=Math.abs(b.y-a.y),horiz=dx>=dy,small=Math.min(dx,dy);
      var ok=false;
      if(small<=0.25){
        if(movable(s.b))ok=tryChain(s.b,horiz,horiz?a.y:a.x,sid);
        if(!ok&&movable(s.a))ok=tryChain(s.a,horiz,horiz?b.y:b.x,sid);
      }
      if(!ok){
        var fa=!movable(s.a),f=fa?a:(!movable(s.b)?b:a),o=f===a?b:a;
        var cx=horiz?f.x:o.x,cy=horiz?o.y:f.y;
        var cid=mr("joint",+cx,+cy,{sys:sys,routeId:routeId});created.add(cid);
        var A=s.a,B=s.b;delete Q().segs[sid];
        var s1=Lr(A,cid),s2=Lr(cid,B);
        if(s1)Q().segs[s1].routeId=routeId;if(s2)Q().segs[s2].routeId=routeId;
        try{cdMark("node:"+G+"|"+cid,"Jarvis (accepted)")}catch(e){}
      }
      changed++;
    }
    if(!changed)break;
  }
}
rsWrite=function(job,sys,salt){
  sys=job.sys||sys;
  var v=job.variants&&job.variants[job.i||0];
  if(!v||!job.src)return;
  var routeId="RS"+Date.now().toString(36)+(salt==null?"":salt);
  var rooms=($e[G]&&$e[G].data&&$e[G].data.rooms)||[];
  var nodes=new Map(),created=new Set();
  window.__rsUsedTerm={};
  var riserNode=job.riser&&job.riser.nodeId;
  var rn=riserNode&&Q().nodes[riserNode];
  if(v.source&&rn&&isFinite(+v.source.x)&&Math.hypot(+v.source.x-rn.x,+v.source.y-rn.y)>1.2){
    rn.x=+v.source.x;rn.y=+v.source.y;
    if(job.riser){job.riser.x=rn.x;job.riser.y=rn.y}
    var rid=rn.riserId;if(rid&&ce.risers&&ce.risers[rid]){ce.risers[rid].x=rn.x;ce.risers[rid].y=rn.y}
  }
  var rx=rn?rn.x:job.riser?job.riser.x:job.src.x,ry=rn?rn.y:job.riser?job.riser.y:job.src.y;
  var own=rsOwnNet(riserNode);
  // route terminal point -> the room's real terminal (same system, not taken)
  var termAt=[],taken={};
  (v.result.terminals||[]).forEach(function(t){
    if(!t||t.roomId==="__fix__")return;
    var best=null,bd=0.55;
    for(var id in Q().nodes){var n=Q().nodes[id];if(!n||n.kind!=="terminal"||(n.sys&&sys&&n.sys!==sys)||taken[id])continue;
      var d=Math.hypot(n.x-t.x,n.y-t.y);if(d<bd){bd=d;best=id}}
    if(best)taken[best]=1;
    termAt.push({t:t,id:best});
  });
  function termFor(x,y){for(var i=0;i<termAt.length;i++){var e=termAt[i];if(e.id&&Math.hypot(e.t.x-x,e.t.y-y)<0.12)return e.id}return null}
  function nodeAt(x,y,kind,extra){
    extra=extra||{};
    var tId=termFor(+x,+y);
    if(tId){window.__rsUsedTerm[tId]=1;own.add(tId);return tId}
    // P51: a new piece that ends on a pinned end node connects to that real node (the pinned run stays as it is)
    if(kind!=="terminal"&&job.pinAnchors){for(var pa=0;pa<job.pinAnchors.length;pa++){var pAn=job.pinAnchors[pa];if(window.Q().nodes[pAn.id]&&Math.hypot(+x-pAn.x,+y-pAn.y)<0.35){own.add(pAn.id);return pAn.id}}}
    if(kind!=="terminal"&&riserNode&&Math.hypot(+x-rx,+y-ry)<1.2)return riserNode;
    var k=(+x).toFixed(2)+","+(+y).toFixed(2);
    if(nodes.has(k)){var prev=nodes.get(k),pn=Q().nodes[prev];if(pn&&kind==="terminal"&&pn.kind==="joint")Object.assign(pn,{kind:"terminal"},extra);return prev}
    var id=mr(kind,+x,+y,Object.assign({sys:sys,routeId:routeId},extra));
    nodes.set(k,id);created.add(id);own.add(id);
    try{cdMark("node:"+G+"|"+id,"Jarvis (accepted)")}catch(e){}
    return id;
  }
  if(riserNode&&Q().nodes[riserNode])try{cdMark("node:"+G+"|"+riserNode,"Jarvis (accepted)")}catch(e){}
  else nodeAt(job.src.x,job.src.y,"joint",{});
  var segs=v.result.segments||[];
  for(var i=0;i<segs.length;i++){
    var s=segs[i],a=nodeAt(s.a[0],s.a[1],"joint",{}),b=nodeAt(s.b[0],s.b[1],"joint",{});
    if(a===b||rsDupOwn(a,b,own))continue;
    var sid=Lr(a,b);
    if(sid){Q().segs[sid].routeId=routeId;try{cdMark("seg:"+G+"|"+sid,"Jarvis (accepted)")}catch(e){}}
  }
  // route terminals with no real terminal: create one where the branch ends
  termAt.forEach(function(e){
    var t=e.t,room=null;
    for(var ri=0;ri<rooms.length;ri++){var rm=rooms[ri];if(rm.id===t.roomId||rm.no===t.roomId||String(rm.no)===String(t.no)){room=rm;break}}
    var tid=e.id||nodeAt(t.x,t.y,"terminal",{roomId:room&&room.id,roomNo:room&&room.no});
    var tn=Q().nodes[tid];if(!tn)return;
    var deg=0;for(var sid2 in Q().segs){var sg=Q().segs[sid2];if(sg&&(sg.a===tid||sg.b===tid))deg++}
    if(deg)return;
    var nearJ=null,njd=0.6;
    created.forEach(function(jid){var jn=Q().nodes[jid];if(!jn||jid===tid||jn.kind==="terminal")return;var jd=Math.hypot(jn.x-tn.x,jn.y-tn.y);if(jd<njd){njd=jd;nearJ=jid}});
    if(nearJ){var ls=Lr(tid,nearJ);if(ls)Q().segs[ls].routeId=routeId}
  });
  try{rsStraighten(created,routeId,sys)}catch(e){console.warn("straighten",e)}
};
rsGhost=function(){
  var y=Ft==="2d"?gt+.08:(typeof Xt==="function"?Xt():2.6);
  if(!rtState||!rtState.jobs)return;
  var hv=rtState.hover||null;
  rtState.jobs.forEach(function(job,idx){
    var vi=hv&&hv.job===job?hv.vi:(job.i||0);
    var v=job.variants&&job.variants[vi];if(!v)return;
    var dim=hv&&hv.job!==job;
    var mat=function(){return new ar({color:rsCol(idx),dashSize:.4,gapSize:.18,transparent:!0,opacity:dim?.35:.85})};
    (v.result.segments||[]).forEach(function(s){var line=new ai(new kt().setFromPoints([Oe(s.a[0],s.a[1],y),Oe(s.b[0],s.b[1],y)]),mat());line.computeLineDistances();rtG.add(line)});
  });
};
(function(){
  var basePaint=rsPaint;
  function reGhost(){try{if(rtG)rn(rtG);rsGhost()}catch(e){}}
  rsPaint=function(){
    if(!rtState||rtState.kind!=="storey")return;
    rtState.hover=null;
    basePaint();
    var el=rtBar();if(!el)return;
    var note=el.firstChild;if(note&&note.tagName==="DIV")note.textContent=note.textContent.replace("cards show the network Accept writes","click a card to select it, Accept all writes the selected cards");
    // rebind the cards: basePaint draws them in job order, top 3 per job
    var cards=[].slice.call(el.querySelectorAll("button")).filter(function(b){return /· Accept$/.test((b.lastChild&&b.lastChild.textContent)||"")});
    var k=0;
    rtState.jobs.forEach(function(job,idx){
      var vars=job.variants||[];if(job.err||!vars.length)return;
      vars.slice(0,3).forEach(function(v,vi){
        var card=cards[k++];if(!card)return;
        card.dataset.rsJob=String(idx);card.dataset.rsVar=String(vi);
        var foot=card.lastChild;
        foot.innerHTML=oe("score "+(v.score!=null?v.score:"")+(vi===0?" · best":"")+((job.i||0)===vi?" · selected":""))+' · <span class="rsacc" role="button" tabindex="0" style="color:#0a7f99;text-decoration:underline;cursor:pointer">Accept</span>';
        card.onmouseenter=function(){if(!rtState||rtState.kind!=="storey")return;rtState.hover={job:job,vi:vi};reGhost()};
        card.onmouseleave=function(){if(!rtState||rtState.kind!=="storey")return;if(rtState.hover&&rtState.hover.job===job&&rtState.hover.vi===vi)rtState.hover=null;reGhost()};
        card.onclick=function(ev){
          if(!rtState||rtState.kind!=="storey")return;
          var at=rtState.jobs.indexOf(job);if(at<0)return;
          job.i=vi;
          if(ev&&ev.target&&ev.target.classList&&ev.target.classList.contains("rsacc")){rtState.hover=null;rsAccept(at);return}
          rsPaint();reGhost();
        };
      });
    });
    var all=[].slice.call(el.querySelectorAll("button")).find(function(b){return b.textContent==="Accept all"});
    if(all)all.onclick=function(){if(!rtState||rtState.kind!=="storey")return;rtState.hover=null;rtState.jobs.forEach(function(j){var n=(j.variants||[]).length;if(!(j.i>=0&&j.i<n))j.i=0});rsAccept("all")};
  };
})();

/* P33: 2.5D plenum layering (ZUL low / ABL high) + cooperative ZUL/ABL routing.
   Pure logic lives in routing/layers.js and routing/routeCore.js. */
function jmPlenumLevels(st){var e=$e[st];if(!e)return null;var lv={UK_ceiling:+e.UK_ceiling,UK_slab:+e.UK_slab};var mm=ce.settings&&(ce.settings.plenumMmBy&&+ce.settings.plenumMmBy[st]||+ce.settings.plenumMm);if(mm>0&&isFinite(lv.UK_slab))lv.UK_ceiling=lv.UK_slab-mm/1000;return lv}
function jmShift(st){var e=$e[st],lv=jmPlenumLevels(st);if(!e||!lv)return 0;return ((lv.UK_ceiling+lv.UK_slab)-(+e.UK_ceiling+ +e.UK_slab))/2}
function jmCeil(){var lv=jmPlenumLevels(G),e=$e[G];return lv&&e?lv.UK_ceiling-e.OKFF:ui}
function jmLayers(all){var JR=window.JarvisRoute;window.__jmLayer={};if(!JR||!JR.assignLayers)return;for(var st in all){try{var U=all[st],raw=ce.storeys[st];if(!U||!raw||!$e[st])continue;var sh=jmShift(st),plen=JR.plenumOf(jmPlenumLevels(st));var res=JR.assignLayers({nodes:raw.nodes,segs:raw.segs},function(id){return U.segs[id]&&U.segs[id].sys},function(id){return U.segs[id]},plen,{fixedOf:function(id){var s=raw.segs[id];return s&&s.dz?+s.dz-sh:(s&&s.pinned&&s.pinDz!=null?+s.pinDz-sh:undefined)},insOf:function(id){var s=raw.segs[id];return s&&s.insul},hangerM:(ce.settings&&+ce.settings.hangerMm>0?+ce.settings.hangerMm/1000:0.05),excludeOf:window.jmPlantOf?window.jmPlantOf(st,raw):null});for(var id in res.dz){if(U.segs[id])U.segs[id].dz=+(res.dz[id]+sh).toFixed(4)}res.shift=sh;try{jmElev(st,U,raw,res)}catch(e){console.warn("elev",st,e)}try{window.jmPinLayers&&jmPinLayers(st,U,raw,res,sh,plen)}catch(e){console.warn("pins",st,e)}window.__jmLayer[st]=res}catch(e){console.warn("layers",st,e)}}}
/* P45: absolute Z (m from the building's ±0.00) on every solved duct piece and node, from the model levels + dz.
   Same frame as the 3D view (OKFF + ceiling + void/2 + dz) and the IFC export. Derived on every solve, never an input. */
function jmElev(st,U,raw,res){var JR=window.JarvisRoute;if(!JR||!JR.storeyElevations||!$e[st])return;var e=$e[st],lv={OKFF:+e.OKFF,UK_ceiling:+e.UK_ceiling,UK_slab:+e.UK_slab};var ins=function(id){var s=raw.segs[id];return JR.insulMm(s&&s.insul,U.segs[id]&&U.segs[id].sys)/1000};var el=JR.storeyElevations(raw,U,lv,ins);for(var id in el.segs){var s=U.segs[id];if(!s)continue;var z=el.segs[id];s.z=z.z;s.zUK=z.uk;s.zOK=z.ok;s.zUKins=z.ukIns}U.nodeZ=el.nodes;U.elev=el;res.elev=el;res.elevSummary=JR.elevationSummary(el);var eff=jmPlenumLevels(st)||lv,skip=new Set();(res.clear&&res.clear.fails||[]).forEach(function(f){skip.add(f.id)});if(res.findings.some(function(f){return f.rule==="PLENUM-CROSS"}))(res.dips||[]).forEach(function(d){skip.add(d.id);skip.add(d.under)});var ex=null;try{ex=window.jmPlantOf?window.jmPlantOf(st,raw):null}catch(_){}var lab=function(id){var s=U.segs[id];return ({SUP:"ZUL",ETA:"ABL",ODA:"AUL",EHA:"FOL"}[s&&s.sys]||"duct")+" "+id};try{jmVert(st,U,raw,res,lv,eff)}catch(_v){console.warn("vert",st,_v)}var ff=JR.elevationFindings(el,{UK_ceiling:eff.UK_ceiling,UK_slab:eff.UK_slab},{skip:skip,excludeOf:ex,label:lab});if(ff.length)res.findings.push.apply(res.findings,ff)}
/* P46: real vertical pieces inside a storey (crossing dips, manual offsets, terminal drops, AHU connections):
   own length, elbows and Δp, added to every terminal path through them before the riser / fan roll-up (K1). */
function jmTermZ(st,nid,eff){var n=ce.storeys[st]&&ce.storeys[st].nodes[nid],e=$e[st];if(!n||!e)return null;if(+n.mountMm>0)return +e.OKFF+ +n.mountMm/1000;var c=eff&&isFinite(+eff.UK_ceiling)?+eff.UK_ceiling:+e.UK_ceiling;return c-(+n.dzMm||0)/1000}
function jmSourceZ(st,nid){var n=ce.storeys[st]&&ce.storeys[st].nodes[nid],e=$e[st];if(!n||!e||!n.ahuId)return null;var a=(z().ahus||[]).find(function(x){return x.id===n.ahuId});if(!a)return null;var H=1.3;try{H=Gn(a).H||H}catch(_){}return +e.OKFF+H}
function jmVert(st,U,raw,res,lv,eff){var JR=window.JarvisRoute;if(!JR||!JR.verticalPieces)return;var dips=new Set((res.dips||[]).map(function(d){return d.id}));var stg=ce.settings||{},P=window.JarvisPhys,tab=!P||!P.useTable||P.useTable(stg);var zb=stg.zetaBend!=null?+stg.zetaBend:.3;var vt=JR.verticalPieces(raw,U,{dips:dips,manual:function(id){return !!(raw.segs[id]&&raw.segs[id].dz)},wall:function(n){var x=raw.nodes[n];return !!(x&&+x.mountMm>0)},termZ:function(n){return jmTermZ(st,n,eff)},sourceZ:function(n){return jmSourceZ(st,n)},bendZeta:tab&&P&&P.bendZeta?P.bendZeta:null,zetaElbow:tab?null:zb,rd:stg.bendRd!=null?+stg.bendRd:.75,stored:raw.verts||{},newId:jmVertNewId,pd:function(v,sy){try{return wl(v,sy)}catch(_){return .6*v*v}}});JR.syncStored(raw,vt);U.vert=vt;JR.applyToPaths(U.paths,U.systems,vt);U.vertSum=JR.verticalSummary(vt,U.systems);res.vert=U.vertSum;var lab=function(id){var s=U.segs[id];return ({SUP:"ZUL",ETA:"ABL",ODA:"AUL",EHA:"FOL"}[s&&s.sys]||"duct")+" "+id};var vf=JR.verticalFindings(vt,{label:lab,systems:U.systems});if(vf.length)res.findings.push.apply(res.findings,vf)}
function jmVertNewId(){var m=jmVertNewId.n||0;for(var k in ce.storeys){var v=ce.storeys[k].verts||{};for(var id in v){var x=/^VP(\d+)$/.exec(id);if(x&&+x[1]>m)m=+x[1]}}jmVertNewId.n=m+1;return "VP"+jmVertNewId.n}
function jmTdz(nid){var a=mt&&mt.adj&&mt.adj[nid]||[];for(var i=0;i<a.length;i++){var s=mt.segs[a[i]];if(s&&s.dz)return +s.dz}return 0}
function jmLayerFindings(){var r=window.__jmLayer&&window.__jmLayer[G];if(!r)return[];return r.findings.map(function(f){return{lvl:f.lvl,rule:f.rule,msg:f.rule+": "+f.msg,items:(f.items||[]).map(function(it){var p=it.x!=null?{x:it.x,y:it.y}:(Q().segs[it.sel]?Fo(it.sel):{});return{text:it.text,x:p.x,y:p.y,sel:it.sel}})}})}
function jmSetPlenum(mm){mm=+mm;Ne(function(){ce.settings=ce.settings||{};if(mm>0)ce.settings.plenumMm=Math.round(mm);else delete ce.settings.plenumMm});Be();return jmLayerSummary()}
function jmLayerSummary(){var out={};for(var st in window.__jmLayer||{}){var r=window.__jmLayer[st];out[st]={voidMm:Math.round(r.plenum.voidM*1000),stackMm:Math.round(r.stackM*1000),crossings:r.crossings.length,separated:r.separated,clashes:r.clashes.length,bands:r.bands,findings:r.findings.map(function(f){return f.rule})}}return out}
window.jmSetPlenum=jmSetPlenum;window.jmLayerSummary=jmLayerSummary;
function jmHudPlenum(){var hud=document.getElementById("hud");if(!hud||!$e[G])return;var old=document.getElementById("jmplen");old&&old.remove();var e=$e[G],ifc=Math.round((e.UK_slab-e.UK_ceiling)*1000),cur=ce.settings&&ce.settings.plenumMm>0?+ce.settings.plenumMm:null,r=window.__jmLayer&&window.__jmLayer[G];var d=document.createElement("div");d.id="jmplen";d.className="muted small";d.style.cssText="margin-top:4px;display:flex;gap:6px;align-items:center;flex-wrap:wrap";d.innerHTML='<span>Ceiling void</span><input id="jmplen-in" type="number" step="50" min="100" style="width:70px" title="Plenum depth (slab underside to suspended ceiling), mm. Empty = from the building model" placeholder="'+ifc+'" value="'+(cur||"")+'"><span>mm'+(cur?" (model "+ifc+")":" (model)")+'</span>'+(r?'<span>· ZUL '+(r.bands.SUP>=0?"+":"")+Math.round(r.bands.SUP*1000)+' / ABL '+(r.bands.ETA>=0?"+":"")+Math.round(r.bands.ETA*1000)+' mm · '+r.crossings.length+' crossings, <b style="color:'+(r.clashes.length?"#b91c1c":"#15803d")+'">'+r.clashes.length+' clashes</b>'+(r.findings.some(function(f){return/PLENUM-(FIT|CROSS)/.test(f.rule)})?' · <b style="color:#b45309">needs ≥ '+Math.round((r.stackM+0.05)*1000)+' mm</b>':"")+'</span>':"");hud.appendChild(d);var inp=d.querySelector("input");inp.onchange=function(){jmSetPlenum(inp.value)}}
(function(){var P0=P_;P_=function(){P0.apply(this,arguments);try{jmHudPlenum()}catch(e){}};var M0=Mu;Mu=function(){M0.apply(this,arguments);try{jmRisePieces()}catch(e){console.warn("rise",e)}}})();
function jmRisePieces(){if(mt&&mt.vert){try{jmVertDraw();return}catch(e){console.warn("vert draw",e)}}var b=Q(),n=Xt();for(var id in b.nodes){var nd=b.nodes[id];if(nd.kind!=="joint")continue;var adj=mt.adj[id]||[];if(adj.length<2)continue;var lo=1e9,hi=-1e9,w=.1,sy=null;for(var i=0;i<adj.length;i++){var s=mt.segs[adj[i]];if(!s)continue;var z=+(s.dz||0);lo=Math.min(lo,z-s.h/2);hi=Math.max(hi,z+s.h/2);w=Math.max(w,Math.min(s.w,s.h));sy=s.sys||sy}var zs=adj.map(function(k){return +(mt.segs[k]&&mt.segs[k].dz||0)});if(Math.max.apply(null,zs)-Math.min.apply(null,zs)<.02)continue;var col=sy&&fn[sy]?fn[sy].color:7042176;var m=new Je(ts(w,hi-lo,w),jt(col));m.position.copy(Oe(nd.x,nd.y,n+(lo+hi)/2));m.userData={kind:"node",id:id};zt.add(m)}}
function jmCoop(input,jobs,job){var other=job.sys==="SUP"?"ETA":"SUP",av=[],oc=[],UU=Us&&Us[G];jobs.forEach(function(j){if(j===job||(j.sys!==other&&j.sys!==job.sys)||!j.variants||!j.variants.length)return;var v=j.variants[j.i||0];(v&&v.result&&v.result.segments||[]).forEach(function(s){(j.sys===other?av:oc).push({a:s.a,b:s.b})})});var b=Q();for(var id in b.segs){var s=b.segs[id],na=b.nodes[s.a],nb=b.nodes[s.b];if(!na||!nb)continue;var sy=s.sys||na.sys||nb.sys;if(sy===other)av.push({a:[na.x,na.y],b:[nb.x,nb.y],w:UU&&UU.segs[id]&&+UU.segs[id].w||0})}if(av.length)input.avoidSegs=av;if(oc.length)input.occupiedSegs=oc;var sign=job.sys==="ETA"||job.sys==="EHA"?1:-1,M=.42,me=job.riser,mate=job.shaft?(rtRisersOnShaft(job.shaft.id,other)||[])[0]:null;var rooms=$e[G].data.rooms||[],cx=0,cy=0,n=0;(job.rooms||[]).forEach(function(rid){var r=rooms.find(function(rm){return rm.id===rid||rm.no===rid});if(r){var c=rtCent(r);cx+=c[0];cy+=c[1];n++}});if(!me||!mate||!n||!job.src){input.lane={x:sign*M,y:sign*M,sign:sign};return}cx/=n;cy/=n;var src=job.src,dx=cx-src.x,dy=cy-src.y;if(Math.abs(dx)>=Math.abs(dy)){var d=dx>=0?1:-1,df=d*(me.x-mate.x);if(Math.abs(df)<.01){input.lane={x:sign*M,y:sign*M,sign:sign};return}var fur=df>0,near=(src.y-cy)>=0?1:-1;input.lane={y:(fur?near:-near)*M,x:(fur?d:-d)*M,sign:sign}}else{var d2=dy>=0?1:-1,df2=d2*(me.y-mate.y);if(Math.abs(df2)<.01){input.lane={x:sign*M,y:sign*M,sign:sign};return}var f2=df2>0,nx=(src.x-cx)>=0?1:-1;input.lane={x:(f2?nx:-nx)*M,y:(f2?d2:-d2)*M,sign:sign}}}

function jmSegMesh(sid){if(!sid)return null;var k=zt.children;for(var i=0;i<k.length;i++){var m=k[i];if(m.isMesh&&m.userData&&m.userData.kind==="seg"&&m.userData.id===sid)return m}return null}
function jmSegEnds(m){var c=[m.position.x,-m.position.z],a=[Math.cos(m.rotation.y),Math.sin(m.rotation.y)],L=m.scale.x;return[[c[0]-a[0]*L/2,c[1]-a[1]*L/2],[c[0]+a[0]*L/2,c[1]+a[1]*L/2]]}
function jmNearFar(m,N){var e=jmSegEnds(m),d0=Math.hypot(e[0][0]-N[0],e[0][1]-N[1]),d1=Math.hypot(e[1][0]-N[0],e[1][1]-N[1]);return d0<d1?{near:e[0],far:e[1],dn:d0}:{near:e[1],far:e[0],dn:d1}}
function jmSetNear(m,N,T){if(!m)return;var nf=jmNearFar(m,N),far=nf.far,a=[nf.near[0]-far[0],nf.near[1]-far[1]],al=Math.hypot(a[0],a[1])||1;a=[a[0]/al,a[1]/al];var L=(T[0]-far[0])*a[0]+(T[1]-far[1])*a[1];if(L<.03)L=.03;m.scale.x=L;m.position.x=far[0]+a[0]*L/2;m.position.z=-(far[1]+a[1]*L/2)}
function jmMat(col,sel){var m=jt(col);try{m=m.clone();m.side=2;m.transparent=false;m.opacity=1;m.depthWrite=true;if(sel&&m.emissive)m.emissive.setHex(3346688)}catch(_){}return m}
function jmSweep(pts,S,w,h,round,mat,id,ecol){var n=round?20:4,prof=[],j,i;for(j=0;j<n;j++){if(round){var an=(j+.5)/n*Math.PI*2;prof.push([Math.cos(an)*w/2,Math.sin(an)*w/2])}else{var q=[[1,1],[-1,1],[-1,-1],[1,-1]][j];prof.push([q[0]*w/2,q[1]*h/2])}}
var rings=[],nrm=[];for(i=0;i<pts.length;i++){var T=(i===0?pts[1].clone().sub(pts[0]):i===pts.length-1?pts[i].clone().sub(pts[i-1]):pts[i+1].clone().sub(pts[i-1])).normalize();var U=new ee().crossVectors(S,T).normalize(),S2=new ee().crossVectors(T,U).normalize();rings.push(prof.map(function(q){return pts[i].clone().addScaledVector(S2,q[0]).addScaledVector(U,q[1])}));nrm.push(prof.map(function(q){return new ee().addScaledVector(S2,q[0]).addScaledVector(U,q[1]).normalize()}))}
var pos=[],nn=[];for(i=0;i<rings.length-1;i++)for(j=0;j<n;j++){var k2=(j+1)%n,vs=[[i,j],[i,k2],[i+1,k2],[i,j],[i+1,k2],[i+1,j]];vs.forEach(function(v){var P=rings[v[0]][v[1]],Nv=nrm[v[0]][v[1]];pos.push(P.x,P.y,P.z);nn.push(Nv.x,Nv.y,Nv.z)})}
var g=new kt;g.setAttribute("position",new Mt(pos,3));if(round)g.setAttribute("normal",new Mt(nn,3));else g.computeVertexNormals();var m=new Je(g,mat);m.userData={kind:"vert",id:id};zt.add(m);
try{var e=new yn(new Yn(g,25),new qt({color:ecol==null?1710618:ecol}));e.userData={kind:"vfit",id:id};zt.add(e)}catch(_){}return m}
function jmBez(A,C,B,n){var o=[];n=n||12;for(var i=0;i<=n;i++){var t=i/n,a=(1-t)*(1-t),b=2*t*(1-t),c=t*t;o.push(new ee(A.x*a+C.x*b+B.x*c,A.y*a+C.y*b+B.y*c,A.z*a+C.z*b+B.z*c))}return o}
function jmFitEdges(){var kids=zt.children.slice();for(var i=0;i<kids.length;i++){var m=kids[i];if(!m.isMesh||m.userData.kind!=="node"||!mu[m.userData.id]||m.userData.jmEd)continue;try{m.userData.jmEd=1;if(m.material&&m.material.color){m.material=m.material.clone();m.material.color.multiplyScalar(.78)}var e=new yn(new Yn(m.geometry,25),new qt({color:1710618}));e.position.copy(m.position);e.quaternion.copy(m.quaternion);e.scale.copy(m.scale);e.userData={kind:"fitedge"};zt.add(e)}catch(_){}}}
function jmVertOne(p,b){var sel=!!(ve&&ve.type==="vert"&&ve.id===p.id);var col=p.sys&&fn[p.sys]?fn[p.sys].color:7042176;var round=p.shape==="round";var w=Math.max(.06,p.w),h=round?w:Math.max(.06,p.h);if(p.kind==="terminal"){w=Math.min(w,.4);h=round?w:Math.min(h,.4)}
var bodyM=jmMat(sel?16746496:col,sel),fitM=jmMat(new at(sel?16746496:col).multiplyScalar(.62).getHex(),sel),ec=sel?16729088:1710618;
var N=[p.x,p.y],up=new ee(0,1,0),P3=function(q,y){return new ee(q[0],y,-q[1])},R=Math.max(.1,round?w:h),two=(p.kind==="dip"||p.kind==="offset")&&p.elbows===2,info={id:p.id,kind:p.kind};
if(two){var mP=jmSegMesh(p.parent),mS=jmSegMesh(p.seg);var y0=mP?mP.position.y:p.z0-gt,y1=mS?mS.position.y:p.z1-gt,dz=y1-y0;var ux=p.dx||0,uy=p.dy||0,seg=!!mS,E=null;
if(seg){var nf=jmNearFar(mS,N);if(!mS.userData.jmE0)mS.userData.jmE0=nf.near;E=mS.userData.jmE0;var f=[nf.far[0]-E[0],nf.far[1]-E[1]],fl=Math.hypot(f[0],f[1]);if(fl>1e-6){ux=f[0]/fl;uy=f[1]/fl}}
else if(mP){var nf2=jmNearFar(mP,N),g2=[N[0]-nf2.far[0],N[1]-nf2.far[1]],gl=Math.hypot(g2[0],g2[1]);if(gl>1e-6){ux=g2[0]/gl;uy=g2[1]/gl}}
if(!ux&&!uy)ux=1;var u=[ux,uy],uh=new ee(ux,0,-uy),th=Math.max(5,Math.min(90,+p.angle||45))*Math.PI/180,run=Math.abs(dz)<1e-4?0:(th>=Math.PI/2-1e-6?0:Math.abs(dz)/Math.tan(th));
var Ls=Math.hypot(run,dz),t=R*Math.tan(th/2);if(2*t>Ls*.9)t=Ls*.45;
var C0p,C1p;if(seg&&E){C0p=[E[0]+u[0]*t,E[1]+u[1]*t];var tf=Math.hypot(jmNearFar(mS,N).far[0]-C0p[0],jmNearFar(mS,N).far[1]-C0p[1]);if(run+t+.05>tf){C0p=[N[0]-u[0]*run/2,N[1]-u[1]*run/2];seg=false}}else C0p=[N[0]-u[0]*run/2,N[1]-u[1]*run/2];C1p=[C0p[0]+u[0]*run,C0p[1]+u[1]*run];
if(seg&&E){try{b.nodes[p.node]&&zt.children.forEach(function(m){if(m.userData&&m.userData.kind==="node"&&m.userData.id===p.node&&Math.abs(m.position.y-y1)<.05)m.position.y=y0})}catch(_){}}
var C0=P3(C0p,y0),C1=P3(C1p,y1),D=C1.clone().sub(C0);if(D.lengthSq()<1e-10)D=up.clone();D.normalize();var S=new ee().crossVectors(uh,up).normalize();
var A0=C0.clone().addScaledVector(uh,-t),B0=C0.clone().addScaledVector(D,t),A1=C1.clone().addScaledVector(D,-t),B1=C1.clone().addScaledVector(uh,t);
var th0=Math.acos(Math.max(-1,Math.min(1,uh.dot(D))));if(th0>.01){jmSweep(jmBez(A0,C0,B0),S,w,h,round,fitM,p.id,ec);jmSweep(jmBez(A1,C1,B1),S,w,h,round,fitM,p.id,ec)}
if(B0.distanceTo(A1)>.005)jmSweep([B0,A1],S,w,h,round,bodyM,p.id,ec);
if(seg&&E){jmSetNear(mS,N,[B1.x,-B1.z])}else{jmSetNear(mP,N,[A0.x,-A0.z]);jmSetNear(mS,N,[B1.x,-B1.z])}
info.A0=[A0.x,A0.y,A0.z];info.B1=[B1.x,B1.y,B1.z];info.run=run;info.t=t;info.y=[y0,y1];info.seg=seg;info.lbl=[(C0.x+C1.x)/2,(C0.y+C1.y)/2,(C0.z+C1.z)/2]}
else{var mD=jmSegMesh(p.seg)||jmSegMesh(p.parent);var yd=mD?mD.position.y:p.z0-gt,za=p.z0-gt,zb=p.z1-gt,yo=Math.abs(za-yd)>Math.abs(zb-yd)?za:zb,V=new ee(0,yo>yd?1:-1,0),hv=Math.abs(yo-yd);
var u2=null;if(mD){var nf3=jmNearFar(mD,N);if(nf3.dn<.8){var q2=[N[0]-nf3.far[0],N[1]-nf3.far[1]],ql=Math.hypot(q2[0],q2[1]);if(ql>1e-6)u2=[q2[0]/ql,q2[1]/ql]}}
var Ct=P3(N,yd);if(u2&&hv>.02){var uh2=new ee(u2[0],0,-u2[1]),S2=new ee().crossVectors(uh2,up).normalize(),t2=Math.min(R,hv*.6),A=Ct.clone().addScaledVector(uh2,-t2),B=Ct.clone().addScaledVector(V,t2);jmSweep(jmBez(A,Ct,B),S2,w,h,round,fitM,p.id,ec);if(hv-t2>.005)jmSweep([B,P3(N,yo)],S2,w,h,round,bodyM,p.id,ec);jmSetNear(mD,N,[A.x,-A.z]);info.elbow=1}
else if(hv>.005){var Sx=new ee(1,0,0);jmSweep([Ct,P3(N,yo)],Sx,w,h,round,bodyM,p.id,ec);var c0=P3(N,yd);jmSweep([c0.clone().addScaledVector(V,-.06),c0.clone().addScaledVector(V,.1)],Sx,w*1.12,h*1.12,round,fitM,p.id,ec)}
info.lbl=[N[0],(yd+yo)/2,-N[1]]}
if(sel||(ds&&p.kind!=="terminal"&&Ft==="3d")){var rise=p.rise!=null?p.rise:p.L;var lb=Zn('<span class="seglab'+(sel?" labsel":"")+'">'+p.id+" \u00b7 "+(p.dir==="down"?"\u2193 ":"\u2191 ")+Math.round(rise*1000)+" mm \u00b7 "+p.elbows+"\u00d7"+p.angle+"\u00b0 \u00b7 "+String(p.dp).replace(".",",")+" Pa</span>");lb.position.set(info.lbl[0]+Math.max(w,.2)/2+.25,info.lbl[1],info.lbl[2]);zt.add(lb)}
return info}
function jmVertDraw(){var V=mt.vert,b=Q(),out=[];for(var i=0;i<V.list.length;i++){var p=V.list[i];if(!b.nodes[p.node])continue;try{out.push(jmVertOne(p,b))}catch(e){console.warn("vert piece",p.id,e)}}jmFitEdges();window.__jmVertInfo=out}

