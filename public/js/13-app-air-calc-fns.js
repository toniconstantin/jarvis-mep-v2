function airQP(cat){let r=airRates();return r&&typeof r.person[cat]==="number"?r.person[cat]:null}
function airQA(cat,pol){let r=airRates();return r&&r.area[cat]&&typeof r.area[cat][pol]==="number"?r.area[cat][pol]:null}
function airMsg(id){let r=Ph(id);return r&&(r.message_en||r.msg||r.en)||""}
function airSrc(id){let r=Ph(id),s=r&&r.src||{};return[s.doc,s.cl].filter(Boolean).join(" · ")}
function airByKey(key){if(!key)return null;let i=String(key).indexOf("|");if(i<0)return null;let st=key.slice(0,i),no=key.slice(i+1);try{for(let s of Fn())if(s.id===st)for(let r of s.rooms)if(String(r.no||r.id)===no)return{st,r,key}}catch(e){}return null}
function airSkip(st,room){try{if(typeof shRoomOff==="function"&&shRoomOff(st,room,z()))return!0}catch(e){}let blob=((room.name||"")+" "+(room.no||"")+" "+(room.din||"")+" "+(room.kind||"")+" "+(room.use||"")).toLowerCase();if(/schacht|\bshaft\b|technikzentrale|l[uü]ftungszentrale|heizraum|plant room|maschinenraum|technikraum/.test(blob))return!0;try{let rules=z().rules;if(rules){let cat=Pu(rules,st,room),id=((cat&&cat.id)||"")+" "+((cat&&cat.n)||"");if(/shaft|schacht|plant|technik/.test(id.toLowerCase()))return!0}}catch(e){}return!1}
function airPersons(st,room){let key=dt(st,room),aq=z().airQuantities||{},rec=aq.roomAir&&aq.roomAir[key];if(rec&&rec.personsSet)return rec.persons==null||rec.persons===""?null:+rec.persons;let spec=aq.roomSpecs&&aq.roomSpecs[key];if(spec&&spec.persons!=null&&spec.persons!==""&&isFinite(+spec.persons))return +spec.persons;let d=null;try{d=dc(st,room)}catch(e){d=null}if(d&&d.inp&&d.mid==="en"&&isFinite(+d.inp.persons)&&+d.inp.persons>0)return +d.inp.persons;if(d&&d.own&&d.inp&&isFinite(+d.inp.persons)&&+d.inp.persons>0){let has=Tn[d.mid]&&(Tn[d.mid].inputs||[]).some(i=>i.k==="persons");if(has)return +d.inp.persons}return null}
function airEff(rec,field,project){let v=field==="cat"?rec&&rec.cat:rec&&rec.pol;if(!v)return{v:project,loose:!1};if(project&&airIsLooser(field,v,project)){let dev=rec&&rec.dev&&rec.dev[field];if(dev&&dev.reason&&dev.by)return{v,loose:!0};return{v:project,loose:!1}}return{v,loose:!1}}
function airDevOk(rule,key){let rules=z().rules;if(!rules||typeof HS!="function")return!1;return HS(rules,rule).some(d=>{if(VS(d)!=="approved")return!1;let sc=String(d.scope||"all").toLowerCase();if(!sc||sc==="all"||sc.indexOf("all")>=0)return!0;let no=String(key).split("|")[1]||"";return sc.indexOf(String(key).toLowerCase())>=0||no&&sc.indexOf(no.toLowerCase())>=0})}
function airTermSum(st,room){let storey=ce.storeys&&ce.storeys[st];if(!storey||!storey.nodes)return{bad:!0,sum:0,n:0};let calc=typeof Us!="u"&&Us?Us[st]:null,sum=0,n=0,bad=!1;for(let id in storey.nodes){let nd=storey.nodes[id];if(!nd||nd.kind!=="terminal"||nd.sys!=="SUP")continue;if(nd.roomId!==room.id&&nd.roomNo!==room.no&&nd.roomId!==room.no)continue;n++;let q=null;if(nd.flowOverride!=null&&isFinite(+nd.flowOverride))q=+nd.flowOverride;else if(calc&&calc.termFlow&&calc.termFlow[id]&&isFinite(+calc.termFlow[id].Q))q=+calc.termFlow[id].Q;if(q==null){bad=!0;continue}sum+=q}return bad?{bad:!0,sum,n}:{bad:!1,sum,n,n:n}}
function airMethodSupply(st,room){let m=null;try{m=nO(st,room,z())}catch(e){return{ok:!1}}if(!m||m.err||!isFinite(+m.qSup))return{ok:!1};return{ok:!0,q:+m.qSup}}
function airOne(rule,status,extra){let o={rule,status,libMsg:airMsg(rule),src:airSrc(rule),req:null,act:null,loose:!1};if(extra)for(let k in extra)o[k]=extra[k];return o}
function airCompute(inp){let out=[],cat=inp.cat,pol=inp.pol,area=inp.area,persons=inp.persons,qSup=inp.qSup,loose=!!inp.loose;let dev=inp.dev||{};let flag=st=>dev[st]||loose? "DEVIATION_APPROVED!":st;if(cat==null||pol==null){out.push(airOne("AIR-001","NO_DATA"));out.push(airOne("AIR-002",persons==null?"NEEDS_VALUE":"NO_DATA"))}else{let qp=airQP(cat),qa=airQA(cat,pol);if(persons==null||area==null||!isFinite(area))out.push(airOne("AIR-001","NEEDS_VALUE"));else if(qp==null||qa==null)out.push(airOne("AIR-001","NO_DATA"));else if(qSup==null||!isFinite(qSup))out.push(airOne("AIR-001","NO_DATA"));else{let req=airR1(LS2M3*(persons*qp+area*qa)),act=airR1(qSup),ok=act+0.5+1e-6>=req;out.push(airOne("AIR-001",flag(ok?"PASS":"FAIL"),{req,act}))}let qmin=airNum("AIR-002","q_min_person_ls");if(persons==null)out.push(airOne("AIR-002","NEEDS_VALUE"));else if(qmin==null)out.push(airOne("AIR-002","NO_DATA"));else if(qSup==null||!isFinite(qSup))out.push(airOne("AIR-002","NO_DATA"));else{let req=airR1(LS2M3*persons*qmin),act=airR1(qSup),ok=act+0.5+1e-6>=req;out.push(airOne("AIR-002",flag(ok?"PASS":"FAIL"),{req,act}))}}let tol=airNum("AIR-004","tolerance_pct"),method=inp.method;if(!method||!method.ok)out.push(airOne("AIR-004","NEEDS_VALUE"));else if(tol==null)out.push(airOne("AIR-004","NO_DATA"));else{let floor=method.q;for(let row of out)if((row.rule==="AIR-001"||row.rule==="AIR-002")&&row.req!=null)floor=Math.max(floor,row.req);let required=airR1(floor),need=airR1(required*(1-tol/100));if(!inp.term||inp.term.bad)out.push(airOne("AIR-004","NO_DATA",{req:need}));else{let act=airR1(inp.term.sum),ok=act+0.5+1e-6>=need;out.push(airOne("AIR-004",flag(ok?"PASS":"FAIL"),{req:need,act,supply:required}))}}return out}
function airEvalRoom(st,room){if(airSkip(st,room))return[];let key=dt(st,room),aq=z().airQuantities||{},rec=aq.roomAir&&aq.roomAir[key]||null;let pc=airProjectCat(),pp=airProjectPol();let ec=airEff(rec,"cat",pc),ep=airEff(rec,"pol",pp);let area=room.area==null||room.area===""?null:+room.area;if(area!=null&&!isFinite(area))area=null;let persons=airPersons(st,room),qSup=null;try{let f=Et(st,room,z());qSup=f&&isFinite(+f.qSup)?+f.qSup:null}catch(e){qSup=null}let dev={};if(airDevOk("AIR-001",key))dev["AIR-001"]=!0;if(airDevOk("AIR-002",key))dev["AIR-002"]=!0;if(airDevOk("AIR-004",key))dev["AIR-004"]=!0;let rows=airCompute({area,persons,cat:ec.v,pol:ep.v,qSup,method:airMethodSupply(st,room),term:airTermSum(st,room),loose:ec.loose||ep.loose,dev});let xy=airXY(room);for(let row of rows){row.key=key;row.st=st;row.no=room.no||"";row.name=room.name||"";row.label=(room.no||"")+" "+(room.name||"");row.x=xy.x;row.y=xy.y}return rows}
function airXY(room){if(room.pts&&room.pts.length){let x=0,y=0;for(let p of room.pts)x+=p[0],y+=p[1];return{x:x/room.pts.length,y:y/room.pts.length}}return{x:room.x||0,y:room.y||0}}
function airAllRows(){let rows=[];try{for(let s of Fn()){if(window.__scopeStorey&&!window.__scopeStorey(s.id))continue;for(let r of s.rooms){if(window.__scopeRoom&&!window.__scopeRoom(s.id,r))continue;rows.push(...airEvalRoom(s.id,r))}}}catch(e){console.warn("air",e)}return rows}
function airLine(row){let bits=[row.label||row.key,row.rule,row.status];if(row.req!=null)bits.push("required "+airFmt(row.req)+" m³/h");if(row.act!=null)bits.push("actual "+airFmt(row.act)+" m³/h");if(row.libMsg)bits.push(row.libMsg);if(row.src)bits.push(row.src);return bits.join(" · ")}
function airFindings(){let key=(typeof Es!="u"?Es:0)+"|"+airGen+"|"+G+"|"+(window.__scopeRev||0);if(airCache&&airCacheKey===key)return airCache;let rows=[];try{rows=airAllRows()}catch(e){rows=[]}window.__airResults=rows;let by={};for(let id of ["AIR-001","AIR-002","AIR-004"])by[id]=[];for(let row of rows)(by[row.rule]||(by[row.rule]=[])).push(row);let out=[];for(let id of ["AIR-001","AIR-002","AIR-004"]){let list=by[id]||[],c={PASS:0,FAIL:0,NEEDS_VALUE:0,NO_DATA:0};let dev=0;for(let row of list)row.status==="DEVIATION_APPROVED!"?dev++:c[row.status]=(c[row.status]||0)+1;let bad=c.FAIL,warn=c.NEEDS_VALUE+c.NO_DATA;out.push({lvl:bad?"bad":warn||dev?"warn":"ok",msg:id+" · "+c.PASS+" PASS · "+c.FAIL+" FAIL · "+c.NEEDS_VALUE+" NEEDS_VALUE · "+c.NO_DATA+" NO_DATA"+(dev?" · "+dev+" DEVIATION_APPROVED!":"")+" · "+airSrc(id),items:list.map(row=>({text:airLine(row),x:row.x,y:row.y}))})}let hot=rows.filter(row=>row.st===G&&row.status!=="PASS");for(let row of hot)out.push({lvl:row.status==="FAIL"?"bad":"warn",msg:airLine(row),items:[{text:row.label,x:row.x,y:row.y}]});airCache=out;airCacheKey=key;return out}
function airRejRow(row){return{lvl:"bad",rule:row.rule,msg:"Rejected: "+row.rule+" — "+(row.libMsg||airMsg(row.rule))+" (required "+airFmt(row.req)+" m³/h, proposed "+airFmt(row.act)+" m³/h)",items:[{text:row.label||"",x:row.x,y:row.y}]}}
function airShowRej(rows){airRej=rows||[];airGen++;try{Wi=xI(),Jl()}catch(e){console.warn(e)}rows&&rows[0]&&me(rows[0].msg)}
function airSample(o){o=o||{};let pol=airPolNorm(o.pol||o.pollution||"low")||o.pol;return airCompute({area:o.area,persons:o.persons,cat:o.cat,pol,qSup:o.qSup==null?0:o.qSup,method:o.method==null?{ok:!1}:{ok:!0,q:+o.method},term:o.termBad?{bad:!0,sum:0,n:1}:{bad:!1,sum:o.terms==null?0:+o.terms,n:0},loose:!!o.loose,dev:o.dev||{}})}
function airBag(){let aq=z().airQuantities;return aq.roomAir||(aq.roomAir={}),aq.roomAir}
function airWriteAttr(key,field,value){Ne(()=>{let rec=airBag()[key]||(airBag()[key]={});if(field==="persons"){rec.personsSet=!0;rec.persons=value==null||value===""||!isFinite(+value)?null:+value}else if(field==="cat")rec.cat=value||null;else rec.pol=value||null});airGen++;cdTouch("room",key);try{SS()}catch(e){}try{Be()}catch(e){}}
function airSetAttr(key,field,value){if(!key)return;if(field==="persons")return airWriteAttr(key,"persons",value);let base=field==="cat"?airProjectCat():airProjectPol(),next=value===""||value==null?null:field==="pol"?airPolNorm(value):value;if(next&&base&&airIsLooser(field,next,base)){let rec=airBag()[key],dev=rec&&rec.dev&&rec.dev[field];if(!dev||!dev.reason||!dev.by){airPend={key,field,value:next};try{SS()}catch(e){}me("Loosening needs a justification and an approver");return}}airPend=null;airWriteAttr(key,field,next)}
function airApplyLoosen(){if(!airPend)return;let reason=(document.getElementById("air-why")||{}).value||"",by=(document.getElementById("air-by")||{}).value||"";if(!reason.trim()||!by.trim()){me("A deviation needs a justification and an approver");return}let p=airPend;airPend=null;Ne(()=>{let rec=airBag()[p.key]||(airBag()[p.key]={});rec.dev||(rec.dev={});rec.dev[p.field]={reason:reason.trim(),by:by.trim(),at:new Date().toISOString()};if(p.field==="cat")rec.cat=p.value;else rec.pol=p.value});airGen++;cdTouch("room",p.key);me("DEVIATION_APPROVED!");try{SS(),Be()}catch(e){}}
function airAqRow(st,room){let key=dt(st,room),rec=airBag()[key]||{},pc=airProjectCat(),pp=airProjectPol(),cats=airEnum("category")||[],pols=airEnum("building_pollution")||[];let pers=airPersons(st,room),ec=airEff(rec,"cat",pc),ep=airEff(rec,"pol",pp);let loose=airPend&&airPend.key===key;let flag=(ec.loose||ep.loose)?'<i class="loose">DEVIATION_APPROVED!</i>':"";return `<div class="aqf"><label>Air category <select data-aircat><option value="">project · ${oe(pc||"—")}</option>${cats.map(c=>`<option value="${c}" ${rec.cat===c?"selected":""}>${c}</option>`).join("")}</select></label><label>Pollution <select data-airpol><option value="">project · ${oe(pp||"—")}</option>${pols.map(c=>`<option value="${c}" ${rec.pol===c?"selected":""}>${c}</option>`).join("")}</select></label><label>Persons <input type="number" step="1" min="0" data-airpers value="${pers==null?"":pers}"></label>${flag}${loose?`<label>Justification <input id="air-why" data-airwhy></label><label>Approver <input id="air-by" data-airby></label><button type="button" data-aq="airapply">Approve deviation</button><button type="button" data-aq="aircancel">Cancel</button>`:""}</div>`}
function airFailMap(key){let rm=airByKey(key),m=new Map;if(!rm)return m;for(let row of airEvalRoom(rm.st,rm.r))m.set(row.rule,row);return m}
function airWorse(before,after,key){let rows=[];for(let row of after){if(row.status!=="FAIL"||airDevOk(row.rule,key))continue;let b=before.get(row.rule);if(!b||b.status!=="FAIL"||(row.act!=null&&b.act!=null&&row.act+1e-9<b.act))rows.push(row)}return rows}
function airTryFlow(key,field,val){if(field!=="qSup"&&field!=="qEta")return!0;let aq=z().airQuantities;aq.overrides||(aq.overrides={});let before=airFailMap(key),created=!aq.overrides[key],slot=aq.overrides[key]||(aq.overrides[key]={}),prev=slot[field];slot[field]=val;ovCache=null;let after=[...airFailMap(key).values()];if(prev===void 0)delete slot[field];else slot[field]=prev;if(created)delete aq.overrides[key];ovCache=null;let rows=airWorse(before,after,key);if(rows.length){airShowRej(rows.map(airRejRow));return!1}return!0}
function airTryTerm(id,val){let n=Q().nodes[id];if(!n||n.kind!=="terminal")return!0;let rm=null;if(n.roomNo)rm=airByKey(G+"|"+n.roomNo);if(!rm){try{for(let s of Fn())if(s.id===G)for(let r of s.rooms)if(r.id===n.roomId||r.no===n.roomNo||r.no===n.roomId)rm={st:G,r,key:dt(G,r)}}catch(e){}}if(!rm)return!0;let before=airFailMap(rm.key),prev=n.flowOverride;n.flowOverride=val;ovCache=null;let after=[...airFailMap(rm.key).values()];n.flowOverride=prev;ovCache=null;let rows=airWorse(before,after,rm.key);if(rows.length){airShowRej(rows.map(airRejRow));return!1}return!0}
function cdOrigins(){let c=z();return c.origins||(c.origins={}),c.origins}
function cdTouch(kind,id){let m=cdOrigins(),k=kind+":"+id,cur=m[k];m[k]=cur&&String(cur).indexOf("Jarvis")>=0?"Jarvis (edited by engineer)":"engineer"}
function cdMark(k,how){cdOrigins()[k]=how}
function cdOc(kind,id,fallback){if(!Og$q)return fallback;let o=cdOrigins()[kind+":"+G+"|"+id]||"engineer";if(String(o).indexOf("edited")>=0)return 11075575;if(String(o).indexOf("Jarvis")>=0)return 1619670;return 6579300}
function cdRoomHex(room,air){if(!Og$q||!room)return air;let o=cdOrigins()["room:"+dt(G,room)]||"engineer";if(String(o).indexOf("edited")>=0)return 11075575;if(String(o).indexOf("Jarvis")>=0)return 1619670;return 6579300}
function cdBtn(){let t=Pe("#originbtn");t&&(t.classList.toggle("ib",!!Og$q),t.textContent=Og$q?"Origin: on":"Origin")}
function cdPush(t,extra){try{let bag=z();bag.corrections||(bag.corrections=[]);let row={id:"C"+Date.now().toString(36),at:new Date().toISOString(),step:t&&(t.wt||(typeof so==="function"?so().cur:null))||null,result:extra.result,proposal:(t&&t.diff||[]).slice(0,20),reason:extra.reason||null};if(extra.delta)row.change=extra.delta;if(extra.routing)row.routing=extra.routing;bag.corrections.push(row);if(bag.corrections.length>400)bag.corrections.splice(0,bag.corrections.length-400)}catch(e){console.warn("corrections",e)}}
function cdDelta(beforeStr,after){let b;try{b=typeof beforeStr==="string"?JSON.parse(beforeStr):beforeStr}catch(e){return null}let out={rooms:[],shafts:null,segs:[]},bq=b.constraints&&b.constraints.airQuantities||{},aq=after.constraints&&after.constraints.airQuantities||{};for(let bag of ["overrides","roomSpecs","roomAir"]){let bs=bq[bag]||{},as=aq[bag]||{},keys=new Set([...Object.keys(bs),...Object.keys(as)]);for(let k of keys)if(JSON.stringify(bs[k])!==JSON.stringify(as[k]))out.rooms.push({key:k,bag,before:bs[k]||null,after:as[k]||null})}let bs=(b.constraints&&b.constraints.shafts||[]).map(s=>s.id),as=(after.constraints&&after.constraints.shafts||[]).map(s=>s.id);if(JSON.stringify(bs)!==JSON.stringify(as))out.shafts={before:bs,after:as};for(let st in after.storeys||{}){let bsg=b.storeys&&b.storeys[st]&&b.storeys[st].segs||{},asg=after.storeys[st].segs||{};for(let id in asg)if(!bsg[id])out.segs.push({storey:st,id,change:"added"});for(let id in bsg)if(!asg[id])out.segs.push({storey:st,id,change:"removed"})}return out}
function cdChangedSegs(b,a){let out=[];for(let st in a.storeys||{}){let bs=b.storeys&&b.storeys[st]&&b.storeys[st].segs||{},as=a.storeys[st].segs||{},orig=fe&&fe.segs0&&fe.segs0[st];for(let id in as){let neu=orig?!orig.has(id):!bs[id],chg=bs[id]&&JSON.stringify(bs[id])!==JSON.stringify(as[id]);if(neu||chg)out.push(st+"|"+id)}}return out}
function cdTouchedRooms(b,a){let keys=new Set(),bq=b.constraints&&b.constraints.airQuantities||{},aq=a.constraints&&a.constraints.airQuantities||{};for(let bag of ["overrides","roomSpecs","yesRooms","roomAir"]){let bs=bq[bag]||{},as=aq[bag]||{};for(let k of new Set([...Object.keys(bs),...Object.keys(as)]))if(JSON.stringify(bs[k])!==JSON.stringify(as[k]))keys.add(k)}for(let st in a.storeys||{}){let bn=b.storeys&&b.storeys[st]&&b.storeys[st].nodes||{},an=a.storeys[st].nodes||{};for(let id of new Set([...Object.keys(bn),...Object.keys(an)])){let A=an[id],B=bn[id],nd=A||B;if(!nd||nd.kind!=="terminal")continue;if(JSON.stringify(B&&B.flowOverride)!==JSON.stringify(A&&A.flowOverride)||!B||!A){let no=nd.roomNo||nd.roomId;if(no)keys.add(st+"|"+no)}}}let out=[];try{for(let s of Fn())for(let r of s.rooms){let k=dt(s.id,r);if(keys.has(k))out.push({st:s.id,r,key:k})}}catch(e){}return out}
function cdSel(){let rooms=new Set(typeof tt!="u"&&tt?tt:[]),segs=new Set,shafts=new Set,nodes=new Set,list=[];try{if(typeof _t!="u"&&_t)list.push(..._t)}catch(e){}if(typeof ve!="u"&&ve)list.push(ve);for(let s of list){if(!s)continue;if(s.type==="seg"&&s.id)segs.add(G+"|"+s.id);if(s.type==="node"&&s.id)nodes.add(G+"|"+s.id);if(s.type==="shaft"&&s.id)shafts.add(s.id)}return{rooms,segs,shafts,nodes}}
function cdKeepPlan(t){let sel=cdSel(),before=JSON.parse(t.before),roomKeys=[...(t.rooms||[])],segKeys=cdChangedSegs(before,ce),sh=[...(t.shafts||[])];for(let rm of cdTouchedRooms(before,ce))if(roomKeys.indexOf(rm.key)<0)roomKeys.push(rm.key);let hitR=roomKeys.filter(k=>sel.rooms.has(k)),hitS=segKeys.filter(k=>sel.segs.has(k)),hitH=sh.filter(id=>sel.shafts.has(id));let hasSel=sel.rooms.size||sel.segs.size||sel.shafts.size||sel.nodes.size;if(!hasSel||!(hitR.length||hitS.length||hitH.length))return{partial:!1,rooms:roomKeys,segs:segKeys,shafts:sh,allRooms:roomKeys,allSegs:segKeys,allShafts:sh,mode:t.editMode?"edited":"accepted"};return{partial:!0,rooms:hitR,segs:hitS,shafts:hitH,allRooms:roomKeys,allSegs:segKeys,allShafts:sh,mode:"partly accepted"}}
function cdCopyKey(src,dst,key){if(!dst)return;if(!src||src[key]==null){delete dst[key];return}dst[key]=JSON.parse(JSON.stringify(src[key]))}
function cdRevertRoom(b,a,key){let bq=b.constraints&&b.constraints.airQuantities||{},aq=a.constraints.airQuantities;aq||(aq=a.constraints.airQuantities={});for(let bag of ["overrides","roomSpecs","yesRooms","roomAir"]){aq[bag]||(aq[bag]={});cdCopyKey(bq[bag],aq[bag],key)}let br=b.constraints&&b.constraints.rules||{},ar=a.constraints.rules;if(ar){ar.roomMethod||(ar.roomMethod={});ar.roomCat||(ar.roomCat={});if(br.roomMethod&&br.roomMethod[key]!=null)ar.roomMethod[key]=JSON.parse(JSON.stringify(br.roomMethod[key]));else delete ar.roomMethod[key];if(br.roomCat&&br.roomCat[key]!=null)ar.roomCat[key]=br.roomCat[key];else delete ar.roomCat[key]}}
function cdRevertSeg(b,a,key){let i=key.indexOf("|"),st=key.slice(0,i),id=key.slice(i+1),bs=b.storeys&&b.storeys[st]&&b.storeys[st].segs||{},as=a.storeys[st]&&a.storeys[st].segs;if(!as)return;if(bs[id])as[id]=JSON.parse(JSON.stringify(bs[id]));else delete as[id]}
function cdRevertShaft(b,a,id){let bs=b.constraints&&b.constraints.shafts||[],as=a.constraints.shafts||[],old=bs.find(s=>s.id===id),now=as.findIndex(s=>s.id===id);if(old){if(now>=0)as[now]=JSON.parse(JSON.stringify(old));else as.push(JSON.parse(JSON.stringify(old)))}else if(now>=0)as.splice(now,1)}
function cdApplyPlan(t,plan){if(!plan.partial)return;let before=JSON.parse(t.before);for(let k of plan.allRooms)if(plan.rooms.indexOf(k)<0)cdRevertRoom(before,ce,k);for(let k of plan.allSegs)if(plan.segs.indexOf(k)<0)cdRevertSeg(before,ce,k);for(let id of plan.allShafts)if(plan.shafts.indexOf(id)<0)cdRevertShaft(before,ce,id)}
function cdStampPlan(t,plan){let how=t.editMode?"Jarvis (edited by engineer)":"Jarvis (accepted)";for(let k of plan.rooms)cdMark("room:"+k,how);for(let k of plan.segs)cdMark("seg:"+k,how);for(let id of plan.shafts)cdMark("shaft:"+id,how)}
function cdBeforeAccept(t,plan){let snap=JSON.parse(t.before),touched=cdTouchedRooms(snap,ce),keys=new Set(plan.partial?plan.rooms:touched.map(r=>r.key)),use=touched.filter(r=>keys.has(r.key)),rows=[];let now=ce;ce=snap;ovCache=null;let before=new Map;try{for(let rm of use)before.set(rm.key,airFailMap(rm.key))}finally{ce=now;ovCache=null}for(let rm of use){let worse=airWorse(before.get(rm.key)||new Map,[...airFailMap(rm.key).values()],rm.key);rows.push(...worse.map(airRejRow))}if(!rows.length)return!0;airRej=rows;ce=JSON.parse(t.before);fe=null;try{_n()||(ve=null)}catch(e){}cdPush(t,{result:"rejected",reason:[...new Set(rows.map(r=>r.rule).filter(Boolean))].join(", ")||"norm"});try{Be()}catch(e){}me(rows[0].msg);return!1}
function cdAnnotate(t){if(!t||t.kind==="proposal"||!t.before)return;let snap;try{snap=JSON.parse(t.before)}catch(e){return}let touched=cdTouchedRooms(snap,ce);t.rooms||(t.rooms=new Set);for(let rm of touched)t.rooms.add(rm.key);let sat=new Set,brk=new Set,now=ce;ce=snap;ovCache=null;let pre=new Map;try{for(let rm of touched)pre.set(rm.key,airFailMap(rm.key))}finally{ce=now;ovCache=null}for(let rm of touched){let rows=[...airFailMap(rm.key).values()];for(let w of airWorse(pre.get(rm.key)||new Map,rows,rm.key))brk.add(w.rule);for(let row of rows)if(row.status==="PASS"||row.status==="DEVIATION_APPROVED!")sat.add(row.rule)}t.airNote={satisfied:[...sat],broken:[...brk]};t.diff||(t.diff=[]);if(sat.size)t.diff.push("Satisfies: "+[...sat].join(", "));if(brk.size)t.diff.push("Would break: "+[...brk].join(", ")+" — blocked until a deviation is recorded")}
function cdEdit(){if(!fe)return;fe.editMode=!0;fe.editSnap=mn();me("Editing preview — Accept writes it, Reject or Esc discards");try{Be()}catch(e){}}
function patchLastReason(w){try{let rows=z().corrections||[],last=rows[rows.length-1];if(last&&w)last.reason=w}catch(e){}try{w&&me("Reason noted: "+w)}catch(e){}}
function whyOptional(){let old=document.getElementById("cdwhy");old&&old.remove();let d=document.createElement("div");d.id="cdwhy";d.style.cssText="position:fixed;left:12px;top:58px;z-index:40;background:#fff;border:1px solid #d5dbe3;border-radius:10px;padding:6px 8px;display:flex;gap:6px;flex-wrap:wrap;align-items:center;max-width:min(480px,calc(100vw - 180px));font:12px/1.3 system-ui;box-shadow:0 4px 14px rgba(20,40,70,.12)";let why=["too long","too many bends","wrong corridor","clash","not buildable"];d.innerHTML='<span style="color:#5c6b7a">Reason, optional</span>'+why.map(x=>'<button type="button" data-why="'+x+'">'+x+"</button>").join("")+'<input data-other placeholder="other" style="width:110px;font:inherit;padding:2px 6px;border:1px solid #d5dbe3;border-radius:6px"><button type="button" data-why="close" title="Dismiss">✕</button>';d.addEventListener("click",ev=>{let b=ev.target.closest&&ev.target.closest("button[data-why]");if(!b)return;ev.preventDefault();ev.stopPropagation();if(b.dataset.why!=="close")patchLastReason(b.dataset.why);d.remove()});let inp=d.querySelector("input");inp.addEventListener("keydown",ev=>{ev.stopPropagation();if(ev.key==="Enter"){ev.preventDefault();let t=inp.value.trim();if(t)patchLastReason(t);d.remove()}if(ev.key==="Escape"){ev.preventDefault();d.remove()}});document.body.appendChild(d)}
function cdAskReject(){if(!fe)return;cdFinishReject(null);whyOptional()}
function cdFinishReject(why){if(fe)fe._why=why||null;Ds();try{Qr("rejected")}catch(e){}try{Zo()}catch(e){}try{Pt()}catch(e){}}
function cdAcceptClick(){if(!Tu()){try{Pt()}catch(e){}return}try{Qr("accepted")}catch(e){}try{Pt()}catch(e){}}
function cdOpen(){let el=document.getElementById("cdview");if(el){el.remove();return}el=document.createElement("div");el.id="cdview";el.className="panel";el.style.cssText="position:fixed;right:12px;top:58px;width:min(440px,calc(100% - 20px));max-height:72vh;overflow:auto;z-index:75;display:flex;flex-direction:column;background:#fff";document.body.appendChild(el);cdRender()}
function cdRender(){let el=document.getElementById("cdview");if(!el)return;let rows=(z().corrections||[]).slice(),step=el.dataset.step||"",res=el.dataset.res||"",steps=[...new Set(rows.map(r=>r.step).filter(Boolean))];let view=rows.filter(r=>(!step||r.step===step)&&(!res||r.result===res)).reverse();el.innerHTML=`<div class="head"><b>Corrections</b><span class="sp"></span><button type="button" id="cdx">✕</button></div><div style="display:flex;gap:6px;padding:6px 8px;flex-wrap:wrap"><select id="cdstep"><option value="">step</option>${steps.map(s=>`<option value="${oe(s)}" ${s===step?"selected":""}>${oe(s)}</option>`).join("")}</select><select id="cdres"><option value="">result</option>${["accepted","rejected","partly accepted","edited"].map(s=>`<option value="${s}" ${s===res?"selected":""}>${s}</option>`).join("")}</select><button type="button" id="cdex">Export JSON</button></div><div class="body">${view.map(r=>`<div class="chk info"><div class="chkmsg"><b>${oe(r.result)}</b> · ${oe(r.step||"")} · ${oe((r.at||"").slice(0,16))}<br>${oe((r.proposal||[]).slice(0,3).join(" · "))}${r.reason?"<br>"+oe(r.reason):""}${r.routing?"<br>"+oe(rtSum(r.routing)):""}</div></div>`).join("")||'<div class="muted small" style="padding:8px">No entries</div>'}</div>`;el.querySelector("#cdx").onclick=()=>el.remove();el.querySelector("#cdstep").onchange=e=>{el.dataset.step=e.target.value;cdRender()};el.querySelector("#cdres").onchange=e=>{el.dataset.res=e.target.value;cdRender()};el.querySelector("#cdex").onclick=()=>{let blob=new Blob([JSON.stringify(z().corrections||[],null,2)],{type:"application/json"}),a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="jarvis-corrections.json";a.click()}}
function airReviewText(){let rows=[];try{rows=airAllRows()}catch(e){rows=[]}let pass=rows.filter(r=>r.status==="PASS").length,bad=rows.filter(r=>r.status!=="PASS");let lines=["Review only — the design was not changed.",pass+" PASS · "+bad.length+" to look at."];for(let r of bad.slice(0,8))lines.push((r.label||r.key)+" · "+r.rule+" "+r.status);if(bad.length>8)lines.push("+"+(bad.length-8)+" more in checks");return lines.join("\n")}
function Da(){return new Date().toISOString().slice(0,10)}
function $x(t,e){return(t.off||[]).some(n=>n.rule===e)}
function HS(t,e){return(t.dev||[]).filter(n=>n.rule===e)}
function VS(t){return t.by?t.expires&&t.expires<Da()?"expired":"approved":"pending"}
function GS(t){let e=Ia().rules;return{norm:e.filter(n=>n.layer==="norm").length,office:e.filter(n=>n.layer==="office").length,prj:(t.prj||[]).length,dev:(t.dev||[]).length,off:(t.off||[]).length,codes:(t.codes||[]).length,ovr:Object.keys(t.lib||{}).filter(n=>{let[s,i]=n.split("."),r=Am(s,i);return!r||+t.lib[n]!==r[1]}).length}}
function qS(t){return typeof t=="number"||isNaN(+t)?t:+t}
function dD(t,e,n){let[s,i,r,o,a,l,c,u]=n,d=e.id+"."+s,h=t.lib&&t.lib[d]!=null?t.lib[d]:null,f=t.libAp&&t.libAp[d],p=a==="unverified"||i==null,y=na(null,e.id,s),m=h!=null&&i!=="table"&&vu(n,i,qS(h)),g=e.layer==="norm"&&o!=="input"&&!(o==="upper_limit"||o==="lower_limit"),v;i==="table"?v='<span class="muted">table (library)</span>':!l||!["upper_limit","lower_limit","ordered","input"].includes(o)?v=`<b>${oe(i??"needs a value")}</b>`:c==="string"&&u&&u.length?v=`<select data-lp="${d}">${u.map(w=>`<option ${String(h??i)===w?"selected":""}>${oe(w)}</option>`).join("")}</select>`:typeof i=="number"||i==null?v=`<input type="number" step="any" data-lp="${d}" value="${h??i??""}" ${g?"disabled":""}>`:v=`<input type="text" data-lp="${d}" value="${oe(h??i)}">`;let b=`${p?'<i class="prov" title="Not verified in the library \u2013 value still to be entered or confirmed from the licensed standard">provisional</i>':""}${a==="project_default"?'<i class="lay office" title="project default of the office standard">default</i>':""}`,x=h!=null&&i!=="table"&&String(h)!==String(i)?m?e.layer==="norm"?'<i class="loose">not applied \u2013 norm limits are never loosened; use a deviation</i>':f?`<i class="used" title="approved by ${oe(f.by)} on ${oe(f.at)}">loosened \xB7 approved by ${oe(f.by)}</i>`:`<span class="lapp"><i class="loose">needs approval \u2013 default still applies</i> <input type="text" placeholder="approved by" data-lap="${d}"></span>`:'<i class="used">tightened</i>':"";return`<div class="rbr ${h!=null&&String(h)!==String(i)?"chg":""}"><span class="l"><small class="rid">${oe(s)}</small> ${oe(o?o.replace("_"," "):"")}</span>${v}<span class="u">${oe(r)}</span>${b}${x}${h!=null?`<button class="rst" data-rb="lpreset" data-k="${d}" title="Back to the library value">\u21BA</button>`:""}</div>`}
function hD(t,e){let n=Ud.has(e.id),s=$x(t,e.id),i=HS(t,e.id),r=cD[e.id],o=e.p.some(h=>t.lib&&t.lib[e.id+"."+h[0]]!=null),a=e.src||{},l=(e.der||[]).map(h=>`<span class="dv ${Py[h]?"ok":"miss"}" title="${Py[h]?"the app supplies it: "+Py[h]:"not supplied by the app yet"}">${oe(h)}</span>`).join(" "),c=`<div class="lrow ${s?"off":""}" data-rbrule="${e.id}"><b>${e.id}</b><span class="lt">${oe(e.en)}</span>${r?`<i class="used" title="drives a check in this project: ${r}">used</i>`:""}${e.ver&&e.ver!=="verified"?`<i class="prov" title="source status: ${oe(e.ver)}">${oe(e.ver==="project_default"?"default":e.ver)}</i>`:""}${i.length?`<i class="dev" title="${i.length} deviation(s) recorded">dev ${i.length}</i>`:""}${s?'<i class="loose">disabled</i>':""}${o?'<i class="chg">edited</i>':""}<i class="sev ${e.sev}">${e.sev}</i></div>`;if(!n)return c;let u=Jr&&Jr.rule===e.id?fD(e):"",d=e.layer==="norm"?`<button data-rb="ldev" data-id="${e.id}">Record a deviation\u2026</button>`:`<button data-rb="loff" data-id="${e.id}">${s?"Enable again":"Disable\u2026"}</button><button data-rb="ldev" data-id="${e.id}">Record a deviation\u2026</button>`;return c+`<div class="lbody"><div class="lsrc">${oe(a.doc||"")}${a.ed?" \xB7 "+oe(a.ed):""}${a.cl?" \xB7 "+oe(a.cl):""}${a.pg?" \xB7 "+oe(a.pg):""}${a.note?`<br><small>${oe(a.note)}</small>`:""}</div>
    <div class="lmeta">${oe(e.cat)} \xB7 ${oe(Array.isArray(e.ifc)?e.ifc.join(", "):e.ifc||"")} \xB7 ${oe((e.ph||[]).join(" "))} \xB7 ${e.kind==="manual"?"checklist":"automatic"} \xB7 ${e.layer==="norm"?"read-only; deviation needs a justification":"tighten freely, loosen only with approval"}</div>
    ${e.msg?`<div class="lmsg">${oe(e.msg)}</div>`:""}${l?`<div class="lder">needs from the model: ${l}</div>`:""}${e.at&&e.at.length?`<div class="lder">attributes: ${e.at.map(h=>`<span class="dv">${oe(h)}</span>`).join(" ")}</div>`:""}
    <div class="rbg">${e.p.map(h=>dD(t,e,h)).join("")}</div>
    ${i.map(h=>jS(h)).join("")}<div class="lact">${d}</div>${u}</div>`}
