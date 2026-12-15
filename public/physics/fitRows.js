/* HUD helper: per-type breakdown of the fittings on the critical path (count, mean zeta, dp). */
window.__fitRows=function(crit){
  try{
    if(!crit||!crit.fit||!crit.fit.length||!window.JarvisPhys)return "";
    var s=JarvisPhys.summarize(crit.fit),names={bend:"bends","tee-branch":"tee branch","tee-straight":"tee straight",transition:"transitions"},h="";
    Object.keys(names).forEach(function(k){var t=s.byType[k];if(!t)return;h+='<span class="muted">\u2192 '+names[k]+' ('+t.n+', \u03B6 \u00D8 '+(t.sumZeta/t.n).toFixed(2)+')</span><b class="muted">'+t.dp.toFixed(1)+' Pa</b>'});
    return h;
  }catch(e){return ""}
};
