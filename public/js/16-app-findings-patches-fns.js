function bulkRateDefaults(){
  var spec=null;
  try{spec=+z().airQuantities.rules.officeSpecific}catch(e){}
  return{area:"",ach:"",person:"",fixed:""};
}
function p05eStepKey(){
  try{
    var k=z().stepKey;
    if(k)return k;
    if(window.__proj&&__proj.keyFromNum)return __proj.keyFromNum(tn())||"";
  }catch(e){}
  return"";
}
function p05eRoutingStep(){
  var k=p05eStepKey();
  return k==="routing"||k==="sizing-checks"||k==="coordination";
}
function roomQuiet(st,room){
  if(!room)return false;
  var c;try{c=z()}catch(e){return false}
  var key;try{key=dt(st,room)}catch(e){key=st+"|"+(room.no||room.id||"")}
  var aq=c.airQuantities||{},spec=aq.roomSpecs&&aq.roomSpecs[key],ov=aq.overrides&&aq.overrides[key];
  if(ov&&((ov.qSup!=null&&+ov.qSup>0)||(ov.qEta!=null&&+ov.qEta>0)))return false;
  if(spec&&spec.sys==="none")return true;
  var rules=c.rules||{},rm=rules.roomMethod&&rules.roomMethod[key];
  if(rm&&rm.m==="none")return true;
  try{var cat=typeof dc==="function"?dc(st,room,c):null;if(cat&&cat.mid==="none")return true}catch(e){}
  return false;
}
function ductFinish(world){
  if(!Jt)return;
  if(world&&isFinite(world.x)&&isFinite(world.y)){try{Fw(world)}catch(err){}}
  var end=$y&&$y.phase==="end"?$y:null,segId=null,nodeId=Jt.lastNode||null,wrote=false;
  if(end&&Jt.last&&Math.hypot(end.end.x-Jt.last.x,end.end.y-Jt.last.y)>=.2){
    var snap=end;
    Ne(function(){
      var s=Jt.lastNode||I_(Jt.start),i=snap.corner?mr("joint",snap.corner.x,snap.corner.y):null,r=I_(snap.endTg),seg=null,nodes=Q().nodes;
      if(i){Lr(s,i);seg=Lr(i,r)}else seg=Lr(s,r);
      if(s&&nodes[s]&&!nodes[s].gewerk)nodes[s].gewerk="ventilation";
      if(i&&nodes[i]&&!nodes[i].gewerk)nodes[i].gewerk="ventilation";
      if(r&&nodes[r]&&!nodes[r].gewerk)nodes[r].gewerk="ventilation";
      if(seg&&Q().segs[seg]&&!Q().segs[seg].gewerk)Q().segs[seg].gewerk="ventilation";
      segId=seg;nodeId=r;Jt.lastNode=r;
      if(nodes[r])Jt.last={x:nodes[r].x,y:nodes[r].y};
    });
    wrote=true;
  }
  Na();
  try{if(segId&&Q().segs[segId])ve={type:"seg",id:segId};else if(nodeId&&Q().nodes[nodeId])ve={type:"node",id:nodeId}}catch(err){}
  window.__needDraw=1;
  try{Be()}catch(err){}
  if(wrote)try{me("Duct saved")}catch(err){}
}
function trunkFinish(world){
  if(!pt)return;
  var last=pt.pts.length?{x:+pt.pts[pt.pts.length-1][0],y:+pt.pts[pt.pts.length-1][1]}:null,snap=null;
  if(world&&isFinite(world.x)&&isFinite(world.y)){try{snap=Is(world,"trunk",last)}catch(err){}if(!snap)snap=world}
  else if(typeof II!=="undefined"&&II&&isFinite(II.x))snap=II;
  if(snap&&isFinite(+snap.x)&&isFinite(+snap.y)){
    var x=+snap.x,y=+snap.y;
    if(!last||Math.hypot(x-last.x,y-last.y)>=.2){
      pt.pts.push([+x.toFixed(2),+y.toFixed(2)]);
      if(snap.shaft)pt.shaftId=pt.shaftId||snap.shaft.id;
      if(snap.ahu)pt.ahuId=pt.ahuId||snap.ahu.id;
      if(snap.sys&&!pt.sys)pt.sys=snap.sys;
    }
  }
  var n0=0;try{n0=z().trunks.length}catch(err){}
  $o();
  try{
    var trunks=z().trunks;
    if(trunks.length>n0){
      var tr=trunks[trunks.length-1];
      if(tr&&!tr.gewerk)tr.gewerk="ventilation";
      ve={type:"trunk",id:tr.id};
      window.__needDraw=1;Be();
    }
  }catch(err){}
}
function p05eSyncAliases(){
  try{
    var c=z();if(!c||!ce)return;
    c.rules=c.rules||{};var sz=c.rules.sz=c.rules.sz||{},st=ce.settings||(ce.settings={});
    delete sz.vMax;delete sz.vStorey;
    if(sz.rMax!=null)st.rmax=+sz.rMax;
    if(sz.maxW!=null)st.maxW=+sz.maxW;
    if(sz.zetaBend!=null)st.zetaBend=+sz.zetaBend;
    if(sz.zetaTee!=null)st.zetaTee=+sz.zetaTee;
    if(sz.airTempSup!=null)st.airTempSup=+sz.airTempSup;if(sz.airTempEta!=null)st.airTempEta=+sz.airTempEta;if(sz.altitudeM!=null)st.altitudeM=+sz.altitudeM;
    if(sz.zetaStraight!=null)st.zetaStraight=+sz.zetaStraight;else if(st.zetaStraight==null)st.zetaStraight=.15;
    if(sz.zetaBranch!=null)st.zetaBranch=+sz.zetaBranch;else if(st.zetaBranch==null)st.zetaBranch=st.zetaTee!=null?+st.zetaTee:.6;
    if(sz.zetaTrans!=null)st.zetaTrans=+sz.zetaTrans;else if(st.zetaTrans==null)st.zetaTrans=.1;
    if(sz.roundMaxMm!=null&&sz.roundMaxMm!=="")st.roundMaxMm=+sz.roundMaxMm;else if(!(st.roundMaxMm>0))st.roundMaxMm=315;
    if(sz.wallClear!=null)st.wallClear=+sz.wallClear;
    var aq=c.airQuantities=c.airQuantities||{};aq.rules=aq.rules||{};
    if(aq.rules.officeSpecific!=null)st.specFlow=+aq.rules.officeSpecific;
  }catch(e){}
}
function airFillOn(){
  try{if(ce&&ce.settings&&typeof ce.settings.airFill==="boolean")return ce.settings.airFill}catch(e){}
  if(window.__airFill===true)return true;
  if(window.__airFill===false)return false;
  try{return p05eStepKey()==="air-quantities"}catch(e){return false}
}
function __airFillToggle(){
  var next=!airFillOn();
  window.__airFill=next;
  try{ce.settings.airFill=next}catch(e){}
  try{var cb=document.getElementById("airfill-cb");if(cb)cb.checked=next}catch(e){}
  window.__needDraw=1;
  try{Be()}catch(e){}
  try{me(next?"Room air fill on":"Room air fill off")}catch(e){}
}
function p05eStoreyNote(msg){
  var m=String(msg||"");
  try{for(var id in $e){var st=$e[id];if(st&&st.note&&m.indexOf(String(st.id||id)+":")===0)return true}}catch(e){}
  return false;
}
function p05eRule(f){
  if(f.rule)return f.rule;
  if(f.dc)return f.dc;
  var m=String(f.msg||"");
  var air=m.match(/AIR-\d+/);if(air)return air[0];
  if(/faster than|velocity/i.test(m))return"VEL-CHECK";
  if(/Pa per metre|pressure gradient/i.test(m))return"DP-CHECK";
  if(/cross walls|opening/i.test(m))return"WALL-OPENING";
  if(/not connected/i.test(m))return"NET-CONNECT";
  if(/closed loop/i.test(m))return"NET-LOOP";
  if(/two AHU|same duct network/i.test(m))return"NET-SOURCE";
  if(/constraint/i.test(m))return"CONSTRAINT";
  if(/terminal/i.test(m))return"TERM-MISSING";
  if(/shaft/i.test(m))return"SHAFT-SIZE";
  if(/another shaft/i.test(m))return"ZONE-SHAFT";
  return"CHECK";
}
function p05eStepFor(f){
  var m=String(f.msg||""),rule=p05eRule(f);
  if(/AIR-/.test(rule)||/air quantity/i.test(m))return"air-quantities";
  if(/AHU|component-order/i.test(m))return"ahu";
  if(/shaft|riser/i.test(m))return"system-concept";
  return"sizing-checks";
}
function p05eSig(f){
  var items=(f.items||[]).map(function(i){return(i.sel||"")+"/"+(i.text||"")}).join("|");
  return p05eRule(f)+"|"+String(f.msg||"").replace(/<[^>]+>/g,"")+"|"+items;
}
function p05eItemQuiet(it){
  if(!it||it.x==null)return false;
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
}
function p05eKeep(f){
  if(!f||f.lvl==="ok"||f.lvl==="info")return false;
  var m=String(f.msg||"").replace(/<[^>]+>/g," ");
  if(/start with a riser/i.test(m))return false;
  if(/nice!/i.test(m))return false;
  if(/every occupied room has a supply/i.test(m))return false;
  if(/all ducts are within/i.test(m))return false;
  if(p05eStoreyNote(m))return false;
  if(/·\s*NEEDS_VALUE|·\s*NO_DATA|·\s*PASS\b/.test(m))return false;
  if(/NEEDS_VALUE|NO_DATA/.test(m)&&!/\d+\s+FAIL/.test(m))return false;
  if(/· 0 FAIL/.test(m))return false;
  var step=p05eStepKey();
  var airOn=step==="air-quantities"||step==="ahu"||step==="system-concept"||p05eRoutingStep();
  if(!airOn&&/AIR-\d+/.test(m))return false;
  if(!p05eRoutingStep()&&/no supply air terminal|extract terminal|air terminal\(s\) are not connected/i.test(m))return false;
  return f.lvl==="warn"||f.lvl==="bad";
}
function p05eFilterFindings(list){
  var c;try{c=z()}catch(e){c={}}
  var dismissed=c.dismissedFindings||{},out=[];
  for(var i=0;i<(list||[]).length;i++){
    var f=list[i];
    if(!p05eKeep(f))continue;
    var items=f.items?f.items.filter(function(it){
      var t=String(it.text||"");
      if(/NEEDS_VALUE|NO_DATA/.test(t))return false;
      if(/\bPASS\b/.test(t)&&!/\bFAIL\b/.test(t))return false;
      return !p05eItemQuiet(it);
    }):null;
    if(f.items&&(!items||!items.length)&&/room|terminal|air/i.test(String(f.msg||"")))continue;
    var copy={};
    for(var k in f)copy[k]=f[k];
    if(items)copy.items=items;
    copy.rule=p05eRule(f);
    copy.step=f.step||p05eStepFor(f);
    copy.why=String(f.msg||"").replace(/<[^>]+>/g," ").replace(/\s+/g," ").trim();
    if(/^AIR-/.test(copy.rule)&&/\d+\s+FAIL/.test(copy.why)){
      var nFail=(copy.why.match(/(\d+)\s+FAIL/)||[])[1]||(copy.items?copy.items.length:0);
      copy.msg=copy.rule+" · "+nFail+" room(s) are below the required outdoor air.";
      copy.why=copy.msg;
    }
    copy.sig=p05eSig(copy);
    var d=dismissed[copy.rule];
    if(d&&d.sig===copy.sig)continue;
    out.push(copy);
  }
  return out;
}
function p05eDismiss(f){
  if(!f)return;
  var reason="";
  try{reason=window.prompt("Dismiss until this result changes. Reason (optional):","")}catch(e){reason=""}
  if(reason===null)return;
  Ne(function(){
    var bag=z();
    bag.dismissedFindings=bag.dismissedFindings||{};
    bag.dismissedFindings[f.rule]={sig:f.sig,reason:reason||"",at:new Date().toISOString()};
    try{cdPush({wt:p05eStepKey(),diff:[]},{result:"dismissed",reason:reason||("Dismissed "+f.rule)})}catch(e){}
  });
}
function kcOpenFinding(f){
  if(!f)return;
  if(f.key)window.__kcSel=f.key;
  var it=f.items&&f.items[0];
  var st=f.storey||(it&&(it.storey||it.st));
  if(st&&st!==G){try{Yt(st)}catch(e){}}
  if(f.multi&&f.multi.length>1){try{th(f.multi)}catch(e){ve=f.multi[0]}}
  else if(f.sel)ve=f.sel;
  else if(it&&it.sel){try{ve={type:Q().segs[it.sel]?"seg":"node",id:it.sel}}catch(e){}}
  var x=f.x,y=f.y;
  if(x==null&&it){x=it.x;y=it.y}
  if(x!=null&&isFinite(+x)&&isFinite(+y)){try{fr(+x,+y)}catch(e){}}
  try{
    if(window.__wheel&&window.__wheel.show){
      window.__wheel.show("checks");
      if(f.sel||(it&&it.sel)||(f.multi&&f.multi.length))window.__wheel.show("props");
      if(window.__wheel.front)window.__wheel.front("checks");
    }
  }catch(e){}
  try{Be()}catch(e){}
  try{window.__kcScrollSel&&window.__kcScrollSel()}catch(e){}
}
function p05eOpenFinding(f){
  if(!f)return;
  try{if(typeof jumpStep==="function")jumpStep(f.step||"sizing-checks")}catch(e){}
  kcOpenFinding(f);
}
function roomCatCell(h){
  var rules;try{rules=z().rules}catch(e){return""}
  if(!rules||!rules.cats)return"";
  var own=rules.roomCat&&rules.roomCat[h.key],auto=null;
  try{auto=Pu(rules,h.st,h.r)}catch(e){}
  var quiet=false;try{quiet=roomQuiet(h.st,h.r)}catch(e){}
  var opts='<option value="">'+(auto?("auto: "+oe(auto.n)):"auto")+"</option>"+rules.cats.map(function(c){
    return'<option value="'+oe(c.id)+'"'+(own===c.id?" selected":"")+">"+oe(c.n)+(c.m==="none"?" · not ventilated":"")+"</option>";
  }).join("");
  return'<select data-cat="1" title="Usage category. Same field as Project rules.">'+opts+"</select>"+(quiet?' <small>not ventilated</small>':"");
}
function roomCatSet(key,val){
  Ne(function(){
    var r=xn();
    r.roomCat=r.roomCat||{};
    if(val)r.roomCat[key]=val;else delete r.roomCat[key];
  });
  try{airGen++;airCache=null;ovCache=null}catch(e){}
  try{Be()}catch(e){}
  try{Bn()}catch(e){}
}
function catAirHtml(){
  var c,rules;try{c=z();rules=c.rules}catch(e){return""}
  if(!rules||!rules.cats)return'<p class="muted small">No usage categories in the project rules.</p>';
  var agg={};
  for(var i=0;i<rules.cats.length;i++)agg[rules.cats[i].id]={n:0,area:0,persons:0,sup:0,eta:0,need:0};
  try{
    var storeys=typeof Fn==="function"?Fn():[];
    for(var s=0;s<storeys.length;s++){
      var st=storeys[s];
      if(window.__scopeStorey&&!window.__scopeStorey(st.id))continue;
      for(var r=0;r<(st.rooms||[]).length;r++){
        var room=st.rooms[r];
        if(window.__scopeRoom&&!window.__scopeRoom(st.id,room))continue;
        var d=null;try{d=dc(st.id,room)}catch(e){}
        if(!d||!d.cat||!agg[d.cat.id])continue;
        var a=agg[d.cat.id];
        a.n++;a.area+=+room.area||0;
        var q={qSup:0,qEta:0};try{q=Et(st.id,room,c)}catch(e){}
        a.sup+=q.qSup||0;a.eta+=q.qEta||0;
        if(roomQuiet(st.id,room))continue;
        var persons=null;try{persons=airPersons(st.id,room)}catch(e){}
        if(persons==null||persons==="")a.need++;else a.persons+=+persons||0;
        if(d.res&&d.res.err)a.need++;
        else if(d.inp){for(var ik in d.inp)if(d.inp[ik]===""||d.inp[ik]==null)a.need++}
      }
    }
  }catch(e){}
  var rows=rules.cats.map(function(cat){
    var a=agg[cat.id]||{n:0,area:0,persons:0,sup:0,eta:0,need:0};
    var status=cat.m==="none"?"not ventilated":a.need?"NEEDS_VALUE":a.n?"ok":"—";
    return"<tr><td>"+oe(cat.n)+"</td><td>"+oe((Tn[cat.m]&&Tn[cat.m].n)||cat.m||"")+"</td><td>"+oe(cat.sys||"")+"</td><td class=\"n\">"+a.n+'</td><td class="n">'+Math.round(a.area)+'</td><td class="n">'+Math.round(a.persons)+'</td><td class="n">'+Math.round(a.sup)+'</td><td class="n">'+Math.round(a.eta)+"</td><td>"+status+"</td></tr>";
  }).join("");
  var nr=rules.nameRules&&rules.nameRules.length||0;
  return'<div class="sec">Categories</div><p class="muted small">Same categories as Project rules. Name rules: '+nr+'. A missing input is NEEDS_VALUE, not zero. <button type="button" class="mini" id="aq-rules">Open rulebook</button></p><table><thead><tr><th>Category</th><th>Method</th><th>System</th><th>Rooms</th><th>m²</th><th>Persons</th><th>Supply m³/h</th><th>Extract m³/h</th><th>Status</th></tr></thead><tbody>'+rows+"</tbody></table>";
}
function p05eQuietKey(k){
  try{
    var p=String(k).split("|"),st=p[0],no=p.slice(1).join("|");
    var data=$e[st]&&$e[st].data,rooms=data&&data.rooms||[];
    var room=rooms.filter(function(r){return String(r.no)===no||String(r.id)===no})[0];
    return !!(room&&roomQuiet(st,room));
  }catch(e){return false}
}
function kcSystemsOf(shaft,ahu){
  var air=String((shaft&&shaft.airType)||(ahu&&ahu.type)||"").toUpperCase().replace(/\s+/g,"");
  if(!air)return [];
  if(air==="SUP+ETA"||air==="BOTH"||(air.indexOf("SUP")>=0&&air.indexOf("ETA")>=0))return ["SUP","ETA"];
  if(air==="ETA"||air.indexOf("EXTRACT")>=0||air.indexOf("ABL")>=0)return ["ETA"];
  if(air==="SUP"||air.indexOf("SUPPLY")>=0||air.indexOf("ZUL")>=0)return ["SUP"];
  if(air==="ODA"||air==="AUL")return ["ODA"];
  if(air==="EHA"||air==="FOL")return ["EHA"];
  return [];
}
function kcSyncAhuSources(){
  var c=z();
  for(var i=0;i<(c.ahus||[]).length;i++){
    var a=c.ahus[i];
    var map=null;
    try{map=lS(a)}catch(e){map=null}
    var bag=ce.storeys&&ce.storeys[a.storey];
    if(!bag||!map)continue;
    var nodes=bag.nodes||{};
    for(var id in nodes){
      var node=nodes[id];
      if(node&&node.kind==="source"&&node.ahuId===a.id&&node.conn&&map[node.conn]){
        node.x=+map[node.conn].x;node.y=+map[node.conn].y;
      }
    }
  }
}
function kcAhuConns(){
  var host=document.getElementById("ahued");
  if(!host||typeof pi==="undefined"||!pi)return;
  var ahu=null;
  try{ahu=(z().ahus||[]).find(function(a){return a.id===pi})}catch(e){}
  if(!ahu)return;
  var map={};
  try{map=lS(ahu)||{}}catch(e){}
  var order=["ODA","SUP","ETA","EHA"];
  var rows="";
  for(var i=0;i<order.length;i++){
    var sys=order[i];
    var c=map[sys];
    if(!c)continue;
    var side=c.side==="top"?"top":(c.side==="A"?"end A":c.side==="B"?"end B":(c.side||"side"));
    rows+="<tr><td>"+oe(c.lbl||sys)+"</td><td>"+oe(sys)+"</td><td>"+oe(side)+"</td><td>"+(+c.x).toFixed(2)+"</td><td>"+(+c.y).toFixed(2)+"</td></tr>";
  }
  var box=document.getElementById("kc-conns");
  if(!box){box=document.createElement("div");box.id="kc-conns";box.className="aesec";host.appendChild(box)}
  box.innerHTML="<b>Connectors</b><table class='rtab'><tr><th></th><th>System</th><th>Side</th><th>x</th><th>y</th></tr>"+rows+"</table>";
}
function kcInherit(tg){
  if(!tg)return null;
  var node=null,seg=null;
  try{
    if(tg.type==="node")node=Q().nodes[tg.id];
    else if(tg.type==="seg")seg=Q().segs[tg.id];
  }catch(e){return null}
  if(!node&&!seg)return null;
  var sys=(seg&&seg.sys)||(node&&node.sys)||"";
  if(!sys&&seg){
    var a=Q().nodes[seg.a],b=Q().nodes[seg.b];
    sys=(a&&a.sys)||(b&&b.sys)||"";
  }
  if(!sys)return null;
  return {sys:sys,shape:seg&&seg.shape,dMm:seg&&seg.dMm,hMm:seg&&seg.hMm,wMm:seg&&seg.wMm,duty:(seg&&seg.duty)||(node&&node.kind==="terminal"?"terminal":node&&node.kind==="riser"?"main":"")};
}
function kcSysLabel(sys){
  return {SUP:"ZUL supply",ETA:"ABL extract",ODA:"AUL outdoor",EHA:"FOL exhaust"}[sys]||sys||"";
}
function kcContToast(mem){
  var bit="";
  if(mem.shape==="round"||mem.dMm)bit="round Ø"+(mem.dMm||mem.wMm||"");
  else if(mem.wMm&&mem.hMm)bit="rect "+mem.wMm+"×"+mem.hMm;
  else if(mem.shape)bit=mem.shape;
  return "Continuing "+kcSysLabel(mem.sys)+(bit?" · "+bit:"");
}
function kcDropStale(){
  if(typeof fe==="undefined"||!fe)return;
  if(kcDropStale.busy)return;
  kcDropStale.busy=1;
  try{if(typeof Ds==="function")Ds(true)}catch(e){fe=null}
  fe=null;
  try{me("Preview discarded")}catch(e){}
  setTimeout(function(){kcDropStale.busy=0},500);
}
function kcInside(x,y,pts){
  try{if(typeof Sn==="function")return Sn(x,y,pts)}catch(e){}
  var c=false;
  for(var i=0,j=(pts||[]).length-1;i<pts.length;j=i++){
    var xi=pts[i][0],yi=pts[i][1],xj=pts[j][0],yj=pts[j][1];
    if((yi>y)!==(yj>y)&&x<((xj-xi)*(y-yi))/((yj-yi)||1e-9)+xi)c=!c;
  }
  return c;
}
function kcPullIn(x,y,pts,cx,cy){
  if(!pts||pts.length<3||kcInside(x,y,pts))return {x:x,y:y};
  for(var t=0.85;t>=0;t-=0.15){
    var px=x+(cx-x)*(1-t),py=y+(cy-y)*(1-t);
    if(kcInside(px,py,pts))return {x:px,y:py};
  }
  return {x:cx,y:cy};
}
function kcBlocked(st,room){
  if(!room)return true;
  if(typeof isStairOrLift==="function"&&isStairOrLift(room))return true;
  var n=((room.name||"")+" "+(room.din||"")+" "+(room.no||"")).toLowerCase();
  if(/schacht|\bshaft\b|outdoor|aussen|außen|balkon|balcony|park|technik|techraum|haustechnik/.test(n))return true;
  try{
    var d=dc(st,room,z());
    var id=d&&d.cat&&String(d.cat.id||"").toLowerCase();
    if(id&&/shaft|outdoor|parking|technical|technik|stair|lift/.test(id))return true;
  }catch(e){}
  return false;
}
function kcQuietExtra(st,room){
  if(kcBlocked(st,room))return true;
  try{
    var d=dc(st,room,z());
    var id=d&&d.cat&&d.cat.id;
    var cr=z().rules&&z().rules.catRules&&id&&z().rules.catRules[id];
    if(cr&&cr.b==="none")return true;
  }catch(e){}
  return false;
}
function kcCatFlow(st,room,n){
  n=n||z();
  var rules=n.rules||{};
  var key="";
  try{key=dt(st,room)}catch(e){key=st+"|"+(room.no||room.id||"")}
  if(rules.roomMethod&&rules.roomMethod[key])return null;
  var spec=n.airQuantities&&n.airQuantities.roomSpecs&&n.airQuantities.roomSpecs[key];
  if(spec&&(spec.basis||(spec.sys&&spec.sys!=="auto")))return null;
  var cat=null;
  try{cat=dc(st,room,n)}catch(e){}
  var id=cat&&cat.cat&&cat.cat.id;
  if(!id&&rules.roomCat)id=rules.roomCat[key];
  if(!id)return null;
  var cr=rules.catRules&&rules.catRules[id];
  if(!cr||!cr.b||cr.b==="std")return null;
  if(cr.b==="none")return {qSup:0,qEta:0};
  var q=0,area=+room.area||0,h=+room.h||3;
  if(cr.b==="m2")q=area*(+cr.v||0);
  else if(cr.b==="ach")q=area*h*(+cr.v||0);
  else if(cr.b==="pp"){
    var mpp=+cr.mpp>0?+cr.mpp:10;
    q=Math.max(1,Math.round(area/mpp))*(+cr.v||0);
  }else return null;
  q=Math.round(q);
  var sys=cr.sys&&cr.sys!=="auto"?cr.sys:(cat&&cat.cat&&cat.cat.sys)||"both";
  var sup=0,eta=0;
  if(sys==="supply")sup=q;
  else if(sys==="extract")eta=q;
  else if(sys==="none")return {qSup:0,qEta:0};
  else {sup=q;eta=q}
  return {qSup:sup,qEta:eta};
}
function kcEdgeOverlap(a1,a2,b1,b2){
  var dx=a2[0]-a1[0],dy=a2[1]-a1[1],L=Math.hypot(dx,dy)||1e-9,ux=dx/L,uy=dy/L;
  function dist(p){return Math.abs((p[0]-a1[0])*(-uy)+(p[1]-a1[1])*ux)}
  if(dist(b1)>0.4||dist(b2)>0.4)return 0;
  function proj(p){return (p[0]-a1[0])*ux+(p[1]-a1[1])*uy}
  var p1=proj(b1),p2=proj(b2);
  var lo=Math.max(0,Math.min(p1,p2)),hi=Math.min(L,Math.max(p1,p2));
  return Math.max(0,hi-lo);
}
function kcShared(a,b){
  var pa=a.pts||[],pb=b.pts||[],best=0;
  if(pa.length<2||pb.length<2)return 0;
  for(var i=0;i<pa.length;i++){
    var a1=pa[i],a2=pa[(i+1)%pa.length];
    for(var j=0;j<pb.length;j++){
      var b1=pb[j],b2=pb[(j+1)%pb.length];
      var L=kcEdgeOverlap(a1,a2,b1,b2);
      if(L>best)best=L;
    }
  }
  return best;
}
function kcOverflowStorey(st,n){
  var rec=$e[st];
  if(!rec||!rec.data)return {doors:[],zones:[],open:[],share:{},transfers:[],assumed:0};
  var rooms=rec.data.rooms||[];
  var byNo={};
  for(var i=0;i<rooms.length;i++){byNo[String(rooms[i].no)]=rooms[i];byNo[String(rooms[i].id)]=rooms[i]}
  var base=[];
  for(var i=0;i<rooms.length;i++){
    var room=rooms[i];
    if(kcBlocked(st,room))continue;
    var f={qSup:0,qEta:0};
    try{f=etBase(st,room,n)}catch(e){}
    var key="";try{key=dt(st,room)}catch(e){key=st+"|"+room.no}
    base.push({r:room,f:f,key:key,res:(f.qSup||0)-(f.qEta||0)});
  }
  var index={};
  base.forEach(function(b,i){index[b.r.no]=i;index[b.r.id]=i});
  var edges=[];
  var doors=(rec.data.doors)||[];
  var linked={};
  for(var d=0;d<doors.length;d++){
    var door=doors[d];
    if(!door||door.ext)continue;
    var rs=door.rooms||[];
    if(rs.length<2)continue;
    var A=byNo[String(rs[0])],B=byNo[String(rs[1])];
    if(!A||!B||kcBlocked(st,A)||kcBlocked(st,B))continue;
    if(index[A.no]==null||index[B.no]==null)continue;
    edges.push({a:A.no,b:B.no,id:door.id||("D"+d),assumed:false,len:+door.w||1,x:door.x,y:door.y,flow:0});
    linked[A.no+"|"+B.no]=linked[B.no+"|"+A.no]=1;
  }
  if(!doors.length){
    for(var i=0;i<base.length;i++)for(var j=i+1;j<base.length;j++){
      var L=kcShared(base[i].r,base[j].r);
      if(L>=0.9)edges.push({a:base[i].r.no,b:base[j].r.no,id:"assumed-"+base[i].r.no+"-"+base[j].r.no,assumed:true,len:L,x:(base[i].r.c&&base[i].r.c[0]),y:(base[i].r.c&&base[i].r.c[1]),flow:0});
    }
  }
  var adj={};
  base.forEach(function(b){adj[b.r.no]=[]});
  edges.forEach(function(e,ei){if(adj[e.a]&&adj[e.b]){adj[e.a].push(ei);adj[e.b].push(ei)}});
  function pathOf(from,to){
    var q=[from],prev={},seen={};seen[from]=1;prev[from]=null;
    while(q.length){
      var cur=q.shift();
      var list=adj[cur]||[];
      for(var i=0;i<list.length;i++){
        var e=edges[list[i]];
        var nxt=e.a===cur?e.b:e.a;
        if(seen[nxt])continue;
        var room=byNo[String(nxt)];
        var circ=room&&window.__ovfOnly(st,room);
        if(nxt!==to&&!circ)continue;
        seen[nxt]=1;prev[nxt]={no:cur,edge:list[i]};
        if(nxt===to){q.length=0;break}
        q.push(nxt);
      }
    }
    if(!seen[to])return null;
    var hops=0,nodes=[to],eids=[];
    var c=to;
    while(prev[c]){eids.push(prev[c].edge);c=prev[c].no;nodes.push(c);hops++}
    nodes.reverse();eids.reverse();
    return {hops:hops,nodes:nodes,edges:eids};
  }
  var share={};
  base.forEach(function(b){share[b.key]={s:0,e:0,m:0}});
  var transfers=[];
  function catId(room){
    try{var d=dc(st,room,n);return d&&d.cat&&d.cat.id||""}catch(e){return ""}
  }
  function noOvIn(room){
    var id=catId(room);
    var cr=id&&n.rules&&n.rules.catRules&&n.rules.catRules[id];
    if(cr&&(cr.ovIn==="yes"||cr.ovIn===true))return false;
    if(cr&&(cr.ovIn==="no"||cr.ovIn===false||cr.ovIn===0))return true;
    if(id==="lab")return true;
    try{var d2=dc(st,room,n);if(d2&&d2.cat&&d2.cat.ovIn===false)return true}catch(e){}
    return false;
  }
  function donorCap(room){
    var id=catId(room);
    var cr=(id&&n.rules&&n.rules.catRules&&n.rules.catRules[id])||{};
    var mode=cr.ovCap||"both";
    var ach=+cr.ovAch>0?+cr.ovAch:10;
    var achQ=(+room.area||0)*((+room.h>0?+room.h:2.8))*ach;
    var own=0;
    for(var i=0;i<base.length;i++)if(base[i].r===room){own=Math.max(0,+base[i].f.qSup||0);break}
    if(window.__ovfOnly(st,room))return Math.max(achQ,0);
    if(mode==="none")return 0;
    if(mode==="own")return own;
    if(mode==="ach")return achQ;
    return Math.min(own,achQ>0?achQ:own);
  }
  function capRule(room){
    if(window.__ovfOnly(st,room))return "corridor supply";
    var id=catId(room);
    var cr=(id&&n.rules&&n.rules.catRules&&n.rules.catRules[id])||{};
    var mode=cr.ovCap||"both";
    var ach=+cr.ovAch>0?+cr.ovAch:10;
    if(mode==="none")return "no extra supply";
    if(mode==="own")return "cap own flow";
    if(mode==="ach")return "cap "+ach+" ACH";
    return "cap own flow or "+ach+" ACH";
  }
  function remember(sh,rule){
    if(!rule)return;
    if(!sh.rules)sh.rules=[];
    if(sh.rules.indexOf(rule)<0)sh.rules.push(rule);
  }
  function pushFlow(fromB,toB,flow,path,rule){
    flow=Math.round(flow);
    if(!(flow>0))return 0;
    var shF=share[fromB.key];
    shF.s+=flow;shF.m+=flow;
    share[toB.key].m-=flow;
    remember(shF,rule);
    remember(share[toB.key],rule);
    path.edges.forEach(function(ei){edges[ei].flow=(edges[ei].flow||0)+flow});
    var nodes=path.nodes.slice();
    if(String(nodes[0])!==String(fromB.r.no))nodes.reverse();
    transfers.push({from:fromB.r.no,to:toB.r.no,flow:flow,path:nodes,assumed:path.edges.some(function(ei){return edges[ei].assumed}),rule:rule});
    toB.res+=flow;
    return flow;
  }
  var pos=base.filter(function(b){return b.res>5&&!window.__ovfOnly(st,b.r)});
  var neg=base.filter(function(b){return b.res<-5&&!window.__ovfOnly(st,b.r)&&!noOvIn(b.r)});
  pos.sort(function(a,b){return b.res-a.res});
  neg.sort(function(a,b){return a.res-b.res});
  var guard=0;
  while(pos.length&&neg.length&&guard++<400){
    var P=pos[0],N=neg[0],best=null,bi=-1,bj=-1;
    for(var i=0;i<pos.length&&i<8;i++)for(var j=0;j<neg.length&&j<8;j++){
      var path=pathOf(pos[i].r.no,neg[j].r.no);
      if(!path)continue;
      var score=path.hops*1000+Math.hypot((pos[i].r.c?pos[i].r.c[0]:0)-(neg[j].r.c?neg[j].r.c[0]:0),(pos[i].r.c?pos[i].r.c[1]:0)-(neg[j].r.c?neg[j].r.c[1]:0));
      if(!best||score<best.score)best={score:score,path:path,i:i,j:j};
    }
    if(!best)break;
    P=pos[best.i];N=neg[best.j];
    var flow=Math.min(P.res,-N.res);
    flow=Math.round(flow);
    if(!(flow>0))break;
    P.res-=flow;N.res+=flow;
    share[P.key].m+=flow;share[N.key].m-=flow;
    best.path.edges.forEach(function(ei){edges[ei].flow=(edges[ei].flow||0)+flow});
    transfers.push({from:P.r.no,to:N.r.no,flow:flow,path:best.path.nodes.slice(),assumed:best.path.edges.some(function(ei){return edges[ei].assumed})});
    pos=pos.filter(function(b){return b.res>5});
    neg=neg.filter(function(b){return b.res<-5});
    pos.sort(function(a,b){return b.res-a.res});
    neg.sort(function(a,b){return a.res-b.res});
  }
  base.forEach(function(b){
    if(!noOvIn(b.r))return;
    var need=Math.round(-b.res);
    if(need>1){share[b.key].s+=need;remember(share[b.key],"own supply · no overflow in");b.res+=need}
  });
  function cover(b){
    var need=Math.round(-b.res);
    if(need<=1)return;
    function cands(pred){
      var hop=null,list=[];
      for(var k=0;k<base.length;k++){
        var o=base[k];
        if(o.r.no===b.r.no||!pred(o))continue;
        var left=donorCap(o.r)-(share[o.key].s||0);
        if(left<5)continue;
        var path=pathOf(o.r.no,b.r.no);
        if(!path||path.hops<1||path.hops>4)continue;
        if(hop==null||path.hops<hop){hop=path.hops;list=[{o:o,path:path,left:left}]}
        else if(path.hops===hop)list.push({o:o,path:path,left:left});
      }
      return list;
    }
    function give(list,ruleOf){
      var guard=0;
      while(need>1&&list.length&&guard++<24){
        var each=need/list.length,moved=false;
        for(var i=0;i<list.length&&need>1;i++){
          var c=list[i];
          var add=Math.min(c.left,need,Math.max(1,Math.round(each)));
          if(add<1)continue;
          var got=pushFlow(c.o,b,add,c.path,ruleOf(c.o.r));
          c.left-=got;need-=got;moved=!!got;
        }
        list=list.filter(function(c){return c.left>=1});
        if(!moved)break;
      }
    }
    give(cands(function(o){return !window.__ovfOnly(st,o.r)&&!noOvIn(o.r)}),capRule);
    give(cands(function(o){return !!window.__ovfOnly(st,o.r)}),function(){return "corridor supply"});
    if(need>1){var add=Math.round(need);share[b.key].s+=add;remember(share[b.key],"own supply");b.res+=add}
  }
  base.filter(function(b){return b.res<-1&&!noOvIn(b.r)&&!window.__ovfOnly(st,b.r)}).forEach(cover);
  var seen={},zones=[],open=[];
  function walk(start){
    var q=[start],comp=[],s={};s[start]=1;
    while(q.length){
      var cur=q.pop();comp.push(cur);
      (adj[cur]||[]).forEach(function(ei){
        var e=edges[ei],nxt=e.a===cur?e.b:e.a;
        if(!s[nxt]){s[nxt]=1;q.push(nxt)}
      });
    }
    return comp;
  }
  for(var i=0;i<base.length;i++){
    var no=base[i].r.no;
    if(seen[no])continue;
    var comp=walk(no);
    comp.forEach(function(n){seen[n]=1});
    var sup=0,eta=0;
    comp.forEach(function(no2){
      var b=base[index[no2]];
      if(!b)return;
      var sh=share[b.key]||{s:0,e:0};
      sup+=(b.f.qSup||0)+(sh.s||0);
      eta+=(b.f.qEta||0)+(sh.e||0);
    });
    zones.push({rooms:comp,sup:Math.round(sup),eta:Math.round(eta),balance:Math.round(sup-eta)});
  }
  base.forEach(function(b){
    if(Math.abs(b.res)>1)open.push({key:b.key,st:st,no:b.r.no,name:b.r.name||"",res:Math.round(b.res)});
  });
  base.forEach(function(b){
    var sh=share[b.key];if(!sh)return;
    var outs=[],ins=[];
    transfers.forEach(function(t){
      if(String(t.from)===String(b.r.no))outs.push(t);
      if(String(t.to)===String(b.r.no))ins.push(t);
    });
    if((sh.m||0)>1&&outs.length){
      var flow=outs.reduce(function(a,t){return a+(t.flow||0)},0);
      var via=outs.map(function(t){
        var p=(t.path||[]).map(String);
        if(p.length&&p[0]===String(b.r.no))p=p.slice(1);
        return p.join(" → ");
      }).filter(Boolean).join(", ");
      sh.note="out "+Math.round(flow)+" m³/h via "+via;
    }else if((sh.m||0)<-1&&ins.length){
      var flow2=ins.reduce(function(a,t){return a+(t.flow||0)},0);
      var from=[];
      ins.forEach(function(t){var id=String(t.from);if(from.indexOf(id)<0)from.push(id)});
      sh.note="in "+Math.round(flow2)+" m³/h from "+from.join(", ");
    }
    if(sh.rules&&sh.rules.length)sh.note=(sh.note?sh.note+" · ":"")+sh.rules.join(" · ");
  });
  var doorRows=edges.filter(function(e){return e.flow>1}).map(function(e){
    var how=e.flow>30?"transfer grille":"door gap";
    var names=transfers.filter(function(t){return t.path.indexOf(e.a)>=0&&t.path.indexOf(e.b)>=0}).map(function(t){return t.path.join("–")});
    return {id:e.id,a:e.a,b:e.b,flow:Math.round(e.flow),assumed:!!e.assumed,how:how,x:e.x,y:e.y,path:names[0]||(e.a+"–"+e.b),label:(e.assumed?"assumed door · ":"")+how+" · "+Math.round(e.flow)+" m³/h"};
  });
  var assumed=doorRows.filter(function(d){return d.assumed}).length;
  return {doors:doorRows,zones:zones,open:open,share:share,transfers:transfers,assumed:assumed};
}
function kcDoorLabels(){
  var layer=document.getElementById("kcdoors");
  if(!layer){layer=document.createElement("div");layer.id="kcdoors";layer.style.cssText="position:fixed;inset:0;pointer-events:none;z-index:6";document.body.appendChild(layer)}
  var step="";try{step=p05eStepKey()}catch(e){}
  if(step!=="requirements"&&step!=="air-quantities"){layer.innerHTML="";return}
  var one=null;
  try{one=(window.__kcOv&&window.__kcOv[G])||window.__kcOverflow().byStorey[G]}catch(e){}
  var doors=one&&one.doors||[];
  if(!doors.length){layer.innerHTML="";return}
  var html="";
  for(var i=0;i<doors.length;i++){
    var d=doors[i];
    if(d.x==null||d.y==null)continue;
    var s=null;
    try{s=(window.jarvis&&window.jarvis.toScreen)?window.jarvis.toScreen(d.x,d.y):null}catch(e){}
    if(!s)continue;
    html+="<div style='position:absolute;left:"+s[0]+"px;top:"+s[1]+"px;transform:translate(-50%,-120%);background:#fff;border:1px solid #d7dee8;border-radius:6px;padding:1px 4px;font:10px/1.3 system-ui;color:#1b2430'>"+oe(d.flow+(d.assumed?"*":""))+"</div>";
  }
  layer.innerHTML=html;
}
function kcCatHtml(){
  var rules=null;try{rules=z().rules}catch(e){}
  if(!rules||!rules.cats)return "<p class='muted small'>No usage categories.</p>";
  var agg={};
  rules.cats.forEach(function(c){agg[c.id]={n:0,q:0,miss:0}});
  try{
    var storeys=typeof Fn==="function"?Fn():[];
    for(var s=0;s<storeys.length;s++){
      var st=storeys[s];
      if(window.__scopeStorey&&!window.__scopeStorey(st.id))continue;
      for(var r=0;r<(st.rooms||[]).length;r++){
        var room=st.rooms[r];
        if(window.__scopeRoom&&!window.__scopeRoom(st.id,room))continue;
        var d=null;try{d=dc(st.id,room)}catch(e){}
        if(!d||!d.cat||!agg[d.cat.id])continue;
        agg[d.cat.id].n++;
        var q={qSup:0,qEta:0};try{q=Et(st.id,room,z())}catch(e){}
        agg[d.cat.id].q+=Math.max(q.qSup||0,q.qEta||0);
        var cr=rules.catRules&&rules.catRules[d.cat.id];
        if(cr&&cr.b&&cr.b!=="none"&&cr.b!=="std"&&(cr.v==null||cr.v===""))agg[d.cat.id].miss++;
      }
    }
  }catch(e){}
  var basis=["std","pp","m2","ach","none"];
  var syses=["auto","supply","extract","both","none"];
  var rows=rules.cats.map(function(cat){
    var cr=(rules.catRules&&rules.catRules[cat.id])||{};
    var b=cr.b||"std";
    var a=agg[cat.id]||{n:0,q:0,miss:0};
    function sel(list,cur,attr){
      var pairs=list.map(function(v){return Array.isArray(v)?v:[v,v]});
      return "<select data-catrule='"+oe(cat.id)+"' data-k='"+attr+"'>"+pairs.map(function(p){return "<option value='"+p[0]+"'"+(String(p[0])===String(cur)?" selected":"")+">"+oe(p[1])+"</option>"}).join("")+"</select>";
    }
    var miss=a.miss?" missing":"";
    var ovIn=cr.ovIn||(cat.ovIn===false||cat.id==="lab"?"no":"auto");
    var ovCap=cr.ovCap||"both";
    return "<tr><td>"+oe(cat.n||cat.id)+"</td><td>"+sel([["auto","auto"],["yes","yes"],["no","no"]],ovIn,"ovIn")+"</td><td>"+sel([["both","own flow or ACH"],["own","own flow"],["ach","ACH only"],["none","no extra"]],ovCap,"ovCap")+"</td><td><input data-catrule='"+oe(cat.id)+"' data-k='ovAch' type='number' step='any' placeholder='10' value='"+(cr.ovAch==null?"":cr.ovAch)+"' style='width:52px' title='Donor cap in air changes per hour. Empty means 10. The Rooms table shows this as own flow or N ACH.'></td><td class='n'>"+a.n+"</td><td>"+sel(basis,b,"b")+"</td><td><input data-catrule='"+oe(cat.id)+"' data-k='v' type='number' step='any' value='"+(cr.v==null?"":cr.v)+"' style='width:64px'></td><td><input data-catrule='"+oe(cat.id)+"' data-k='mpp' type='number' step='any' value='"+(cr.mpp==null?"":cr.mpp)+"' style='width:52px'></td><td>"+sel(syses,cr.sys||"auto","sys")+"</td><td class='n'>"+Math.round(a.q)+miss+"</td></tr>";
  }).join("");
  var notes=rules.cats.map(function(cat){
    var cr=(rules.catRules&&rules.catRules[cat.id])||{};
    if((cr.b||"std")!=="std")return "";
    var info=typeof Tn!=="undefined"?Tn[cat.m]:null;
    var bit=info?((info.n||cat.m)+(info.ed?" · "+info.ed:"")):(cat.m||"standard");
    return "<div class='muted small'>"+oe(cat.n||cat.id)+" · standard · "+oe(bit)+"</div>";
  }).join("");
  return "<div class='sec'>Category rules</div><p class='muted small'>Overflow cap is editable per category. “own flow or ACH” is what the Rooms table calls “own flow or 10 ACH”. ACH empty means 10.</p><div style='max-height:240px;overflow:auto;font-size:11px'><table class='rtab'><tr><th>Category</th><th>Overflow in</th><th>Donor cap</th><th>ACH</th><th>Rooms</th><th>Basis</th><th>Value</th><th>m²/P</th><th>System</th><th>Σ m³/h</th></tr>"+rows+"</table></div>"+notes;
}
function kcCatWire(box){
  if(!box)return;
  box.onchange=function(ev){
    var t=ev.target;
    if(!t||!t.dataset||!t.dataset.catrule)return;
    var patch={};
    var v=t.value;
    if(t.dataset.k==="v"||t.dataset.k==="mpp"||t.dataset.k==="ovAch")v=v===""?"":+v;
    patch[t.dataset.k]=v;
    window.__kcSetCatRule(t.dataset.catrule,patch);
  };
}
function kcCatMount(){
  var step="";try{step=p05eStepKey()}catch(e){}
  if(step==="requirements"){
    var built=document.querySelector("#concept .body");
    if(built&&built.querySelector("[data-catrule]")){kcCatWire(built);return}
  }
  var hosts=[];
  if(step==="requirements"){
    var body=document.querySelector("#concept .body");
    if(body)hosts.push(body);
  }
  document.querySelectorAll(".kccatbox").forEach(function(n){if(hosts.indexOf(n.parentElement)<0)n.remove()});
  if(step!=="requirements")return;
  hosts.forEach(function(host){
    var box=null;
    for(var i=0;i<host.children.length;i++)if(host.children[i].classList&&host.children[i].classList.contains("kccatbox"))box=host.children[i];
    if(!box){box=document.createElement("div");box.className="kccatbox";host.appendChild(box)}
    box.innerHTML=kcCatHtml();
    kcCatWire(box);
  });
}
function kcPersonArea(st,room){
  var d=null;try{d=dc(st,room,z())}catch(e){return false}
  if(!d)return false;
  var sys=d.cat&&d.cat.sys;
  if(sys==="extract"||sys==="none")return false;
  var id=d.cat&&d.cat.id;
  var cr=z().rules&&z().rules.catRules&&id&&z().rules.catRules[id];
  if(cr&&cr.b)return cr.b==="pp"||cr.b==="m2"||cr.b==="std";
  var m=d.mid;
  return m==="gesundheit"||m==="person"||m==="area"||m==="m2"||m==="pp";
}
function kcStoreys(){
  var ids=[];
  try{ids=(typeof Fn==="function"?Fn():[]).map(function(s){return s.id})}catch(e){}
  if(!ids.length){for(var id in $e)ids.push(id)}
  return ids.filter(function(id){return !window.__scopeStorey||window.__scopeStorey(id)});
}
function kcRoomByKey(key){
  var p=String(key).split("|"),st=p[0],no=p.slice(1).join("|");
  var rooms=$e[st]&&$e[st].data&&$e[st].data.rooms||[];
  for(var i=0;i<rooms.length;i++)if(String(rooms[i].no)===no||String(rooms[i].id)===no)return rooms[i];
  return null;
}
function kcOutdoorItem(it){
  if(!it||!it.sel)return false;
  for(var st in (ce.storeys||{})){
    var bag=ce.storeys[st];
    var n=bag.nodes&&bag.nodes[it.sel];
    if(n&&(n.outdoor||n.onFacade||n.role==="intake"||n.role==="exhaust"))return true;
    var s=bag.segs&&bag.segs[it.sel];
    if(s&&s.outdoor)return true;
  }
  return false;
}
function kcExtraFindings(){
  var out=[],c=z();
  (c.ahus||[]).forEach(function(a){
    var map={};
    try{map=lS(a)||{}}catch(e){}
    var need=["ODA","SUP","ETA","EHA"].filter(function(sys){return map[sys]});
    var missing=need.filter(function(sys){
      var xy=window.__ahuConnXY(a.id,sys);
      if(!xy)return true;
      var bag=ce.storeys[a.storey];
      if(!bag)return true;
      var hit=null;
      for(var id in (bag.nodes||{})){
        var n=bag.nodes[id];
        if(n.ahuId===a.id&&n.conn===sys){hit=id;break}
        if(Math.hypot(n.x-xy.x,n.y-xy.y)<0.45){hit=id;break}
      }
      if(!hit)return true;
      var linked=false;
      for(var sid in (bag.segs||{})){var s=bag.segs[sid];if(s.a===hit||s.b===hit)linked=true}
      var trunk=(c.trunks||[]).some(function(t){return t.ahuId===a.id&&t.sys===sys&&t.status!=="ignored"});
      return !linked&&!trunk;
    });
    if(missing.length)out.push({lvl:"warn",rule:"AHU-CONN",step:"ahu",st:a.storey,msg:"AHU "+(a.name||a.id)+" needs "+missing.join(", ")+" connected",items:missing.map(function(sys){var xy=window.__ahuConnXY(a.id,sys)||{};return {text:sys,x:xy.x,y:xy.y,st:a.storey}})});
  });
  (c.shafts||[]).forEach(function(s){
    if(!s||s.status==="ignored")return;
    var ahu=(c.ahus||[]).find(function(a){return a.id===s.ahuId});
    if(!kcSystemsOf(s,ahu).length)out.push({lvl:"warn",rule:"AIR-TYPE",step:"system-concept",msg:"Shaft "+(s.name||s.id)+" has no known air type",items:[{text:s.airType||(ahu&&ahu.type)||"unknown",st:s.storeys&&s.storeys[0]}]});
    if(!s.ahuId)out.push({lvl:"warn",rule:"SHAFT-AHU",step:"system-concept",msg:"Shaft without AHU",items:[{text:s.name||s.id}]});
  });
  (c.ahus||[]).forEach(function(a){
    var bag=ce.storeys[a.storey];
    if(!bag)return;
    var calc=Us[a.storey];
    var groups=calc&&calc.multiSource||[];
    if(!groups.length)return;
    var extra=[];
    groups.forEach(function(g){(g||[]).forEach(function(id){
      var n=bag.nodes[id];
      if(n&&n.kind==="source"&&n.ahuId&&n.ahuId!==a.id)extra.push(id);
    })});
    if(extra.length)out.push({lvl:"warn",rule:"NET-SOURCE",step:"ahu",st:a.storey,msg:"On the AHU storey the AHU is the source. Risers there are fed outlets, not a second source.",items:extra.map(function(id){var n=bag.nodes[id];return {text:n.name||id,x:n.x,y:n.y,sel:id,st:a.storey}})});
  });
  try{
    var pack=window.__kcOverflow();
    var open=[];
    for(var st in pack.byStorey)open=open.concat(pack.byStorey[st].open||[]);
    if(open.length)out.push({lvl:"warn",rule:"OVF-OPEN",step:"air-quantities",msg:"Overflow does not close",items:open.map(function(o){return {text:(o.no||"")+" "+(o.name||"")+" · "+o.res+" m³/h",key:o.key,st:o.st}})});
  }catch(e){}
  return out;
}
function kcHasMain(st){
  var c=z();
  var trunks=(c.trunks||[]).some(function(t){return t&&t.storey===st&&t.status!=="ignored"&&t.pts&&t.pts.length>1});
  if(trunks)return true;
  var bag=ce.storeys&&ce.storeys[st];
  if(!bag)return false;
  for(var id in (bag.segs||{})){
    var s=bag.segs[id];
    if(s&&(s.duty==="main"||s.duty==="dist"))return true;
  }
  for(var id in (bag.nodes||{})){
    if(bag.nodes[id].kind!=="riser")continue;
    for(var sid in (bag.segs||{})){var sg=bag.segs[sid];if(sg&&(sg.a===id||sg.b===id))return true}
  }
  return false;
}
function kcShaftRiser(shaft){
  var ok=false;
  for(var st in (ce.storeys||{})){
    var nodes=ce.storeys[st].nodes||{};
    for(var id in nodes){
      var n=nodes[id];
      if(n.kind!=="riser")continue;
      if(n.shaftId===shaft.id)ok=true;
      var r=ce.risers&&n.riserId&&ce.risers[n.riserId];
      if(r&&r.shaftId===shaft.id)ok=true;
    }
  }
  return ok;
}
function kcClampJarvis(){
  var t=document.getElementById("jarvis");
  if(!t)return;
  var max=Math.max(160,window.innerHeight-24);
  t.style.maxHeight=max+"px";
  t.style.top="12px";
  t.style.bottom="auto";
}
function kcGuide(){
  var step="";try{step=(z()&&z().stepKey)||p05eStepKey()}catch(e){}
  var body=document.querySelector("#concept .body");
  if(!body)return;
  if(step==="project-scope"){
    var line=body.querySelector("p");
    if(line){try{line.textContent=window.__kcModelLine()}catch(e){}}
    if(!body.querySelector("#kc-pname")){
      var card=document.createElement("div");
      card.innerHTML=window.__kcGuideCards["project-scope"]();
      body.appendChild(card);
      var inp=card.querySelector("#kc-pname");
      if(inp)inp.onchange=function(){var v=inp.value;Ne(function(){if(ce)ce.project=v})};
      var cb=card.querySelector("#kc-tint");
      if(cb)cb.onchange=function(){window.__kcSetTint(cb.checked)};
    }
  }
}
function kcReqRows(){
  var rows=[],storeys=[];
  try{storeys=typeof Fn==="function"?Fn():[]}catch(e){}
  for(var s=0;s<storeys.length;s++){
    var st=storeys[s];
    if(window.__scopeStorey&&!window.__scopeStorey(st.id))continue;
    for(var r=0;r<(st.rooms||[]).length;r++){
      var room=st.rooms[r];
      if(window.__scopeRoom&&!window.__scopeRoom(st.id,room))continue;
      rows.push({st:st.id,room:room});
    }
  }
  return rows;
}
function kcReqHtml(){
  var stF=window.__kcReqSt||"active",q=window.__kcReqQ||"",miss=!!window.__kcReqMissOn;
  var rules=z().rules||{cats:[]};
  var storeys=[];
  try{storeys=(Fn()||[]).map(function(s){return s.id})}catch(e){}
  var rows=kcReqRows().filter(function(row){
    if(stF==="active"&&row.st!==G)return false;
    if(stF!=="active"&&stF!=="all"&&row.st!==stF)return false;
    if(q&&((row.room.no||"")+" "+(row.room.name||"")+" "+row.st).toLowerCase().indexOf(String(q).toLowerCase())<0)return false;
    if(miss){
      var d=null;try{d=dc(row.st,row.room)}catch(e){}
      var id=d&&d.cat&&d.cat.id;
      if(id&&id!=="unknown")return false;
    }
    return true;
  });
  var optsSt='<option value="active"'+(stF==="active"?" selected":"")+">Active storey</option><option value=\"all\""+(stF==="all"?" selected":"")+">All storeys</option>"+storeys.map(function(id){return "<option value=\""+oe(id)+"\""+(stF===id?" selected":"")+">"+oe(id)+"</option>"}).join("");
  var body=rows.map(function(row){
    var room=row.room,d=null;
    try{d=dc(row.st,room)}catch(e){}
    var key=row.st+"|"+(room.no!=null?room.no:room.id);
    var own=rules.roomCat&&rules.roomCat[key];
    var auto=d&&d.cat&&d.cat.n?d.cat.n:"—";
    var f={qSup:0,qEta:0};try{f=Et(row.st,room,z())}catch(e){}
    var sel="<select data-rqc=\""+oe(key)+"\"><option value=\"\">auto: "+oe(auto)+"</option>"+(rules.cats||[]).map(function(c){
      return "<option value=\""+oe(c.id)+"\""+(own===c.id?" selected":"")+">"+oe(c.n)+"</option>";
    }).join("")+"</select>";
    return "<tr data-rqk=\""+oe(key)+"\"><td>"+oe(row.st)+"</td><td>"+oe(room.no||"")+"</td><td>"+oe(room.name||"")+"</td><td class=\"n\">"+Math.round(+room.area||0)+"</td><td>"+sel+"</td><td class=\"n\">↑ "+Math.round(f.qSup||0)+"</td><td class=\"n\">↓ "+Math.round(f.qEta||0)+"</td></tr>";
  }).join("");
  var form=typeof M3==="function"?M3("rq"):"";
  var cats=typeof kcCatHtml==="function"?kcCatHtml():"";
  return "<div class=\"head\"><span class=\"avatar\">J</span>Step 1 · Requirements <small>Anforderungen</small></div><div class=\"body\">"
    +"<div class=\"sec\">Project requirements</div>"+form
    +cats
    +"<div class=\"sec\">Room categories</div>"
    +"<div class=\"rbrow\"><select id=\"rq-st\">"+optsSt+"</select> <input id=\"rq-q\" placeholder=\"Search room\" value=\""+oe(q)+"\"></div>"
    +"<div style=\"max-height:280px;overflow:auto\"><table class=\"rtab rqrooms\"><thead><tr><th>Storey</th><th>No</th><th>Name</th><th>m²</th><th>Category</th><th>↑ m³/h</th><th>↓ m³/h</th></tr></thead><tbody>"+(body||"<tr><td colspan=\"7\" class=\"muted small\">No rooms in this filter.</td></tr>")+"</tbody></table></div></div>";
}
function kcReqWire(card){
  if(!card)return;
  if(typeof S3==="function")S3(card,"rq");
  var st=card.querySelector("#rq-st"),q=card.querySelector("#rq-q");
  if(st)st.onchange=function(){window.__kcReqSt=st.value;window.__kcReqMissOn=0;Id()};
  if(q)q.oninput=function(){
    var v=q.value,pos=q.selectionStart;
    window.__kcReqQ=v;
    clearTimeout(window.__kcReqT);
    window.__kcReqT=setTimeout(function(){
      Id();
      var n=document.getElementById("rq-q");
      if(n){n.focus();try{n.setSelectionRange(pos,pos)}catch(e){}}
    },180);
  };
  card.querySelectorAll("[data-rqc]").forEach(function(sel){
    sel.onchange=function(ev){
      ev.stopPropagation();
      var key=sel.getAttribute("data-rqc"),val=sel.value;
      Ne(function(){
        var r=z();
        r.rules=r.rules||(typeof xn==="function"?xn():{});
        r.rules.roomCat=r.rules.roomCat||{};
        if(val)r.rules.roomCat[key]=val;else delete r.rules.roomCat[key];
      });
      try{airGen++;airCache=null;ovCache=null}catch(e){}
      try{Be()}catch(e){}
    };
  });
  card.querySelectorAll("tr[data-rqk]").forEach(function(tr){
    tr.onclick=function(ev){
      if(ev.target.closest("select,option,input,button"))return;
      var key=tr.getAttribute("data-rqk");
      var x=typeof Xn==="function"?Xn(key):null;
      if(!x)return;
      if(x.st!==G&&typeof Yt==="function")Yt(x.st);
      try{tt=new Set([key]);ve=null}catch(e){}
      try{Be()}catch(e){}
      try{if(x.r&&x.r.c&&typeof Ca==="function")Ca([[x.r.c[0],x.r.c[1]]])}catch(e){}
    };
  });
}
window.__kcReqMiss=function(){
  window.__kcReqMissOn=1;
  window.__kcReqSt="all";
  try{jumpStep("requirements")}catch(e){}
};