function jS(t){let e=VS(t);return`<div class="drow ${e}"><b>${oe(t.rule)}</b> <span>${oe(t.scope||"all elements")}</span> \u2014 ${oe(t.reason)} <small>${t.by?"approved by "+oe(t.by):'<i class="loose">pending \u2013 not applied</i>'} \xB7 ${oe(t.at)}${t.expires?" \xB7 until "+oe(t.expires):""}${e==="expired"?" \xB7 expired":""}</small><button class="rst" data-rb="ldeldev" data-id="${t.id}" title="Delete">\u2715</button></div>`}
function fD(t){let e=Jr;return e.type==="dev"?`<div class="lform"><b>Deviation from ${t.id}</b>${t.layer==="norm"?"<small>The result stays flagged as an approved deviation \u2013 the norm limit itself is not changed.</small>":""}
    <label>Scope <input id="lf-scope" placeholder="all elements, or element ids separated by comma"></label><label>Justification <textarea id="lf-reason" rows="2" placeholder="required"></textarea></label><label>Approved by <input id="lf-by" placeholder="name (leave empty = pending)"></label><label>Valid until <input id="lf-exp" type="date"></label>
    <div class="lact"><button class="pri" data-rb="lsavedev">Record</button><button data-rb="lcancel">Cancel</button></div></div>`:e.type==="off"?`<div class="lform"><b>Disable ${t.id} in this project</b><label>Reason <textarea id="lf-reason" rows="2" placeholder="required"></textarea></label><label>Approved by <input id="lf-by" placeholder="name \u2013 required"></label>
    <div class="lact"><button class="pri" data-rb="lsaveoff">Disable</button><button data-rb="lcancel">Cancel</button></div></div>`:""}
function pD(t){let e=Ia(),n=GS(t),s=rv.toLowerCase(),i=h=>!s||(h.id+" "+h.en+" "+h.de+" "+h.cat).toLowerCase().includes(s),r=(h,f,p)=>{let y=e.rules.filter(g=>g.layer===h&&i(g));if(!y.length&&s)return"";let m=[...new Set(y.map(g=>g.cat))];return`<details class="rbd lsec" data-sec="L-${h}" ${Xa.has("L-"+h)?"open":""}><summary><b>${f}</b><small>${y.length} rules \xB7 ${p}</small></summary>${m.map(g=>`<div class="lcat">${oe(g)}</div>${y.filter(v=>v.cat===g).map(v=>hD(t,v)).join("")}`).join("")}</details>`},o=(t.dev||[]).map(jS).join(""),a=(t.off||[]).map(h=>`<div class="drow"><b>${oe(h.rule)}</b> disabled \u2014 ${oe(h.reason||"")} <small>approved by ${oe(h.by)} \xB7 ${oe(h.at)}</small><button class="rst" data-rb="lon" data-id="${h.rule}" title="Enable again">\u21BA</button></div>`).join(""),l=(t.prj||[]).map((h,f)=>`<div class="drow"><b>${oe(h.id)}</b> <input type="text" data-prjt="${f}" value="${oe(h.t)}"> <select data-prjs="${f}">${["error","warning","info"].map(p=>`<option ${h.sev===p?"selected":""}>${p}</option>`).join("")}</select><button class="rst" data-rb="lprjdel" data-i="${f}" title="Delete">\u2715</button></div>`).join(""),c=["ODA","SUP","ETA","EHA","TRA","SEC","RCA"].map(h=>`<span class="dv ok">${h}</span>`).join(" ")+(t.codes||[]).map(h=>`<span class="dv ok" title="added by ${oe(h.by)} ${oe(h.at)}">${oe(h.code)} <a data-rb="lcodedel" data-c="${oe(h.code)}">\u2715</a></span>`).join(" "),u=`<details class="rbd lsec" data-sec="L-project" ${Xa.has("L-project")?"open":""}><summary><b>Project</b><small>${n.ovr} parameter overrides \xB7 ${n.dev} deviations \xB7 ${n.off} disabled \xB7 ${n.prj} own rules</small></summary>
    <div class="lcat">Deviations</div>${o||'<div class="muted small">none \u2013 open a rule above and choose \u201CRecord a deviation\u2026\u201D</div>'}
    <div class="lcat">Disabled office rules</div>${a||'<div class="muted small">none</div>'}
    <div class="lcat">Own project rules (PRJ) <small>recorded, not evaluated yet</small></div>${l}<div class="lact"><input id="lf-prj" placeholder="New rule, e.g. no ducts above the library"><button data-rb="lprjadd">Add PRJ rule</button></div>
    <div class="lcat">System codes</div><div>${c}</div><div class="lact"><input id="lf-code" placeholder="CODE (2\u20136 caps)" size="12"><input id="lf-codeby" placeholder="approved by" size="14"><button data-rb="lcodeadd">Add code</button></div></details>`,d=t.libver&&t.libver!==e.version?`<span class="loose" title="The project was authored with another library version">project on v${oe(t.libver)}</span>`:"";return`<div class="rbsec"><div class="lhead"><b>${oe(e.name||"Rule library")}</b> <span class="chip">v${oe(e.version)}</span> <small>${oe(e.date||"")}${ov()?" \xB7 built in":" \xB7 loaded from file"}</small> ${d}<span class="sp"></span><button data-rb="lload">Replace library\u2026</button>${ov()?"":'<button data-rb="lreset">Built-in</button>'}<input id="rb-libfile" type="file" accept=".json" multiple style="display:none"></div>
    <div class="lnote">Three layers \u2014 precedence <b>norm \u203A project \u203A office</b>. <b>Norm</b> (${n.norm}): never disabled or loosened; only a documented deviation. <b>Office</b> (${n.office}): tighten freely, loosen or disable with approval. <b>Project</b>: your overrides, rules, deviations. The library\u2019s own values are never edited.</div>
    <input class="lflt" id="rb-libflt" placeholder="Filter rules\u2026" value="${oe(rv)}">
    ${r("norm","Norm","read-only")}${r("office","Office standard","tighten freely \xB7 loosen with approval")}${u}</div>`}