function jarvisScroll(){
  var t=document.getElementById("jarvis");
  if(!t)return;
  for(var c=t.firstElementChild;c;c=c.nextElementSibling){if(c.classList&&c.classList.contains("jscroll"))return}
  var head=null,row=null,c2;
  for(c2=t.firstElementChild;c2;c2=c2.nextElementSibling){
    if(c2.classList&&c2.classList.contains("jhead"))head=c2;
    if(c2.classList&&c2.classList.contains("jinrow"))row=c2;
  }
  var scroll=document.createElement("div");
  scroll.className="jscroll";
  var node=head?head.nextSibling:t.firstChild;
  while(node){
    var next=node.nextSibling;
    if(node!==row)scroll.appendChild(node);
    node=next;
  }
  if(row)t.insertBefore(scroll,row);
  else t.appendChild(scroll);
}
if(typeof Pt==="function"){
  Pt=(function(orig){return function(){var r=orig.apply(this,arguments);try{jarvisScroll()}catch(e){}try{kcClampJarvis()}catch(e){}return r}})(Pt);
}
if(typeof gu==="function"){
  gu=(function(orig){return function(mesh,a0,a1,z0,z1,sz,col,ud,op){
    try{
      if(ud&&ud.kind==="trunk"){
        var tr=(z().trunks||[]).find(function(x){return x.id===ud.id});
        if(tr&&tr.linked)return;
      }
    }catch(e){}
    return orig.call(this,mesh,a0,a1,z0,z1,sz,col,ud,op);
  }})(gu);
}