function mD(t,e,n){let s=xn(),i=e&&e.dataset.id;if(t==="lload")return document.getElementById("rb-libfile").click(),!0;if(t==="lreset")return BS(),!0;if(t==="lpreset")return xt(r=>{delete r.lib[e.dataset.k],r.libAp&&delete r.libAp[e.dataset.k]}),!0;if(t==="ldev")return Jr={type:"dev",rule:i},Ud.add(i),kn(),!0;if(t==="loff")return $x(s,i)?xt(r=>{r.off=r.off.filter(o=>o.rule!==i)}):(Jr={type:"off",rule:i},kn()),!0;if(t==="lon")return xt(r=>{r.off=r.off.filter(o=>o.rule!==i)}),!0;if(t==="lcancel")return Jr=null,kn(),!0;if(t==="lsavedev"){let r=document.getElementById("lf-reason").value.trim();if(!r)return me("A deviation needs a justification"),!0;let o={id:"D"+Date.now().toString(36),rule:Jr.rule,scope:document.getElementById("lf-scope").value.trim()||"all elements",reason:r,by:document.getElementById("lf-by").value.trim()||null,at:Da(),expires:document.getElementById("lf-exp").value||null};return Jr=null,xt(a=>{a.dev.push(o)}),me(o.by?"Deviation recorded \u2013 shown flagged as approved":"Deviation recorded as pending \u2013 not applied until approved"),!0}if(t==="lsaveoff"){let r=document.getElementById("lf-reason").value.trim(),o=document.getElementById("lf-by").value.trim();if(!r||!o)return me("Disabling an office rule needs a reason and who approved it"),!0;let a=Jr.rule;return Jr=null,xt(l=>{l.off.push({rule:a,reason:r,by:o,at:Da()})}),!0}if(t==="ldeldev")return xt(r=>{r.dev=r.dev.filter(o=>o.id!==i)}),!0;if(t==="lprjadd"){let r=document.getElementById("lf-prj").value.trim();return r&&xt(o=>{let a=o.prj.reduce((l,c)=>Math.max(l,+c.id.slice(4)||0),0)+1;o.prj.push({id:"PRJ-"+String(a).padStart(3,"0"),t:r,sev:"warning"})}),!0}if(t==="lprjdel")return xt(r=>{r.prj.splice(+e.dataset.i,1)}),!0;if(t==="lcodeadd"){let r=document.getElementById("lf-code").value.trim().toUpperCase(),o=document.getElementById("lf-codeby").value.trim();return/^[A-Z0-9]{2,6}$/.test(r)?["ODA","SUP","ETA","EHA","TRA","SEC","RCA"].includes(r)||(s.codes||[]).some(a=>a.code===r)?(me("That code exists already"),!0):o?(xt(a=>{a.codes.push({code:r,by:o,at:Da()})}),!0):(me("Adding a system code needs \u201Capproved by\u201D"),!0):(me("A system code is 2\u20136 capital letters or digits"),!0)}return t==="lcodedel"?(xt(r=>{r.codes=r.codes.filter(o=>o.code!==e.dataset.c)}),!0):!1}
function gD(t){let e,n=xn();if((e=t.dataset.lp)!=null){let[s,i]=[e.slice(0,e.indexOf(".")),e.slice(e.indexOf(".")+1)],r=Am(s,i),o=Ph(s);if(!r||!o)return!0;let a=typeof r[1]=="number"||r[1]==null,l=a?+t.value:t.value;return a&&(t.value===""||!isFinite(l))?(kn(),!0):o.layer==="norm"&&vu(r,r[1],l)?(me("Norm limits are never loosened \u2013 record a deviation with a justification instead"),kn(),!0):(xt(c=>{l===r[1]?(delete c.lib[e],c.libAp&&delete c.libAp[e]):c.lib[e]=l,c.libAp&&!vu(r,r[1],l)&&delete c.libAp[e]}),o.layer==="office"&&vu(r,r[1],l)&&me("Looser than the office standard \u2013 needs \u201Capproved by\u201D before it applies"),!0)}if((e=t.dataset.lap)!=null){let s=t.value.trim();return s&&xt(i=>{(i.libAp||(i.libAp={}))[e]={by:s,at:Da()}}),!0}if((e=t.dataset.prjt)!=null)return xt(s=>{s.prj[+e].t=t.value}),!0;if((e=t.dataset.prjs)!=null)return xt(s=>{s.prj[+e].sev=t.value}),!0;if(t.id==="rb-libfile"){let s=[...t.files];return Promise.all(s.map(i=>i.text().then(r=>JSON.parse(r)))).then(i=>zS(i)).catch(()=>me("Could not read the library file")),!0}if(t.id==="rb-libflt"){rv=t.value,kn();let s=document.getElementById("rb-libflt");return s&&(s.focus(),s.setSelectionRange(s.value.length,s.value.length)),!0}return!1}
function yD(t){let e=t.target.closest("[data-rbrule]");if(!e)return!1;let n=e.dataset.rbrule;return Ud.has(n)?Ud.delete(n):Ud.add(n),kn(),!0}
function vD(t){let e=[],n=t.rules;if(!n)return e;let s=na(t,"VEL-005","aspect_max"),i=a=>$x(n,a),r=a=>HS(n,a).some(l=>VS(l)==="approved");if(s&&!i("VEL-005")&&!r("VEL-005")){let a=t.trunks.filter(l=>l.storey===G&&l.shape!=="round"&&nl(l)&&oo(l).some(c=>c.w&&c.h&&Math.max(c.w,c.h)/Math.min(c.w,c.h)>s+1e-6));a.length&&e.push({lvl:"info",msg:`VEL-005: ${a.length} main line(s) on ${G} are flatter than 1 : ${$(s)} (${a.slice(0,3).map(l=>l.id).join(", ")}${a.length>3?"\u2026":""}). Make them taller or split the flow.`})}let o=na(t,"CLR-005","max_fill_ratio");if(o&&!i("CLR-005")&&!r("CLR-005")){let a=t.shafts.filter(l=>l.status!=="ignored"&&gi[l.id]&&gi[l.id].util>o+1e-6);a.length&&e.push({lvl:"info",msg:`CLR-005: shaft ${a.map(l=>l.name).join(", ")} filled above ${Math.round(o*100)} % of its area.`})}return e}
function XS(){let t=()=>{let n=ta();return{t:n.t,lib:{},libAp:{},off:[],prj:[],codes:[],sz:{},cats:n.cats,nameRules:n.nameRules}},e=(n,s,i,r)=>{let o=t();return r&&r(o),{id:n,name:s,author:"Jarvis defaults",date:"2026-11-21",note:i,from:"built in",libver:Ka,pack:o,seed:!0}};return[e("seed-defaults","Office defaults (library "+Ka+")","Library values, DIN 277 category proposal, flow methods as proposed."),e("seed-quiet","Quiet building \u2013 slower, flatter ducts","Main lines 5 m/s, aspect ratio 1 : 3, shaft velocity 5 m/s (tightened, no approval needed).",n=>{n.lib["VEL-001.v_max_ms"]=5,n.lib["VEL-005.aspect_max"]=3,n.sz={vStorey:4}}),e("seed-asr800","Strict CO\u2082 target 800 ppm","ASR A3.6 balance with a stricter room CO\u2082 target (800 ppm).",n=>{n.t["asr.ppm"]=800}),e("seed-reserve","AHU reserve 20 %","More reserve in the AHU capacity (OFC-RES-001: 20 %).",n=>{n.lib["OFC-RES-001.reserve_pct"]=20})]}
function Tm(){try{let t=JSON.parse(localStorage.getItem(WS)||"null");return t&&Array.isArray(t.items)?t.items:[]}catch{return[]}}
function Ox(t){try{return localStorage.setItem(WS,JSON.stringify({format:"jarvis-rules-bucket",version:1,items:t})),!0}catch{return me("Could not store the bucket in this browser"),!1}}
function km(){let t=Tm(),e=new Set(t.map(n=>n.id));return[...t,...XS().filter(n=>!e.has(n.id))].sort((n,s)=>(s.date||"").localeCompare(n.date||"")||n.name.localeCompare(s.name))}
function xD(t){let e=ta(),n=[];for(let s in t.t||{})e.t[s]!=null&&t.t[s]!==e.t[s]&&n.push(s);for(let s in t.lib||{})n.push(s);for(let s in t.sz||{})n.push("sz."+s);return(t.off||[]).length&&n.push(...t.off.map(s=>"off "+s.rule)),(t.prj||[]).length&&n.push(...t.prj.map(s=>s.id)),(t.codes||[]).length&&n.push(...t.codes.map(s=>"code "+s.code)),JSON.stringify(t.cats)!==JSON.stringify(e.cats)&&n.push("categories"),JSON.stringify(t.nameRules)!==JSON.stringify(e.nameRules)&&n.push("name rules"),n}
function KS(t,e,n){if(t=(t||"").trim(),e=(e||"").trim(),!t)return me("Give the preset a name"),null;if(!e)return me("Add an author (free text) \u2013 it is shown in the bucket"),null;let s=Tm(),i="b"+Date.now().toString(36)+Math.random().toString(36).slice(2,5),r={id:i,name:t,author:e,date:new Date().toISOString().slice(0,10),note:(n||"").trim(),from:ce.project||"project",libver:Ka,pack:bS()};return s.push(r),Ox(s)?r:null}
function JS(t){let e=km().find(n=>n.id===t);return e?(Mm(e.pack,e.name),me(`Adopted \u201C${e.name}\u201D by ${e.author||"\u2013"} (${e.date}) into this project \xB7 one undo step`),!0):!1}
function bD(t){Ox(Tm().filter(e=>e.id!==t))}
function YS(){return JSON.stringify({format:"jarvis-rules-bucket",version:1,library:Ka,items:km().filter(t=>!t.seed)},null,1)}
function _D(){let t=new Blob([YS()],{type:"application/json"}),e=document.createElement("a");e.href=URL.createObjectURL(t),e.download="jarvis-rules-bucket.json",document.body.appendChild(e),e.click(),setTimeout(()=>{URL.revokeObjectURL(e.href),e.remove()},500)}
function wD(t){if(!t||!Array.isArray(t.items))return me("Not a rules bucket file"),-1;let e=Tm(),n=0;for(let s of t.items){if(!s||!s.id||!s.pack||!s.name)continue;let i=e.findIndex(r=>r.id===s.id);i<0?(e.push(s),n++):(s.date||"")>(e[i].date||"")&&(e[i]=s,n++)}return Ox(e),n}
function Dx(t){try{let e=wD(JSON.parse(t));return e>=0&&(me(e?`${e} preset(s) added to the bucket`:"Nothing new in that bucket file"),kn()),e}catch{return me("Could not read the bucket file"),-1}}
function bw(t){let e=km(),n=i=>{try{return new Date(i).toLocaleDateString("de-DE")}catch{return i||""}};return`<div class="rbsec" style="margin-top:12px"><div class="rbh">Rules bucket <small>shared presets \xB7 no login</small></div>
    <div class="lnote">Browse and adopt presets published by colleagues. A bucket is one file: export it, put it in the shared folder (Drive \u203A Jarvis MEP \u203A Rules bucket), and others import it here.</div>
    <div class="blist">${e.map(i=>{let r=xD(i.pack),o=Ap===i.id;return`<div class="brow ${o?"open":""}"><div class="bh" data-rb="bopen" data-id="${i.id}"><b>${oe(i.name)}</b><span class="by">${oe(i.author||"\u2013")} \xB7 ${oe(n(i.date))}</span><span class="u">${r.length?r.length+(r.length===1?" value":" values"):"defaults"}</span><button data-rb="badopt" data-id="${i.id}" class="pri">Adopt</button>${i.seed?"":`<button class="rst" data-rb="bdel" data-id="${i.id}" title="Remove from this browser's bucket">\u2715</button>`}</div>${o?`<div class="bd">${i.note?oe(i.note)+"<br>":""}<small>${i.seed?"built-in":"from "+oe(i.from||"?")} \xB7 library v${oe(i.libver||"?")}${r.length?" \xB7 changes: "+oe(r.slice(0,14).join(", "))+(r.length>14?"\u2026":""):""}</small></div>`:""}</div>`}).join("")}</div>
    <div class="rbh" style="font-size:12px">Publish the current rules</div>
    <div class="rbrow"><input id="bk-name" placeholder="Name" value="${oe(t.name&&!/^defaults$/.test(t.name)?t.name:"")}"><input id="bk-author" placeholder="Author (free text)" style="max-width:150px"></div>
    <div class="rbrow"><input id="bk-note" placeholder="Note (optional)"><button data-rb="bpub" class="pri">Publish</button></div>
    <div class="rbrow"><button data-rb="bexp">Export bucket file</button><button data-rb="bimp">Import bucket file\u2026</button><input id="bk-file" type="file" accept=".json" style="display:none"><input id="bk-url" placeholder="\u2026or a link to a bucket file"><button data-rb="bfetch">Fetch</button></div>${zd?`<div class="muted small">${oe(zd)}</div>`:""}</div>`}
function _w(t,e){if(t==="bopen")return Ap=Ap===e.dataset.id?null:e.dataset.id,kn(),!0;if(t==="badopt")return JS(e.dataset.id),!0;if(t==="bdel")return bD(e.dataset.id),kn(),!0;if(t==="bpub"){let n=KS(document.getElementById("bk-name").value,document.getElementById("bk-author").value,document.getElementById("bk-note").value);return n&&(me(`Published \u201C${n.name}\u201D \u2013 author ${n.author}, ${n.date}`),Ap=n.id,kn()),!0}if(t==="bexp")return _D(),!0;if(t==="bimp")return document.getElementById("bk-file").click(),!0;if(t==="bfetch"){let n=document.getElementById("bk-url").value.trim();return n&&(zd="Fetching\u2026",fetch(n).then(s=>s.text()).then(s=>{zd="",Dx(s)}).catch(()=>{zd="Could not fetch the link (the server may block it) \u2013 download the file and use Import.",kn()})),!0}return!1}
function Ch(){let t=z();return t.phase==="detail"&&!!(t.detail&&t.detail.parts)}
function hn(t){return Math.round(t*1e3)}
function ZS(){let t=z(),e=JSON.stringify([t.trunks.map(s=>[s.id,s.sys||"",s.pts,s.parent&&s.parent.id,s.shape,s.wMm,s.hMm,s.qFix]),t.rconn||{},(t.pins||[]).map(s=>[s.id,s.x,s.y,s.kind,s.pinned]),t.rules&&t.rules.keepOut&&t.rules.keepOut.length]),n=5381;for(let s=0;s<e.length;s++)n=(n<<5)+n+e.charCodeAt(s)|0;return String(n)+":"+e.length}
function Nx(){let t=z();return!!(t.detail&&t.detail.sig!==ZS())}
function Ux(){let t=z(),e=[],n=[],s=0,i=f=>(f.id="P"+ ++s,e.push(f),f),r=(f,p)=>Math.atan2(p[1]-f[1],p[0]-f[0]),o=[...t.trunks.filter(f=>!f.parent),...t.trunks.filter(f=>f.parent)],a={};for(let f of o)if(!(!f.pts||f.pts.length<2||f.kind==="link"||!$e[f.storey]))for(let y of ro(f)){let m=Ex(f,y),g=oo(f).find(Z=>Z.sys===y);if(!g)continue;let v=m?m.pts:f.pts;f.parent&&(v=TS(f,y,v));let b=rx(v,Ax(f,y)),x=Cu(f),w=Mh(f)-.15,_=Ho(f)-(y==="ETA"?.04:0),E=[];for(let Z=0;Z+1<b.length;Z++){let pe=b[Z],Te=b[Z+1];if(Math.hypot(Te[0]-pe[0],Te[1]-pe[1])<.03)continue;let De=m?m.Q[Math.min(m.Q.length-1,Z)]:g.Q;E.push({a:pe,b:Te,sz:Oa(De,x,w,f.shape==="round",f.wMm,f.hMm)})}if(!E.length)continue;let L=t.trunks.filter(Z=>Z.parent&&Z.parent.id===f.id&&Gl(Z).includes(y)),A=Z=>L.find(pe=>Math.hypot(pe.parent.at[0]-Z[0],pe.parent.at[1]-Z[1])<.6),S=[],C=[];for(let Z=0;Z+1<E.length;Z++){let pe=E[Z],Te=E[Z+1],De=r(pe.a,pe.b),We=r(Te.a,Te.b)-De;for(;We>Math.PI;)We-=2*Math.PI;for(;We<-Math.PI;)We+=2*Math.PI;C.push({th:We,p:pe.b,tee:A(pe.b),dsz:pe.sz.w!==Te.sz.w||pe.sz.h!==Te.sz.h})}let D=[E[0]],U=[];for(let Z=0;Z<C.length;Z++){let pe=C[Z];Math.abs(pe.th)<.14&&!pe.dsz&&!pe.tee?D[D.length-1]={a:D[D.length-1].a,b:E[Z+1].b,sz:D[D.length-1].sz}:(U.push(pe),D.push(E[Z+1]))}E=D;let O=E.map(()=>0),R=E.map(()=>0),V=[];U.forEach((Z,pe)=>{let Te=E[pe],De=E[pe+1],qe=Math.max(Te.sz.w,De.sz.w);if(Math.abs(Z.th)>=.14){let We=Math.max(.35,Te.sz.w),we=We*Math.tan(Math.abs(Z.th)/2);R[pe]+=we,O[pe+1]+=we,V.push({k:"elbow",v:Z,R:We,T:we})}else if(Z.tee){let We=Math.max(.5,qe+.3);R[pe]+=We/2,O[pe+1]+=We/2,V.push({k:"tee",v:Z,Lt:We,kid:Z.tee})}else{let We=Math.min(1,Math.max(.3,Math.abs(Te.sz.w-De.sz.w)/(2*Math.tan(15*Math.PI/180))));R[pe]+=0,O[pe+1]+=We,V.push({k:"reducer",v:Z,Lr:We})}});let k=(Z,pe,Te)=>i({type:Z,code:pe,storey:f.storey,trunk:f.id,sys:y,z:_,ports:[],...Te}),P=[],j=(Z,pe,Te,De,qe,We)=>(Z.ports.push({x:+pe.toFixed(3),y:+Te.toFixed(3),dx:+De.toFixed(3),dy:+qe.toFixed(3),w:hn(We.w),h:hn(We.h),to:null}),Z.ports.length-1),Y=(Z,pe,Te,De)=>{Z.ports[pe].to=Te.id+":"+De,Te.ports[De].to=Z.id+":"+pe},te=Z=>+Z.toFixed(3),Re=null,Ve=-1,ye=(Z,pe,Te)=>{P.push(Z),Re&&pe!=null&&Y(Re,Ve,Z,pe),Re=Z,Ve=Te},Ce=(Z,pe)=>(t.pins||[]).filter(Te=>Te.storey===f.storey&&Te.kind==="damper"&&Te.pinned!==!1&&(!Te.sys||Te.sys===y)&&kh([Te.x,Te.y],Z,pe)<.25);E.forEach((Z,pe)=>{var Ue;let Te=r(Z.a,Z.b),De=Math.cos(Te),qe=Math.sin(Te),We=Math.hypot(Z.b[0]-Z.a[0],Z.b[1]-Z.a[1]),we=Math.min(O[pe],We*.45),Ie=Math.min(R[pe],We*.45),K={x:Z.a[0]+De*we,y:Z.a[1]+qe*we},Xe=Math.max(.05,We-we-Ie),ne=Z.sz;if(pe>0){let F=V[pe-1],I=E[pe-1],le=r(I.a,I.b),ge=F.v.p;if(F.k==="elbow"){let xe=F.v.th,Ae=xe<0,ze=F.R,Le=[ge[0]-Math.cos(le)*F.T,ge[1]-Math.sin(le)*F.T],He=-Math.sin(le)*(Ae?-1:1),yt=Math.cos(le)*(Ae?-1:1),X=Le[0]+He*ze,M=Le[1]+yt*ze,T=Math.atan2(Le[1]-M,Le[0]-X),N=k("elbow",`EB-${hn(I.sz.w)}x${hn(I.sz.h)}-${Math.round(Math.abs(xe)*180/Math.PI)}`,{w:hn(I.sz.w),h:hn(I.sz.h),r:te(ze),th:te(xe),cx:te(X),cy:te(M),a0:te(T),len:te(ze*Math.abs(xe))}),B=[X+Math.cos(T+xe)*ze,M+Math.sin(T+xe)*ze];j(N,Le[0],Le[1],-Math.cos(le),-Math.sin(le),I.sz),j(N,B[0],B[1],De,qe,I.sz),ye(N,0,1)}else if(F.k==="tee"){let xe=F.kid,Ae=Math.atan2(xe.pts[1][1]-xe.pts[0][1],xe.pts[1][0]-xe.pts[0][0]),ze=Math.sin(Ae-le)>=0?1:-1,Le=(()=>{let M=xe.pts.length>1?oo(xe).find(T=>T.sys===y):null;return Oa(M?M.Q:g.Q*.5,Cu(xe),w,xe.shape==="round",xe.wMm,xe.hMm)})(),He=k("tee",`TE-${hn(I.sz.w)}x${hn(I.sz.h)}/${hn(Le.w)}`,{w:hn(I.sz.w),h:hn(I.sz.h),w2:hn(Le.w),len:te(F.Lt),cx:te(ge[0]),cy:te(ge[1]),ang:te(le),side:ze});j(He,ge[0]-Math.cos(le)*F.Lt/2,ge[1]-Math.sin(le)*F.Lt/2,-Math.cos(le),-Math.sin(le),I.sz),j(He,ge[0]+Math.cos(le)*F.Lt/2,ge[1]+Math.sin(le)*F.Lt/2,Math.cos(le),Math.sin(le),I.sz);let yt=-Math.sin(le)*ze,X=Math.cos(le)*ze;j(He,ge[0]+yt*(I.sz.w/2+.2),ge[1]+X*(I.sz.w/2+.2),yt,X,Le),(a[Ue=f.id+"|"+y]||(a[Ue]=[])).push({at:ge,part:He,port:2}),ye(He,0,1)}else{let xe=k("reducer",`RD-${hn(I.sz.w)}x${hn(I.sz.h)}>${hn(ne.w)}x${hn(ne.h)}`,{w:hn(I.sz.w),h:hn(I.sz.h),w2:hn(ne.w),h2:hn(ne.h),len:te(F.Lr),cx:te(ge[0]+De*F.Lr/2),cy:te(ge[1]+qe*F.Lr/2),ang:te(Te)});j(xe,ge[0],ge[1],-De,-qe,I.sz),j(xe,ge[0]+De*F.Lr,ge[1]+qe*F.Lr,De,qe,ne),ye(xe,0,1)}}let _e=Ce([K.x,K.y],[K.x+De*Xe,K.y+qe*Xe]).map(F=>({p:F,u:(F.x-K.x)*De+(F.y-K.y)*qe})).filter(F=>F.u>.2&&F.u<Xe-.2).sort((F,I)=>F.u-I.u),Ee=0,Ze=[..._e.map(F=>({u:F.u,damper:F.p})),{u:Xe}];for(let F of Ze){let I=F.damper?F.u-.15:F.u,le=Math.max(0,I-Ee);for(;le>.049;){let ge=le>2.05?2:le,xe=k("duct",`DR-${hn(ne.w)}x${hn(ne.h)}${ne.round?"C":""}`,{w:hn(ne.w),h:hn(ne.h),round:!!ne.round,len:te(ge),cx:te(K.x+De*(Ee+ge/2)),cy:te(K.y+qe*(Ee+ge/2)),ang:te(Te),cut:ge<1.999});j(xe,K.x+De*Ee,K.y+qe*Ee,-De,-qe,ne),j(xe,K.x+De*(Ee+ge),K.y+qe*(Ee+ge),De,qe,ne),ye(xe,0,1),Ee+=ge,le-=ge}if(F.damper){let ge=k("damper",`BSK-${hn(ne.w)}x${hn(ne.h)}`,{w:hn(ne.w),h:hn(ne.h),len:.3,cx:te(K.x+De*F.u),cy:te(K.y+qe*F.u),ang:te(Te),pin:F.damper.id});j(ge,K.x+De*(F.u-.15),K.y+qe*(F.u-.15),-De,-qe,ne),j(ge,K.x+De*(F.u+.15),K.y+qe*(F.u+.15),De,qe,ne),ye(ge,0,1),Ee=F.u+.15}}}),P.length&&n.push({trunk:f,sys:y,first:P[0],seq:P})}let l=0;for(let f of n){let p=f.trunk;if(!p.parent)continue;let y=a[p.parent.id+"|"+f.sys]||[],m=y.find(g=>Math.hypot(g.at[0]-p.parent.at[0],g.at[1]-p.parent.at[1])<.6);m&&f.first.ports.length&&(m.part.ports[m.port].to=f.first.id+":0",f.first.ports[0].to=m.part.id+":"+m.port,l++)}let c={};for(let f of e){let p=c[f.code]||(c[f.code]={code:f.code,type:f.type,w:f.w,h:f.h,count:0,len:0});p.count++,p.len+=f.len||0}let u=0,d=0;for(let f of e)for(let p of f.ports)u++,p.to||d++;let h=f=>e.filter(p=>p.type===f).length;return{v:1,lib:Fx.v,at:new Date().toISOString(),sig:ZS(),parts:e,bom:Object.values(c).sort((f,p)=>f.type.localeCompare(p.type)||p.count-f.count),stats:{parts:e.length,duct:h("duct"),elbow:h("elbow"),tee:h("tee"),reducer:h("reducer"),damper:h("damper"),ports:u,open:d,connected:(u-d)/2,teeLinks:l}}}
function QS(t){let e=z();return t===(e.phase||"concept")&&!(t==="detail"&&Nx())?!0:t==="detail"?e.trunks.some(n=>n.pts&&n.pts.length>1&&n.kind!=="link")?(Ne(()=>{e.conceptBackup={at:new Date().toISOString(),trunks:JSON.parse(JSON.stringify(e.trunks)),rconn:JSON.parse(JSON.stringify(e.rconn||{})),pins:JSON.parse(JSON.stringify(e.pins||[]))},e.detail=Ux(),e.phase="detail"}),ve=null,Be(),me(`Detail phase \xB7 ${e.detail.stats.parts} library parts from ${e.trunks.length} main lines \xB7 the concept is kept \u2013 switch back any time`),!0):(me("Draw main lines first \u2013 the detail phase replaces them with library parts"),!1):(Ne(()=>{e.phase="concept"}),me("Back in the concept phase \u2013 the detail parts are kept until you switch to detail again"),!0)}
function MD(){let t=z();return t.conceptBackup?(Ne(()=>{t.trunks=JSON.parse(JSON.stringify(t.conceptBackup.trunks)),t.rconn=JSON.parse(JSON.stringify(t.conceptBackup.rconn)),t.pins=JSON.parse(JSON.stringify(t.conceptBackup.pins)),t.phase="concept"}),me("Concept restored as it was when you entered the detail phase"),!0):!1}
function SD(t){let e={},n={},s=(r,o)=>{(e[r]||(e[r]=[])).push(...o)},i=(r,o,a,l,c,u,d,h,f,p,y)=>{let m=new es(d,1,1).toNonIndexed(),g=m.attributes.position,v=[],b=Math.cos(y),x=Math.sin(y);for(let L=0;L<g.count;L++){let A=g.getX(L),S=A>0?1:0,C=S?l:a,D=S?u:c,U=g.getY(L)*D,O=g.getZ(L)*C,R=h+A*b-O*x*-1*0,V=A*b- -O*x,k=h+A*b-O*x,P=f+A*x+O*b,j=Oe(k,P,p+U);v.push(j.x,j.y,j.z)}s(o,v);let w=new Yn(new es(d,1,1)),_=w.attributes.position,E=[];for(let L=0;L<_.count;L++){let A=_.getX(L),S=A>0?1:0,C=S?l:a,D=S?u:c,U=_.getY(L)*D,O=_.getZ(L)*C,R=h+A*b-O*x,V=f+A*x+O*b,k=Oe(R,V,p+U);E.push(k.x,k.y,k.z)}(n[o]||(n[o]=[])).push(...E)};for(let r of t){let o=r.sys+(r.type==="duct"?"":r.type==="damper"?"|bsk":"|fit"),a=r.z,l=r.w/1e3,c=r.h/1e3;if(r.type==="duct")i(r,o,l,l,c,c,r.len,r.cx,r.cy,a,r.ang);else if(r.type==="damper")i(r,o,l,l,c,c,r.len,r.cx,r.cy,a,r.ang);else if(r.type==="reducer")i(r,o,l,r.w2/1e3,c,r.h2/1e3,r.len,r.cx,r.cy,a,r.ang);else if(r.type==="tee"){i(r,o,l,l,c,c,r.len,r.cx,r.cy,a,r.ang);let u=r.w2/1e3,d=l/2+.2,h=-Math.sin(r.ang)*r.side,f=Math.cos(r.ang)*r.side;i(r,o,u,u,c,c,d,r.cx+h*d/2,r.cy+f*d/2,a,Math.atan2(f,h))}else if(r.type==="elbow"){let u=Math.max(4,Math.ceil(Math.abs(r.th)/(Math.PI/12))),d=r.r-l/2,h=r.r+l/2,f=[];for(let g=0;g<=u;g++){let v=r.a0+r.th*g/u;f.push([r.cx+Math.cos(v)*d,r.cy+Math.sin(v)*d,r.cx+Math.cos(v)*h,r.cy+Math.sin(v)*h])}let p=[],y=[],m=(g,v,b)=>{let x=Oe(g,v,b);return[x.x,x.y,x.z]};for(let g=0;g<u;g++){let v=f[g],b=f[g+1];for(let[x]of[[a-c/2],[a+c/2]])p.push(...m(v[0],v[1],x),...m(v[2],v[3],x),...m(b[2],b[3],x),...m(v[0],v[1],x),...m(b[2],b[3],x),...m(b[0],b[1],x));for(let[x]of[[0],[2]]){let w=v[x],_=v[x+1],E=b[x],L=b[x+1];p.push(...m(w,_,a-c/2),...m(E,L,a-c/2),...m(E,L,a+c/2),...m(w,_,a-c/2),...m(E,L,a+c/2),...m(w,_,a+c/2))}for(let x of[a-c/2,a+c/2])y.push(...m(v[0],v[1],x),...m(b[0],b[1],x),...m(v[2],v[3],x),...m(b[2],b[3],x))}for(let g of[0,u])for(let v of[a-c/2,a+c/2])y.push(...m(f[g][0],f[g][1],v),...m(f[g][2],f[g][3],v));s(o,p),(n[o]||(n[o]=[])).push(...y)}}return{acc:e,edges:n}}
function ED(t){let e=z();if(!Ch())return;let n=Ft==="3d"&&lc(),s=e.detail.parts.filter(a=>a.storey===G||n&&Rn.has(a.storey)),i=e.detail.at+"|"+G+"|"+(n?[...Rn].join():"")+"|"+s.length;(!gp||gp.sig!==i)&&(gp={sig:i,geo:SD(s)});let{acc:r,edges:o}=gp.geo;for(let a of Object.keys(r)){let[l,c]=a.split("|"),u=new at(ps[l]||"#888"),d=c==="bsk"?new at("#e0502d"):c==="fit"?u.clone().multiplyScalar(.62):u,h=new kt;h.setAttribute("position",new Mt(r[a],3)),h.computeVertexNormals();let f=new Je(h,new Mi({color:d,side:Kn,polygonOffset:!0,polygonOffsetFactor:1}));f.renderOrder=4,t.add(f);let p=new kt;p.setAttribute("position",new Mt(o[a]||[],3));let y=new yn(p,new qt({color:1778736,transparent:!0,opacity:.55}));y.renderOrder=5,t.add(y)}}
function AD(){let t=z(),e=t.phase==="detail"?"detail":"concept",n=t.detail,s=n&&n.stats,i=Nx(),r=`<div class="phsw"><button data-ph="concept" class="${e==="concept"?"on":""}">Concept</button><button data-ph="detail" class="${e==="detail"?"on":""}">Detail</button></div>`,o="";return e==="detail"&&s?o=`<div class="phb"><b>Detail phase</b> <small>library v${oe(Fx.v)} \xB7 ${s.parts} parts</small>${i?' <i class="loose">concept changed \u2013 regenerate</i>':""}
    <div class="phs"><span>${s.duct} ducts</span><span>${s.elbow} elbows</span><span>${s.tee} tees</span><span>${s.reducer} reducers</span><span>${s.damper} fire dampers</span></div>
    <a class="dopen" data-phgo="open">${s.open} open ports <b>${s.connected} connections</b></a>
    <div class="crow"><button class="mini" data-ph="regen">Regenerate</button><button class="mini" data-ph="bom">Parts list</button><button class="mini" data-ph="concept">Back to concept</button></div>${av?TD(n):""}</div>`:n&&e==="concept"?o=`<div class="phb"><small>Detail parts kept (${s.parts}). ${i?'<i class="loose">concept changed since</i>':"Up to date."}</small></div>`:o="",`<div class="phbar">${r}${o}</div>`}
function TD(t){return`<div class="bom"><table class="rbt"><tr><th>Part</th><th>Size mm</th><th>Qty</th><th>Length m</th></tr>${t.bom.slice(0,40).map(e=>`<tr><td>${oe(e.code)}</td><td>${e.w}\xD7${e.h}</td><td>${e.count}</td><td>${e.len?kl(e.len,1):""}</td></tr>`).join("")}</table>${t.bom.length>40?`<small>+${t.bom.length-40} more</small>`:""}<small>${oe(Fx.rect)}</small></div>`}
function kD(t){t.querySelectorAll("[data-ph]").forEach(e=>e.onclick=n=>{n.stopPropagation();let s=e.dataset.ph;if(s==="bom"){av=!av,Pt();return}if(s==="regen"){let i=z();Ne(()=>{i.detail=Ux(),i.phase="detail"}),Be(),me("Parts regenerated from the concept");return}QS(s)}),t.querySelectorAll("[data-phgo]").forEach(e=>e.onclick=n=>{n.stopPropagation();let s=z().detail;if(!s)return;let i=s.parts.find(r=>r.ports.some(o=>!o.to));i&&(i.storey!==G&&Yt(i.storey),Ca([[i.cx!=null?i.cx:i.ports[0].x,i.cy!=null?i.cy:i.ports[0].y]]))})}
function xu(t,e,n){let s=Rh(n),i=[e[0],t[1]],r=[t[0],e[1]],o=p=>{let y=0;for(let m=0;m+1<p.length;m++)Ix(p[m],p[m+1],s)&&y++;return y},a=Math.abs(e[0]-t[0]),l=Math.abs(e[1]-t[1]),c=i,u=[t,i,e],d=[t,r,e];(o(d)<o(u)||o(d)===o(u)&&l>a)&&(c=r);let h=a<.05||l<.05?[t,e]:[t,c,e];return Em(h,n,z()).map(p=>[+p[0].toFixed(2),+p[1].toFixed(2)])}
function Yp(t){let e=0;for(let n=1;n<t.length;n++)e+=Math.hypot(t[n][0]-t[n-1][0],t[n][1]-t[n-1][1]);return e}
function bu(t){let e=[t[0]];for(let n=1;n<t.length;n++){let s=t[n],i=e[e.length-1];if(!(Math.hypot(s[0]-i[0],s[1]-i[1])<.15)){if(e.length>1){let r=e[e.length-2],o=(i[0]-r[0])*(s[1]-i[1])-(i[1]-r[1])*(s[0]-i[0]);if(Math.abs(o)<.001&&(i[0]-r[0])*(s[0]-i[0])+(i[1]-r[1])*(s[1]-i[1])>0){e[e.length-1]=s;continue}}e.push(s)}}return e}
function _u(t){return{id:"SG"+ ++RD,on:!0,edited:!1,...t}}
function eE(t){let e=oh(t.storey).filter(s=>s.kind==="ahu"&&s.id===t.id),n=e.find(s=>s.sys==="SUP")||e[0];return n?[n.x,n.y]:[t.x,t.y]}
function PD(t,e){let n=z(),s=[];for(let i of(n.zones||{})[t]||[])if(i.shaftId===e)for(let r of i.rooms||[]){let o=Xn(t+"|"+r);if(!o||!(o.r.area>0))continue;let a=Et(t,o.r,n);(a.qSup>0||a.qEta>0)&&s.push({key:t+"|"+r,c:o.r.c,q:Math.max(a.qSup,a.qEta)})}return s}
function CD(){let t=z(),e=[],n=null;for(let s of t.shafts){if(s.status==="ignored"||!s.ahuId||t.trunks.some(a=>a.kind==="ahu-shaft"&&a.shaftId===s.id))continue;let i=t.ahus.find(a=>a.id===s.ahuId);if(!i||!s.storeys.includes(i.storey))continue;let r=eE(i),o=bu(xu(r,[s.x,s.y],i.storey));e.push(_u({level:"main",kind:"ahu-shaft",storey:i.storey,pts:o,shaftId:s.id,ahuId:i.id,name:`${i.name.split(" ").slice(0,2).join(" ")} \u2192 ${s.id}`})),n=n||i.storey}return{items:e,storey:n}}
function ID(t,e){let n=z(),s=[],i=n.trunks.filter(r=>r.storey===t&&dh(r)).map(r=>({id:r.id,pts:r.pts}));for(let r of n.shafts){if(r.status==="ignored"||!r.storeys.includes(t)||n.trunks.some(y=>y.storey===t&&y.kind==="storey-main"&&y.shaftId===r.id)||e&&e.some(y=>y.shaftId===r.id))continue;let o=PD(t,r.id);if(!o.length)continue;let a=o[0],l=-1;for(let y of o){if(!y||!y.c)continue;let m=Math.hypot(y.c[0]-r.x,y.c[1]-r.y);m>l&&(l=m,a=y)}if(!a||!a.c)continue;let c=0,u=0,d=0;for(let y of o)c+=y.c[0]*y.q,u+=y.c[1]*y.q,d+=y.q;c/=d,u/=d;let h=[[r.x,r.y]];Math.hypot(c-r.x,u-r.y)>3&&Math.hypot(c-a.c[0],u-a.c[1])>3&&h.push([c,u]),h.push([a.c[0],a.c[1]]);let f=[h[0]];for(let y=1;y<h.length;y++)f.push(...xu(f[f.length-1],h[y],t).slice(1));f=bu(f);let p=_u({level:"dist",kind:"storey-main",storey:t,pts:f,shaftId:r.id,ahuId:r.ahuId||null,name:`Distribution ${r.id} \xB7 ${t}`,rooms:o.length});s.push(p),i.push({id:p.id,pts:f,item:p})}return tE(t,s,i),{items:s,storey:t}}
function tE(t,e,n){let s=z(),i=[];for(let o of Fn())if(o.id===t)for(let a of o.rooms){if(!(a.area>0)||!a.c)continue;let l=Et(t,a,s);if(!(l.qSup>0||l.qEta>0))continue;let c=null;for(let u of n){if(!u||!u.pts)continue;let d=Nr(u.pts,a.c[0],a.c[1]);if(!d)continue;(!c||d.d<c.d)&&(c={L:u,cl:d})}c&&c.cl.d>lv&&i.push({r:a,...c})}i.sort((o,a)=>a.cl.d-o.cl.d);let r=[];for(let o of i){if(r.length>=8)break;if(!o.cl)continue;if(r.some(d=>{let hit=Nr(d.pts,o.r.c[0],o.r.c[1]);return hit&&hit.d<lv*.8}))continue;let a=[o.cl.x,o.cl.y],l=bu(xu(a,[o.r.c[0],o.r.c[1]],t));if(l.length<2)continue;let c=o.L.item?{parentItem:o.L.item.id}:{parent:{id:o.L.id,at:a}},u=_u({level:"dist",kind:"storey-main",storey:t,pts:l,...c,name:`Branch to ${o.r.no} ${o.r.name||""}`.trim(),branch:!0});e.push(u),r.push(u)}}
function LD(t,e,n){let s=z(),i=[];if(!e||e.length<2)return{items:i,storey:n};if(t==="main"){let p=null,y=1e9,m=e[e.length-1];for(let _ of s.shafts)if(_.status!=="ignored"&&_.storeys.includes(n)){let E=Math.hypot(_.x-m[0],_.y-m[1]);E<y&&(y=E,p=_)}let g=s.ahus.find(_=>_.storey===n&&(!p||_.id===p.ahuId))||s.ahus.find(_=>_.storey===n)||s.ahus.find(_=>_.id===p?.ahuId);if(!p)return{items:i,storey:n};let b=[g?eE(g):e[0]],x=[...e.slice(g?0:1),[p.x,p.y]];for(let _ of x)b.push(...xu(b[b.length-1],_,n).slice(1));b=bu(b);let w=_u({level:"main",kind:"ahu-shaft",storey:n,pts:b,shaftId:p.id,ahuId:g?g.id:p.ahuId,name:`${g?g.name.split(" ").slice(0,2).join(" "):"Main"} \u2192 ${p.id} (from your sketch)`,fromSketch:!0});i.push(w);for(let _ of s.shafts)if(_.status!=="ignored"&&_.id!==p.id&&_.ahuId===(g?g.id:p.ahuId)&&_.storeys.includes(n)&&!s.trunks.some(E=>E.kind==="ahu-shaft"&&E.shaftId===_.id)){let E=Nr(w.pts,_.x,_.y),L=[E.x,E.y],A=bu(xu(L,[_.x,_.y],n));A.length>1&&i.push(_u({level:"main",kind:"ahu-shaft",storey:n,pts:A,shaftId:_.id,ahuId:w.ahuId,parentItem:w.id,name:`Branch \u2192 ${_.id}`,branch:!0}))}return{items:i,storey:n}}let r=yi(),o=r.hps.filter(p=>p.storey===n),a=null,l=14;for(let p of o){let y=Math.min(Math.hypot(p.x-e[0][0],p.y-e[0][1]),Math.hypot(p.x-e[e.length-1][0],p.y-e[e.length-1][1]));y<l&&(l=y,a=p)}let c=e.slice();a&&Math.hypot(a.x-c[c.length-1][0],a.y-c[c.length-1][1])<Math.hypot(a.x-c[0][0],a.y-c[0][1])&&c.reverse(),a&&(c=[[a.x,a.y],...c]);let u=[c[0]];for(let p=1;p<c.length;p++)u.push(...xu(u[u.length-1],c[p],n).slice(1));u=bu(u);let d=a?s.shafts.find(p=>p.id===a.shaftId):null,h=_u({level:"dist",kind:"storey-main",storey:n,pts:u,shaftId:d?d.id:null,ahuId:d?d.ahuId:null,name:`Distribution${d?" "+d.id:""} \xB7 ${n} (from your sketch)`,fromSketch:!0});if(i.push(h),!h.shaftId){let p=1e9;for(let y of s.shafts)if(y.status!=="ignored"&&y.storeys.includes(n)){let m=Math.hypot(y.x-u[0][0],y.y-u[0][1]);m<p&&(p=m,h.shaftId=y.id,h.ahuId=y.ahuId||null)}}let f=s.trunks.filter(p=>p.storey===n&&dh(p)).map(p=>({id:p.id,pts:p.pts}));return f.push({id:h.id,pts:u,item:h}),tE(n,i,f),{items:i,storey:n}}
function Zp(t,e,n){if(!1)return me("Detail phase \u2013 switch back to concept for suggestions"),{error:"detail phase"};if(Rm(!0),t=t==="dist"||t==="distribution"?"dist":"main",e=e==="sketch"?"sketch":"review",n=n||(t==="main"?z().ahus[0]&&z().ahus[0].storey:G)||G,St={level:t,mode:e,storey:n,items:[],sketch:null,phase:e==="sketch"?"draw":"review",msg:""},Qp(n),e==="sketch")return Ut=[],zs(),Be(),{phase:"draw"};let s=t==="main"?CD():ID(n);return St.items=s.items,St.msg=s.items.length?"":t==="main"?"Every shaft with an AHU has a main line already \u2013 nothing to suggest.":`Every handover point on ${n} has distribution and all rooms are within ${lv} m \u2013 nothing to suggest.`,Qp(s.storey||n,s.items),window.__routeAnnotate&&window.__routeAnnotate(),zs(),Be(),{items:s.items.length}}
function Qp(t,e){let n=St?St.level:"main";if(t&&$e[t]&&t!==G&&Yt(t),n==="main"?Ft!=="3d"&&Zl("3d"):Ft!=="2d"&&Zl("2d"),e&&e.length){let s=e.flatMap(c=>c.pts.map(u=>u[0])),i=e.flatMap(c=>c.pts.map(u=>u[1])),r=Math.min(...s),o=Math.max(...s),a=Math.min(...i),l=Math.max(...i);if(Ft==="3d"){let c=Wl(),u=(r+o)/2,d=(a+l)/2,h=Math.max(o-r,l-a,12),f=Oe(u,d,gt),p=pn().position.clone().sub(c.target).normalize();c.target.copy(f),pn().position.copy(f).add(p.multiplyScalar(Math.max(34,h*1.15))),c.update?.()}else Ca([[r,a],[o,l]])}}
function Rm(t){St=null,Ut=null,Fa=null;let e=document.getElementById("v10sg");e&&(e.style.display="none"),document.body.classList.remove("sgopen"),t||Be()}
function Pm(){if(!St||St.mode!=="sketch"||!Ut||Ut.length<2){me("Click at least two points for the rough sketch");return}St.sketch=Ut.map(t=>[t[0],t[1]]),Ut=null,nE()}
function nE(){let t=St;if(!t||!t.sketch)return;let e=LD(t.level,t.sketch,t.storey);t.items=e.items,t.phase="review",t.msg=e.items.length?"":"Could not complete this sketch (no shaft / AHU found nearby).",Qp(t.storey,e.items),window.__routeAnnotate&&window.__routeAnnotate(),zs(),Be()}
function sE(){let t=St;if(!t)return!1;let e=t.items.filter(o=>o.on);if(!e.length)return me("Nothing ticked \u2013 nothing to accept"),!1;let n=z(),s={},i=0;Ne(()=>{for(let o of e){let a=ni("T");s[o.id]=a;let l={id:a,kind:o.kind,storey:o.storey,shaftId:o.shaftId||null,ahuId:o.ahuId||null,pts:o.pts.map(c=>[+c[0].toFixed(2),+c[1].toFixed(2)]),status:"confirmed",suggested:!0};o.sys&&(l.sys=o.sys),o.branch&&(l.branch=!0),n.trunks.push(l),i++}for(let o of e){let a=n.trunks.find(u=>u.id===s[o.id]),l=null,c=null;if(o.parentItem&&s[o.parentItem]?l=n.trunks.find(u=>u.id===s[o.parentItem]):o.parent&&(l=n.trunks.find(u=>u.id===o.parent.id)),l){let u=Nr(l.pts,a.pts[0][0],a.pts[0][1]);if(u){let d=RS(l,[u.x,u.y]);a.pts[0]=[d[0],d[1]],a.parent={id:l.id,at:[d[0],d[1]]}}}}n.trunks=n.trunks.slice();try{window.__routePhaseCommit&&window.__routePhaseCommit(n,Object.values(s))}catch(e){}});let r=St.mode;return Rm(!0),Be(),me(`${i} real duct run(s) accepted (${r==="sketch"?"from your sketch":"suggested"}) \xB7 Ctrl+Z undoes it`),i}
function iE(){St&&(Rm(),me("Suggestion rejected \u2013 nothing changed"))}
function $D(t){cv=0;let e=St;if(!e)return;let n=Ft==="3d"&&lc();if(Ut&&Ut.length){let s=Ho({storey:G})+.2;for(let i=0;i+1<Ut.length;i++)gu(t,Ut[i],Ut[i+1],s,s,{w:.18,h:.18,round:!1},"#8a94a3",{sgsk:1},.8);for(let i of Ut){let r=new Je(new Sr(.28,10,8),new cn({color:9082019}));r.position.copy(Oe(i[0],i[1],s)),r.userData={sgsk:1},t.add(r)}}if(e.sketch&&e.phase==="review"){let s=e.storey,i=Ho({storey:s})+.18;if(s===G||n)for(let r=0;r+1<e.sketch.length;r++)gu(t,e.sketch[r],e.sketch[r+1],i,i,{w:.14,h:.14,round:!1},"#8a94a3",{sgsk:1},.45)}for(let s of e.items){if(s.storey!==G&&!(n&&Rn.has(s.storey)))continue;let i=Ho({storey:s.storey})+.12,r=s.level==="main",o=r?.55:.32,a=s.on?.62:.18,l=s.on?r?"#c2268a":"#e0489f":"#8a94a3";for(let u=0;u+1<s.pts.length;u++)gu(t,s.pts[u],s.pts[u+1],i,i,{w:o,h:o*.8,round:!1},l,{sg:s.id},a);if(cv++,!s.on)continue;let c=Math.max(.2,Oi({x:s.pts[0][0],y:s.pts[0][1]})*6);if(s.pts.forEach((u,d)=>{let h=new Je(new Sr(c,12,9),new cn({color:16777215}));h.position.copy(Oe(u[0],u[1],i+.2)),h.userData={sgh:s.id,idx:d},h.renderOrder=6,t.add(h);let f=new Je(new Bi(c*1.15,c*.22,6,18),new cn({color:r?12723850:14698655}));f.rotation.x=Math.PI/2,f.position.copy(h.position),f.userData=h.userData,t.add(f)}),!s.branch&&(s.storey===G||n)){let u=sv(s.pts,Mx(s.pts),Yp(s.pts)/2),d=Zn(`<span class="sglab ${r?"m":"d"}">${s.nn?'<b class="nnbadge">NN</b> ':""}${s.edited?"\u270E ":""}${oe(s.name)} \xB7 ${$(Yp(s.pts),0)} m</span>`);d.position.copy(Oe(u[0],u[1],i+c*2.6)),t.add(d)}}}
function rE(t,e){let n=St&&St.items.find(a=>a.id===t);if(!n)return null;let s=n.pts[e];if(!s)return null;let i=Ho({storey:n.storey})+.32,r=Oe(s[0],s[1],i).project(pn()),o=ht.domElement.getBoundingClientRect();return[o.left+(r.x+1)/2*o.width,o.top+(1-r.y)/2*o.height]}
function OD(t){if(!St)return null;let e=null,n=13;for(let s of St.items)s.on&&(s.storey!==G&&!(Ft==="3d"&&lc()&&Rn.has(s.storey))||s.pts.forEach((i,r)=>{let o=rE(s.id,r);if(!o)return;let a=Math.hypot(o[0]-t.clientX,o[1]-t.clientY);a<n&&(n=a,e={it:s,idx:r})}));return e}
function oE(t,e,n,s){let i=St&&St.items.find(r=>r.id===t);if(!i||!i.pts[e])return!1;i.pts[e]=[+n.toFixed(2),+s.toFixed(2)],i.edited=!0;for(let r of St.items)if(r.parentItem===i.id){let o=Nr(i.pts,r.pts[0][0],r.pts[0][1]);r.pts[0]=[o.x,o.y]}return Be({light:!0}),!0}
function DD(){let t=document.getElementById("v10sg");return t||(t=document.createElement("div"),t.id="v10sg",t.className="panel",document.body.appendChild(t),t.addEventListener("click",ND),t.addEventListener("change",UD)),t}

function sizeHyd(Q,w,h,k){
  w=+w;h=+h;
  let area=w*h;
  if(!(area>0))return{w:w,h:h,v:0,R:0,Dh:0,Re:0,lam:0,shape:"rect"};
  let v=Q>0?(Q/3600)/area:0,Dh=2*w*h/(w+h),Re=v*Dh/15e-6;
  let lam=Q>0&&Dh>0?md(Re,Dh,k==null?1.5e-4:k):0;
  let R=Q>0&&Dh>0?lam/Dh*(window.__rhoCur||(window.JarvisPhys&&typeof ce!="undefined"&&ce?JarvisPhys.rhoFor(ce.settings,"SUP"):1.2))*v*v/2:0;
  return{w:+w.toFixed(3),h:+h.toFixed(3),v:v,R:R,Dh:Dh,Re:Re,lam:lam,shape:"rect"};
}
function sizeHydRound(Q,d,k){
  d=+d;
  let area=Math.PI*d*d/4;
  let v=Q>0&&area>0?(Q/3600)/area:0,Re=v*d/15e-6;
  let lam=Q>0&&d>0?md(Re,d,k==null?1.5e-4:k):0;
  let R=Q>0&&d>0?lam/d*(window.__rhoCur||(window.JarvisPhys&&typeof ce!="undefined"&&ce?JarvisPhys.rhoFor(ce.settings,"SUP"):1.2))*v*v/2:0;
  return{w:+d.toFixed(3),h:+d.toFixed(3),d:+d.toFixed(3),v:v,R:R,Dh:d,Re:Re,lam:lam,shape:"round"};
}
function sizeLimits(opt){
  opt=opt||{};
  let st={};
  try{st=(typeof ce!="undefined"&&ce&&ce.settings)||{}}catch(e){st={}}
  let proj=st.vmax>0?+st.vmax:5;
  let duty=opt.vmax>0?+opt.vmax:proj;
  let vmax=Math.min(duty,proj);
  let rmax=opt.rmax>0?+opt.rmax:(st.rmax>0?+st.rmax:2);
  let aspect=opt.aspect>0?+opt.aspect:2;
  let minW=opt.minW>0?+opt.minW:.1;
  let step=opt.step>0?+opt.step:(st.step>0?+st.step:.05);
  let maxW=opt.maxW>0?+opt.maxW:(st.maxW>0?+st.maxW:2);
  let maxH=opt.maxH>0?+opt.maxH:maxW;
  let k=opt.k!=null?opt.k:(st.k!=null?st.k:1.5e-4);
  let shape=opt.shape==="round"||opt.shape==="rect"?opt.shape:"auto";
  if(!(step>0))step=.05;
  if(!(minW>0))minW=.1;
  return{vmax:vmax,rmax:rmax,aspect:aspect,minW:minW,step:step,maxW:maxW,maxH:maxH,k:k,shape:shape};
}
var DN_SERIES=[100,125,160,200,250,315,400,500,630];
function roundMaxOf(opt){
  if(opt&&opt.roundMaxMm>0)return+opt.roundMaxMm;
  try{var sz=z().rules&&z().rules.sz;if(sz&&+sz.roundMaxMm>0)return+sz.roundMaxMm}catch(e){}
  try{if(ce.settings&&+ce.settings.roundMaxMm>0)return+ce.settings.roundMaxMm}catch(e){}
  return 315;
}
function isBranchOpt(opt){
  if(!opt)return false;
  if(opt.branch)return true;
  var d=opt.duty||opt._duty||"";
  return d==="terminal"||d==="branch"||d==="flex";
}
function sizeRound(Q,L,lockD,list){
  if(lockD>0){
    let h=sizeHydRound(Q,lockD,L.k);
    let over=Q>0&&(h.v>L.vmax+1e-6||h.R>L.rmax+1e-6);
    return Object.assign(h,{capped:false,by:"pinned",pinned:true,over:over});
  }
  if(!list||!list.length)list=DN_SERIES;
  let vel=null,best=null,last=null;
  for(let mm of list){
    let h=sizeHydRound(Q,mm/1000,L.k);
    last=h;
    if(!vel&&h.v<=L.vmax+1e-6)vel=h;
    if(h.v<=L.vmax+1e-6&&h.R<=L.rmax+1e-6){best=h;break}
  }
  if(best){
    let by=vel&&best.d>vel.d+1e-6?"friction":"velocity";
    return Object.assign(best,{capped:false,by:by,pinned:false,over:false});
  }
  let over=!!last&&Q>0&&(last.v>L.vmax+1e-6||last.R>L.rmax+1e-6);
  return Object.assign(last||sizeHydRound(0,.1,L.k),{capped:true,by:last&&last.v>L.vmax+1e-6?"velocity":"friction",pinned:false,over:over});
}
function sizeRect(Q,L){
  let step=L.step>0?L.step:.05;
  let lo=Math.max(step,Math.min(L.minW,L.maxW,L.maxH));
  let i0=Math.max(1,Math.round(lo/step));
  let iW=Math.max(i0,Math.round(L.maxW/step));
  let iH=Math.max(i0,Math.round(L.maxH/step));
  let best=null,vel=null,largest=null;
  function better(a,b){
    if(!b)return true;
    if(a.area<b.area-1e-6)return true;
    if(b.area<a.area-1e-6)return false;
    let aspect=function(x){let s=Math.min(x.w,x.h);return s>0?Math.max(x.w,x.h)/s:99};
    let da=aspect(a),db=aspect(b);
    if(da<db-1e-6)return true;
    if(db<da-1e-6)return false;
    if(a.w+1e-9>=a.h&&b.h>b.w+1e-9)return true;
    return false;
  }
  function consider(iw,ih){
    let w=+(iw*step).toFixed(4),h=+(ih*step).toFixed(4);
    let big=Math.max(w,h),small=Math.min(w,h);
    if(!(small>0)||big/small>L.aspect+1e-6)return;
    let hyd=sizeHyd(Q,w,h,L.k),area=w*h;
    let row=Object.assign({},hyd,{area:area});
    if(!largest||area>largest.area+1e-9)largest=row;
    if(hyd.v<=L.vmax+1e-6&&better(row,vel))vel=row;
    if(hyd.v<=L.vmax+1e-6&&hyd.R<=L.rmax+1e-6&&better(row,best))best=row;
  }
  let sMax=Math.min(iW,iH);
  for(let is=i0;is<=sMax;is++){
    if(best&&(is*step)*(is*step)>best.area+1e-6)break;
    let bMax=Math.min(Math.floor(is*L.aspect+1e-6),Math.max(iW,iH));
    for(let ib=is;ib<=bMax;ib++){
      if(ib<=iW&&is<=iH)consider(ib,is);
      if(ib!==is&&is<=iW&&ib<=iH)consider(is,ib);
    }
  }
  if(best){
    let by=vel&&best.area>vel.area+1e-4?"friction":"velocity";
    return Object.assign(best,{capped:false,by:by,pinned:false,over:false});
  }
  let fall=largest||sizeHyd(0,lo,lo,L.k);
  let over=Q>0&&(fall.v>L.vmax+1e-6||fall.R>L.rmax+1e-6);
  let by=fall.v>L.vmax+1e-6?"velocity":"friction";
  return Object.assign(fall,{capped:true,by:by,pinned:false,over:over});
}
function sizeSectionRaw(Q,opt){
  opt=opt||{};
  Q=+Q||0;
  let L=sizeLimits(opt);
  if(opt.flat){
    if(opt.maxH>0)L.maxH=Math.min(L.maxH,+opt.maxH);
    if(opt.aspect>0)L.aspect=+opt.aspect;
    L.shape="rect";
  }
  let lockD=opt.lockD>0?+opt.lockD:(opt.dMm>0?opt.dMm/1000:0);
  let lockW=opt.lockW>0?+opt.lockW:(opt.wMm>0?opt.wMm/1000:0);
  let lockH=opt.lockH>0?+opt.lockH:(opt.hMm>0?opt.hMm/1000:0);
  if(lockD>0||(L.shape==="round"&&lockW>0&&!(lockH>0))){
    return sizeRound(Q,L,lockD||lockW,DN_SERIES);
  }
  if(lockW>0&&lockH>0){
    let h=sizeHyd(Q,lockW,lockH,L.k);
    let over=Q>0&&(h.v>L.vmax+1e-6||h.R>L.rmax+1e-6);
    h.shape="rect";
    return Object.assign(h,{capped:false,by:"pinned",pinned:true,over:over});
  }
  if(!(Q>0)){
    let h=sizeHydRound(0,.1,L.k);
    return Object.assign(h,{capped:false,by:"velocity",pinned:false,over:false});
  }
  if(L.shape==="rect"||opt.flat){
    if(!(opt.aspect>0)&&!opt.flat)L.aspect=2;
    return sizeRect(Q,L);
  }
  if(L.shape==="round"||isBranchOpt(opt))return sizeRound(Q,L,0,DN_SERIES);
  let series=DN_SERIES.filter(function(mm){return mm<=roundMaxOf(opt)+0.1});
  if(!series.length)series=[100];
  let round=sizeRound(Q,L,0,series);
  if(round&&!round.over&&!round.capped)return round;
  L.aspect=opt.aspect>0?+opt.aspect:2;
  L.shape="rect";
  return sizeRect(Q,L);
}
function sizeSection(Q,opt){
  opt=opt||{};
  var rm=0;
  try{rm=roundMaxOf(opt)}catch(e){rm=315}
  // P51: the effective limits (project vmax / rmax cap the duty velocity) are part of the key: lowering the
  // project max velocity used to return the cached old section, so no free duct changed size
  var LL=sizeLimits(opt);
  var key=[LL.vmax,LL.rmax,LL.step,LL.maxW,LL.k,Math.round(+Q||0),rm,opt.flat?1:0,opt.branch?1:0,opt.duty||"",opt._duty||"",opt.shape||"",opt.aspect||"",opt.vmax||"",opt.rmax||"",opt.maxW||"",opt.step||"",opt.k!=null?opt.k:"",opt.lockD||opt.dMm||0,opt.lockW||opt.wMm||0,opt.lockH||opt.hMm||0,opt.maxH||0].join("|");
  var cache=sizeSection._c||(sizeSection._c=new Map());
  if(cache.has(key)){
    var hit=cache.get(key);
    return Object.assign({},hit);
  }
  var s=sizeSectionRaw(Q,opt);
  if(cache.size>4000)cache.clear();
  cache.set(key,s);
  return Object.assign({},s);
}
window.sizeSection=sizeSection;
function sizeLabel(s){
  s=s||{};
  var dim=s.shape==="round"?"\u00D8"+Math.round((s.d||s.w||0)*1000):Math.round((s.w||0)*1000)+"\u00D7"+Math.round((s.h||0)*1000);
  var bits=[];
  if(s.by)bits.push(s.by);
  if(s.v>0){
    bits.push((typeof $==="function"?$(s.v,1):(+s.v).toFixed(1))+" m/s");
    bits.push((typeof $==="function"?$(s.R,2):(+s.R).toFixed(2))+" Pa/m");
  }
  if(s.over)bits.push("over limit");
  return bits.length?dim+" \u00B7 "+bits.join(" \u00B7 "):dim;
}
function sizeAware(Q,opt){
  opt=opt||{};
  Q=+Q||0;
  var cap=opt.archH>0?+opt.archH:(opt.maxH>0?+opt.maxH:0);
  var base={};
  for(var k in opt){
    if(k==="maxH"||k==="archH"||k==="ductH"||k==="flat")continue;
    base[k]=opt[k];
  }
  var free=sizeSection(Q,base);
  if(!(cap>0)||!(Q>0)||free.pinned)return free;
  var need=free.shape==="round"?(free.d||free.h||0):(free.h||0);
  if(need<=cap+1e-6)return free;
  var flat=sizeSection(Q,Object.assign({},base,{flat:1,maxH:cap,aspect:4,shape:"rect"}));
  free.capMm=Math.round(cap*1000);
  free.over=true;free.capped=true;
  if(flat&&!flat.over&&(flat.h||0)<=cap+1e-6){
    var dim=Math.round((flat.w||0)*1000)+"\u00D7"+Math.round((flat.h||0)*1000);
    free.proposal={n:1,w:flat.w,h:flat.h,text:"flat "+dim+" mm fits the "+free.capMm+" mm void (up to 4:1)"};
    return free;
  }
  var half=sizeSection(Q/2,Object.assign({},base,{flat:1,maxH:cap,aspect:4,shape:"rect"}));
  var dim2=Math.round((half.w||0)*1000)+"\u00D7"+Math.round((half.h||0)*1000);
  free.proposal={n:2,Q:Q/2,w:half.w,h:half.h,text:half.over?("4:1 still does not fit the "+free.capMm+" mm void; two ducts of half the flow also exceed it"):("4:1 does not fit the "+free.capMm+" mm void; two parallel "+dim2+" mm")};
  return free;
}
window.sizeAware=sizeAware;
gd=function(Q,e){
  e=e||{};
  var opt={vmax:e.vmax,rmax:e.rmax,maxW:e.maxW,step:e.step,k:e.k,shape:e.shape,aspect:e.aspect,duty:e.duty||e._duty,branch:e.branch,_duty:e._duty,roundMaxMm:e.roundMaxMm};
  if(e.archH>0)opt.archH=+e.archH;
  else if(e.maxH>0)opt.archH=+e.maxH;
  return sizeAware(Q,opt);
};
Jf=function(Q,e){return sizeAware(Q,e||{})};
kC=function(Q,seg,n){
  seg=seg||{};n=n||{};
  var pin=!!(seg.sizeLock||seg.locked||seg.pinned);
  if(pin&&(seg.dMm>0||(seg.shape==="round"&&seg.wMm>0&&!(seg.hMm>0))))return sizeSection(Q,{vmax:n.vmax,rmax:n.rmax,k:n.k,shape:"round",lockD:(seg.dMm||seg.wMm)/1000});
  if(pin&&seg.shape==="round"&&seg.wMm>0)return sizeSection(Q,{vmax:n.vmax,rmax:n.rmax,k:n.k,shape:"round",lockD:seg.wMm/1000});
  if(pin&&seg.wMm>0&&seg.hMm>0)return sizeSection(Q,{vmax:n.vmax,rmax:n.rmax,k:n.k,shape:"rect",lockW:seg.wMm/1000,lockH:seg.hMm/1000});
  return gd(Q,n);
};
function archCap(st){
  var cap=0;
  function take(mm){if(!(mm>0))return;var m=+mm/1000;cap=cap>0?Math.min(cap,m):m}
  try{
    var list=typeof Hn==="function"?Hn():[];
    for(var i=0;i<list.length;i++){
      var c=list[i];
      if(!c||c.kind!=="maxDuctHeight"||!(c.maxHeightMm>0))continue;
      if(st&&typeof Au==="function"&&!Au(c,st))continue;
      var sel=c.selector||null;
      if(sel&&(sel.use||sel.name||sel.nameContains||sel.room||(sel.rooms&&sel.rooms.length)))continue;
      take(c.maxHeightMm);
    }
  }catch(e){}
  try{
    var zones=(z().zones&&z().zones[st])||[];
    for(var i=0;i<zones.length;i++){
      var zn=zones[i];
      if(!zn)continue;
      if(zn.maxVoidMm>0)take(zn.maxVoidMm);
      if(zn.maxDuctHeightMm>0)take(zn.maxDuctHeightMm);
    }
  }catch(e){}
  return cap>0?cap:0;
}
window.archCap=archCap;
Oa=function(Q,vmax,headroom,round,wMm,hMm,storey){
  var opt={vmax:vmax};
  if(round)opt.shape="round";
  var st=storey||window.__oaStorey||(typeof G!=="undefined"?G:null);
  var cap=0;
  try{if(st)cap=archCap(st)}catch(e){cap=0}
  if(cap>0)opt.archH=cap;
  var s=sizeAware(Math.max(+Q||0,0),opt);
  return {w:s.w,h:s.h,d:s.d,round:s.shape==="round",label:sizeLabel(s),by:s.by,v:s.v,R:s.R,over:!!s.over,pinned:false,proposal:s.proposal||null,Q:+Q||0,capMm:s.capMm||0};
};
function riserTermQ(n,roomById,rq,counts,spec){
  if(n.flowOverride>0)return n.flowOverride;
  var room=n.roomId&&roomById[n.roomId];
  var V=null;
  try{if(rq&&room)V=rq(room,n.sys)}catch(e){V=null}
  var c=counts[(n.roomId||"")+"|"+(n.sys||"")]||1;
  var area=room&&room.area>0?+room.area:(n.area>0?+n.area:0);
  if(V!=null&&V>0)return Math.round(V/c);
  if(area>0)return Math.round(area*spec/c);
  return 100;
}
window.riserLocalQ=function(st,riserId){
  var ck=st+"|"+riserId;
  var cache=window.__riserQCache;
  if(cache&&cache.has(ck))return cache.get(ck);
  var q=riserLocalQRaw(st,riserId);
  if(cache)cache.set(ck,q);
  return q;
};
function riserLocalQRaw(st,riserId){
  try{
    var bag=ce.storeys&&ce.storeys[st];
    if(!bag||!riserId)return 0;
    var nodes=bag.nodes||{},segs=bag.segs||{};
    var riserSys=null;
    try{var rr=ce.risers&&ce.risers[riserId];if(rr)riserSys=rr.sys||null}catch(e){}
    var riserNodes=[];
    for(var id in nodes){
      var n=nodes[id];
      if(!n||n.kind!=="riser"||!n.riserId)continue;
      var rs=n.sys||null;
      try{var r0=ce.risers&&ce.risers[n.riserId];if(r0&&r0.sys)rs=r0.sys}catch(e){}
      if(riserSys&&rs&&rs!==riserSys)continue;
      riserNodes.push({id:id,riserId:n.riserId});
    }
    if(!riserNodes.some(function(r){return r.riserId===riserId}))return 0;
    var adj={};
    for(var id in nodes)adj[id]=[];
    for(var sid in segs){var sg=segs[sid];if(!sg||!adj[sg.a]||!adj[sg.b])continue;adj[sg.a].push(sg.b);adj[sg.b].push(sg.a)}
    var rooms=[];
    try{var rec=$e[st];rooms=(rec&&rec.data&&rec.data.rooms)||[]}catch(e){rooms=[]}
    var roomById={},roomByNo={};
    for(var i=0;i<rooms.length;i++){
      var rm=rooms[i];
      if(!rm)continue;
      if(rm.id!=null)roomById[String(rm.id)]=rm;
      if(rm.no!=null)roomByNo[String(rm.no)]=rm;
    }
    function roomOf(n){
      if(!n)return null;
      var id=n.roomId!=null?String(n.roomId):"",no=n.roomNo!=null?String(n.roomNo):"";
      if(id&&roomById[id])return roomById[id];
      if(id&&roomByNo[id])return roomByNo[id];
      if(no&&roomByNo[no])return roomByNo[no];
      if(no&&roomById[no])return roomById[no];
      return null;
    }
    var spec=0;
    try{if(ce.settings&&ce.settings.specFlow>0)spec=+ce.settings.specFlow}catch(e){}
    var rq=null;
    try{if(typeof z_==="function")rq=z_(st)}catch(e){rq=null}
    var owner={},dist={},q=[];
    var seeds=riserNodes.slice().sort(function(a,b){return String(a.riserId)<String(b.riserId)?-1:String(a.riserId)>String(b.riserId)?1:0});
    for(var si=0;si<seeds.length;si++){
      var s=seeds[si];
      if(dist[s.id]!=null)continue;
      dist[s.id]=0;owner[s.id]=s.riserId;q.push(s.id);
    }
    for(var qi=0;qi<q.length;qi++){
      var cid=q[qi],nb=adj[cid]||[];
      for(var j=0;j<nb.length;j++){
        var o=nb[j];
        if(dist[o]!=null)continue;
        dist[o]=dist[cid]+1;owner[o]=owner[cid];q.push(o);
      }
    }
    var groups={};
    for(var id in nodes){
      var n=nodes[id];
      if(!n||n.kind!=="terminal"||owner[id]==null)continue;
      if(riserSys&&n.sys&&n.sys!==riserSys)continue;
      var rm=roomOf(n);
      var key=rm&&rm.id!=null?String(rm.id):(n.roomId!=null?String(n.roomId):(n.roomNo!=null?String(n.roomNo):id));
      var g=groups[key];
      if(!g)groups[key]=g={room:rm,terms:[]};
      g.terms.push({hop:dist[id],rid:owner[id],over:n.flowOverride>0?+n.flowOverride:0});
    }
    var sum=0;
    for(var key in groups){
      var g=groups[key],bestHop=1e9,bestRid=null;
      for(var ti=0;ti<g.terms.length;ti++){
        var t=g.terms[ti];
        if(t.hop<bestHop||(t.hop===bestHop&&String(t.rid)<String(bestRid))){bestHop=t.hop;bestRid=t.rid}
      }
      if(bestRid!==riserId)continue;
      var overs=0,nOver=0;
      for(var ti=0;ti<g.terms.length;ti++){var t=g.terms[ti];if(t.rid===riserId&&t.over>0){overs+=t.over;nOver++}}
      if(nOver){sum+=overs;continue}
      var V=null;
      try{if(rq&&g.room)V=rq(g.room,riserSys||"SUP")}catch(e){V=null}
      var area=g.room&&g.room.area>0?+g.room.area:0;
      if(V!=null&&V>0)sum+=V;
      else if(area>0)sum+=area*spec;
      else sum+=100;
    }
    return Math.round(sum);
  }catch(e){return 0}
};
function trunkGraphQ(t){
  if(!t||!t.shaftId||!ce||!ce.risers)return null;
  if(t.kind!=="ahu-shaft"&&t.kind!=="storey-main"&&t.kind!=="link")return null;
  var sup=0,eta=0,any=false;
  for(var id in ce.risers){
    var r=ce.risers[id];
    if(!r||r.shaftId!==t.shaftId)continue;
    any=true;
    var q=0;
    if(t.kind==="ahu-shaft"){
      var home=null;
      try{
        var ahu=(typeof z==="function"?z().ahus:[]).find(function(a){return a.id===t.ahuId});
        if(!ahu&&t.shaftId){
          var sh=(z().shafts||[]).find(function(s){return s.id===t.shaftId});
          if(sh&&sh.ahuId)ahu=(z().ahus||[]).find(function(a){return a.id===sh.ahuId});
        }
        home=ahu&&ahu.storey;
      }catch(e){}
      if(home&&t.storey===home){for(var st in ce.storeys)q+=riserLocalQ(st,id)}
      else q=riserLocalQ(t.storey,id);
    }
    else q=riserLocalQ(t.storey,id);
    if(r.sys==="ETA"||r.sys==="EHA")eta+=q;else sup+=q;
  }
  if(!any)return null;
  return {qSup:Math.round(sup),qEta:Math.round(eta)};
}
window.segFlowQ=function(seg,graphQ,nodes){
  graphQ=+graphQ||0;
  if(!seg)return graphQ;
  var extra=0;
  try{
    var trunks=(typeof z==="function"?z().trunks:[])||[];
    var tr=null;
    if(seg.routeId){
      for(var i=0;i<trunks.length;i++)if(trunks[i]&&trunks[i].id===seg.routeId){tr=trunks[i];break}
    }
    if(tr&&(tr.kind==="ahu-shaft"||tr.level==="main")){
      var g=trunkGraphQ(tr);
      if(g){
        var sys=tr.sys;
        if(!sys&&nodes){var na=nodes[seg.a];sys=na&&na.sys}
        sys=sys||"SUP";
        var q=(sys==="ETA"||sys==="EHA")?g.qEta:g.qSup;
        if(q>extra)extra=q;
      }
    }else if(nodes){
      var a=nodes[seg.a],b=nodes[seg.b];
      var src=a&&a.kind==="source"&&a.ahuId?a:(b&&b.kind==="source"&&b.ahuId?b:null);
      var ris=a&&a.kind==="riser"?a:(b&&b.kind==="riser"?b:null);
      if(src&&ris&&ce.risers&&ce.risers[ris.riserId]){
        var far=Math.hypot((src.x||0)-(ris.x||0),(src.y||0)-(ris.y||0))>1.2;
        var home2=null,here=null;
        try{
          var ahu2=(typeof z==="function"?z().ahus:[]).find(function(a){return a.id===src.ahuId});
          home2=ahu2&&ahu2.storey;
        }catch(e2){}
        for(var stn in ce.storeys){if(ce.storeys[stn]&&ce.storeys[stn].nodes===nodes){here=stn;break}}
        var q2=0;
        if(far&&home2&&here===home2){for(var st2 in ce.storeys)q2+=riserLocalQ(st2,ris.riserId)}
        else if(here)q2=riserLocalQ(here,ris.riserId);
        if(q2>extra)extra=Math.round(q2);
      }
    }
  }catch(e){}
  return extra>graphQ?extra:graphQ;
};
H3=(function(orig){return function(t){
  var base={qSup:0,qEta:0};
  try{base=orig(t)||base}catch(e){}
  var g=null;
  try{g=trunkGraphQ(t)}catch(e){g=null}
  if(!g)return base;
  return {qSup:g.qSup>0?g.qSup:+base.qSup||0,qEta:g.qEta>0?g.qEta:+base.qEta||0};
}})(H3);
function shaftProposal(sh,reqM2){
  if(!sh||!(reqM2>0))return null;
  let area=+sh.areaM2||0,poly=sh.outline||[];
  if(!(area>0)||poly.length<3)return null;
  let fill=.7;
  try{let f=na(null,"CLR-005","max_fill_ratio");if(f>0&&f<=1)fill=+f}catch(e){}
  let scale=Math.sqrt((reqM2/fill)/area);
  if(!(scale>1.001))return null;
  if(scale>4)scale=4;
  let cx=0,cy=0;
  for(let p of poly){cx+=+p[0];cy+=+p[1]}
  cx/=poly.length;cy/=poly.length;
  let outline=poly.map(p=>[+(cx+(+p[0]-cx)*scale).toFixed(3),+(cy+(+p[1]-cy)*scale).toFixed(3)]);
  let xs=outline.map(p=>p[0]),ys=outline.map(p=>p[1]);
  let w=Math.max.apply(null,xs)-Math.min.apply(null,xs),h=Math.max.apply(null,ys)-Math.min.apply(null,ys);
  return{scale:+scale.toFixed(3),outline:outline,wMm:Math.round(w*1000),hMm:Math.round(h*1000),reqM2:reqM2,fill:fill};
}
window.shaftProposal=shaftProposal;
window.shaftGrow=function(id){
  let sh=null;
  try{sh=(z().shafts||[]).find(s=>s.id===id)}catch(e){sh=null}
  if(!sh)return;
  let info=typeof gi!="undefined"&&gi?gi[id]:null;
  let prop=info&&info.prop;
  if(!prop||!prop.outline){try{me("No larger shaft proposed")}catch(e){}return}
  Ne(function(){
    sh.outline=prop.outline.map(p=>[+p[0],+p[1]]);
    let area=0;
    try{area=Ai(sh.outline)}catch(e){area=0}
    if(area>0)sh.areaM2=+area.toFixed(3);
    let scale=prop.scale||1,by=sh.byStorey||{};
    for(let st in by){
      let b=by[st];
      if(!b||!b.outline||b.outline.length<3)continue;
      let cx=0,cy=0;
      for(let p of b.outline){cx+=+p[0];cy+=+p[1]}
      cx/=b.outline.length;cy/=b.outline.length;
      b.outline=b.outline.map(p=>[+(cx+(+p[0]-cx)*scale).toFixed(3),+(cy+(+p[1]-cy)*scale).toFixed(3)]);
      try{b.area=+Ai(b.outline).toFixed(3)}catch(e){}
    }
  });
  try{me((sh.name||id)+" enlarged to "+prop.wMm+"\u00D7"+prop.hMm+" mm")}catch(e){}
};
function sizeRiserPiece(riser,Q,settings){
  var prevRho=window.__rhoCur;
  try{if(window.JarvisPhys)window.__rhoCur=JarvisPhys.rhoFor(settings||(ce&&ce.settings),riser&&riser.sys)}catch(e){}
  try{return sizeRiserPiece0(riser,Q,settings)}finally{window.__rhoCur=prevRho}
}
function sizeRiserPiece0(riser,Q,settings){
  settings=settings||(ce&&ce.settings)||{};
  var pin=!!(riser&&(riser.sizeLock||riser.locked||riser.pinned));
  if(pin&&(riser.dMm>0||(riser.shape==="round"&&riser.wMm>0&&!(riser.hMm>0))))return sizeSection(Q,{vmax:settings.vmax,rmax:settings.rmax,k:settings.k,shape:"round",lockD:(riser.dMm||riser.wMm)/1000});
  if(pin&&riser.wMm>0&&riser.hMm>0)return sizeSection(Q,{vmax:settings.vmax,rmax:settings.rmax,k:settings.k,shape:"rect",lockW:riser.wMm/1000,lockH:riser.hMm/1000});
  let vmax=settings.vmax>0?+settings.vmax:5;
  try{if(window.__kcVelFor)vmax=Math.min(+__kcVelFor("main")||vmax,settings.vmax>0?+settings.vmax:5)}catch(e){}
  var sized=sizeSection(Q,{vmax:vmax,rmax:settings.rmax,k:settings.k,maxW:settings.maxW,step:settings.step,shape:riser&&riser.shape});
  if(!pin&&riser&&riser.section&&riser.section.w>0&&Math.abs((+riser.section.Q||0)-(+Q||0))<1){
    var sec=riser.section;
    if(Math.abs((sec.w||0)-(sized.w||0))<0.02&&Math.abs((sec.h||0)-(sized.h||0))<0.02&&(sec.shape||"")==(sized.shape||""))return Object.assign({},sec,{R:sized.R,v:sized.v,by:sized.by});
  }
  if(!pin&&riser&&sized&&Q>1){
    var gen=window.__riserSecGen||0;
    if(riser.__secGen!==gen){riser.__secGen=gen;riser.__secBest=0}
    if(Q+0.5>=(riser.__secBest||0)){
      riser.__secBest=Q;
      riser.section={w:sized.w,h:sized.h,d:sized.d||sized.w,shape:sized.shape,R:sized.R,v:sized.v,by:sized.by,Q:+Q||0,label:sized.label||""};
    }
  }
  return sized;
}
window.sizeRiserPiece=sizeRiserPiece;
function zetaAreas(a,b){
  let a1=(a&&a.w||0)*(a&&a.h||0),a2=(b&&b.w||0)*(b&&b.h||0);
  if(!(a1>0)||!(a2>0))return 0;
  let st=(ce&&ce.settings)||{};
  let zT=st.zetaTrans!=null?+st.zetaTrans:.1;
  let ratio=Math.max(a1,a2)/Math.min(a1,a2);
  let shapeChange=a&&b&&a.shape&&b.shape&&a.shape!==b.shape;
  return ratio>1.2||shapeChange?zT:0;
}
function zetaStep(sized,segId,parentOf,nodeId){
  if(!sized||!parentOf)return 0;
  let pid=parentOf[nodeId];
  if(!pid||!sized[segId]||!sized[pid])return 0;
  return zetaAreas(sized[segId],sized[pid]);
}
window.zetaStep=zetaStep;
function zetaTeeOf(parentOf,sized,segId,nodeId,nodes,segs){
  let st=(ce&&ce.settings)||{};
  let zS=st.zetaStraight!=null?+st.zetaStraight:.15;
  let zB=st.zetaBranch!=null?+st.zetaBranch:(st.zetaTee!=null?+st.zetaTee:.6);
  let z=zB;
  let seg=segs&&segs[segId],pid=parentOf&&parentOf[nodeId],up=pid&&segs&&segs[pid];
  if(seg&&up&&nodes&&nodes[nodeId]){
    let other=function(sg,nid){return sg.a===nid?sg.b:sg.a};
    let downN=nodes[other(seg,nodeId)],upN=nodes[other(up,nodeId)],here=nodes[nodeId];
    if(downN&&upN){
      let ax=downN.x-here.x,ay=downN.y-here.y,bx=upN.x-here.x,by=upN.y-here.y;
      let al=Math.hypot(ax,ay)||1,bl=Math.hypot(bx,by)||1;
      let dot=(ax*bx+ay*by)/(al*bl);
      let ang=Math.acos(Math.max(-1,Math.min(1,dot)));
      if(ang>2.6)z=zS;
    }
  }
  z+=zetaAreas(sized&&sized[segId],pid&&sized&&sized[pid]);
  return z;
}
window.zetaTeeOf=zetaTeeOf;
fy=(function(orig){return function(t,e,n){
  let info=orig(t,e,n);
  try{
    for(let id in info){
      let sh=(e.shafts||[]).find(s=>s.id===id);
      if(!sh)continue;
      let row=info[id];
      let pick=function(sys,Q){
        let best=null;
        for(let rid in (ce.risers||{})){
          let r=ce.risers[rid];
          if(!r||r.shaftId!==id||r.sys!==sys)continue;
          let pinned=r.dMm>0||(r.wMm>0&&r.hMm>0);
          let qUse=Q;
          if(!pinned&&typeof sn!="undefined"&&sn&&sn.risers&&sn.risers[rid]&&sn.risers[rid].pieces){
            let bestQ=0;
            for(let p of sn.risers[rid].pieces){if(p&&p.Q>bestQ)bestQ=p.Q}
            if(bestQ>1)qUse=bestQ;
          }
          let sized=sizeRiserPiece(r,qUse,n);
          if(sized&&(!best||sized.w*sized.h>best.w*best.h))best=sized;
        }
        return best;
      };
      let ps=pick("SUP",row.qSup),pe=pick("ETA",row.qEta);
      if(ps)row.rSup=ps;
      if(pe)row.rEta=pe;
      let y=(row.rSup?row.rSup.w*row.rSup.h:0)+(row.rEta?row.rEta.w*row.rEta.h:0);
      row.reqM2=y;
      row.util=sh.areaM2>0?y/sh.areaM2:Infinity;
      row.prop=row.util>1?shaftProposal(sh,y):null;
    }
  }catch(err){}
  return info;
}})(fy);
function shaftFindings(){
  let out=[];
  if(typeof gi=="undefined"||!gi)return out;
  let shafts=[];
  try{shafts=z().shafts||[]}catch(e){shafts=[]}
  for(let id in gi){
    let row=gi[id];
    if(!row||!(row.util>1))continue;
    let sh=shafts.find(s=>s.id===id),prop=row.prop,name=(sh&&sh.name)||id;
    let msg=name+" is too small for its risers";
    if(prop)msg+=", proposed "+prop.wMm+"\u00D7"+prop.hMm+" mm";
    let items=[];
    if(prop)items.push({text:"Enlarge shaft to "+prop.wMm+"\u00D7"+prop.hMm+" mm",grow:id,x:sh&&sh.x,y:sh&&sh.y});
    out.push({lvl:"warn",msg:msg,grow:id,items:items});
  }
  try{
    let e=ce.settings||{};
    if(typeof sn!="undefined"&&sn&&sn.risers){
      for(let id in sn.risers){
        let pcs=(sn.risers[id].pieces||[]).filter(p=>p.pinned&&(p.over||p.v>(e.vmax||5)+1e-6||p.R>(e.rmax||2)+1e-6));
        if(!pcs.length)continue;
        let name=(ce.risers[id]&&ce.risers[id].name)||id;
        out.push({lvl:"warn",msg:name+" keeps a pinned riser size that breaks "+(e.vmax||5)+" m/s or "+(e.rmax||2)+" Pa/m.",items:pcs.map(p=>({text:Math.round(p.w*1000)+"\u00D7"+Math.round(p.h*1000)+" mm \u00B7 "+(p.v||0).toFixed(1)+" m/s"}))});
      }
    }
  }catch(e){}
  return out;
}
window.shaftFindings=shaftFindings;
xI=(function(orig){return function(){
  let t=orig();
  try{
    let e=ce.settings||{},vmax=e.vmax||5,rmax=e.rmax||2,pinned=[],overs=[];
    let segs=(typeof mt!="undefined"&&mt&&mt.segs)||{};
    for(let id in segs){
      let p=segs[id];
      if(!p||!(p.Q>0))continue;
      let xy={x:0,y:0};
      try{xy=Fo(id)}catch(err){}
      let dim=p.shape==="round"?"\u00D8"+Math.round((p.d||p.w)*1000):Math.round(p.w*1000)+"\u00D7"+Math.round(p.h*1000);
      if(p.pinned&&(p.over||p.v>vmax+1e-6||p.R>rmax+1e-6))pinned.push({text:dim+" pinned \u00B7 "+$(p.v,1)+" m/s \u00B7 "+$(p.R,2)+" Pa/m",x:xy.x,y:xy.y,sel:id});
      else if(p.over&&!p.pinned){
        let fix=p.proposal&&p.proposal.text?p.proposal.text:"flatter duct up to 4:1, or two parallel ducts";
        overs.push({text:dim+" mm \u00B7 "+$(p.Q)+" m\u00B3/h \u00B7 "+$(p.v,1)+" m/s \u00B7 "+$(p.R,2)+" Pa/m. "+fix,x:xy.x,y:xy.y,sel:id});
      }
    }
    try{
      let trunks=(z().trunks||[]).filter(function(tr){return tr&&tr.storey===G&&tr.status!=="ignored"});
      for(let i=0;i<trunks.length;i++){
        let flows=[];
        try{flows=oo(trunks[i])||[]}catch(err){flows=[]}
        for(let j=0;j<flows.length;j++){
          let s=flows[j];
          if(!s||!(s.Q>0)||!s.over)continue;
          let fix=s.proposal&&s.proposal.text?s.proposal.text:"two parallel ducts";
          let pt=trunks[i].pts&&trunks[i].pts[0];
          overs.push({text:(s.label||"trunk")+" \u00B7 "+$(s.Q)+" m\u00B3/h. Not saved undersized. "+fix,x:pt?pt[0]:0,y:pt?pt[1]:0});
        }
      }
    }catch(err){}
    if(pinned.length)t.push({lvl:"warn",msg:pinned.length+" pinned duct(s) on "+G+" break "+vmax+" m/s or "+rmax+" Pa/m. Size kept.",items:pinned});
    if(overs.length)t.push({lvl:"warn",msg:overs.length+" duct(s) on "+G+" do not fit the architect void. Sized for the flow; a flatter duct or two parallel ducts is proposed.",items:overs});
  }catch(err){}
  return t;
}})(xI);
