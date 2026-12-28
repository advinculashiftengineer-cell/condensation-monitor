// Generic monitor page for equipment from the Equipment List (pumps, elevators).
// Page sets window.CFG before loading this file.
(function(){
var C=window.CFG,KEY=C.kind+"-prefs",API="/.netlify/functions/api",PIN="",LOCAL=false,S={data:{},techs:[],extra:[]},OPEN={},GOPEN={},PRINTING=false,MANUAL=false;
var BASE=(window.EQUIP&&EQUIP[C.list])||[],LIST=BASE.slice(),DELP=false;
var ETYPES=C.kind=="pump"?["Fire pump","Jockey pump","Transfer pump","Booster pump","Irrigation pump","UV sterilizer","Sewage pump","Sump pit pump","Elevator sump pump","Jacuzzi pump","Pool pump","Water feature pump","Other pump"]:["Passenger elevator","Service elevator","Other elevator"];
var EGROUPS=["Fire protection","Domestic water","Sewage and sump","Pool and water features","Other"];
function warn(m){setSync(m,1);try{alert(m)}catch(e){}}
function $(i){return document.getElementById(i)}
function g(i){var v=parseFloat($(i).value);return isNaN(v)?null:v}
function f(v){return v==null?"–":(+v).toFixed(1)}
function esc(s){return String(s==null?"":s).replace(/[&<>"]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]})}
function dt(t){return new Date(t).toLocaleString([],{day:"2-digit",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"})}
function grp(u){return C.groupBy==="grp"?u.grp:u.type}
function save(){try{localStorage.setItem(KEY,JSON.stringify({pin:PIN,tech:S.tech,shift:S.shift,st:S.st||{}}))}catch(e){}}
function lsave(){try{localStorage.setItem(C.kind+"-local",JSON.stringify({data:S.data,techs:S.techs,extra:S.extra}))}catch(e){}}
function prefs(){try{var p=JSON.parse(localStorage.getItem(KEY)||"{}");PIN=p.pin||(JSON.parse(localStorage.getItem("condmon-prefs")||"{}")).pin||"";S.tech=p.tech;S.shift=p.shift;S.st=p.st||{}}catch(e){}}
function api(m,b){return fetch(API+(m==="GET"?"?kind="+C.kind:""),{method:m,headers:{"Content-Type":"application/json","x-team-pin":PIN},body:b?JSON.stringify(Object.assign({kind:C.kind},b)):undefined}).then(function(r){return r.json().catch(function(){return{__nojson:1}}).then(function(j){if(r.ok&&j&&j.__nojson){var e2=new Error("No server");e2.status=404;throw e2}if(!r.ok){var e=new Error(j.error||("HTTP "+r.status));e.status=r.status;throw e}return j})})}
function call(m,b){return api(m,b).catch(function(e){if(e.status===401){var p=prompt("Enter the team PIN");if(p!==null){PIN=p.trim();save();["condmon-prefs","hvac-prefs"].forEach(function(k){try{var o=JSON.parse(localStorage.getItem(k)||"{}");o.pin=PIN;localStorage.setItem(k,JSON.stringify(o))}catch(x){}});return api(m,b)}}throw e})}
function setSync(t,err){$("sync").textContent=t;$("sync").style.color=err?"var(--bad)":"var(--mute)"}
function apply(db){S.data=db.data||{};S.techs=db.techs||[];S.extra=db.extra||[];LIST=BASE.concat(S.extra);render()}
function local(b){if(b.action=="addReading"){var a=S.data[b.unitId]=S.data[b.unitId]||[];a.push(b.reading);a.sort(function(x,y){return x.t-y.t})}
 else if(b.action=="addUnit"){var u=Object.assign({},b.unit);u.id=(C.kind=="pump"?"pmp-x":"elv-x")+Date.now().toString(36)+Math.random().toString(36).slice(2,5);u.fire=u.type=="Fire pump"||u.type=="Jockey pump";u.custom=true;S.extra.push(u);S.data[u.id]=[]}
 else if(b.action=="delUnit"){S.extra=S.extra.filter(function(x){return x.id!==b.id});delete S.data[b.id]}
 else if(b.action=="addTech"){if(S.techs.indexOf(b.name)<0)S.techs.push(b.name)}
 else if(b.action=="delTech"){S.techs=S.techs.filter(function(n){return n!==b.name})}
 lsave();return S}
function push(b){setSync("Saving...");var p=LOCAL?Promise.resolve(local(b)):call("POST",b);return p.then(function(db){apply(db);setSync(LOCAL?"Demo mode: saved in this browser only":"Saved "+new Date().toLocaleTimeString());return true}).catch(function(e){setSync("Not saved: "+e.message,1);warn("Not saved: "+e.message);return false})}
function demo(){var o=EQR.demo(C.kind);S.data=o.data;S.techs=o.techs||[];S.extra=o.extra||[];LIST=BASE.concat(S.extra)}
function pull(){return call("GET").then(function(db){LOCAL=false;apply(db);setSync("Synced "+new Date().toLocaleTimeString())}).catch(function(e){if(e.status===404||e.status===403||e.status===405||(!e.status&&navigator.onLine!==false)){LOCAL=true;demo();render();setSync("Demo mode: no server found, so sample data is saved in this browser only")}else setSync("Could not load data: "+e.message,1)})}
function unit(id){return LIST.filter(function(u){return u.id===id})[0]}
function modes(u){return C.kind=="pump"?(u&&u.fire?["Auto","Hand","Off","Test run"]:["Auto","Hand","Off"]):C.modes}
function onUnit(){var u=unit($("ru").value);var m=modes(u),c=$("rmo").value;$("rmo").innerHTML=m.map(function(x){return"<option>"+x+"</option>"}).join("");if(m.indexOf(c)>=0)$("rmo").value=c;
 if(C.kind=="pump"){$("rlv").classList.toggle("hide",!(u&&u.grp==="Sewage and sump"));$("rpsi").classList.toggle("hide",!!(u&&u.type==="UV sterilizer"))}}
function render(){var cur=$("ru").value,groups={},seen=[];
 LIST.forEach(function(u){if(!groups[grp(u)]){groups[grp(u)]=[];seen.push(grp(u))}groups[grp(u)].push(u)});
 $("ru").innerHTML='<option value="">Choose '+C.noun+'</option>'+seen.map(function(k){return'<optgroup label="'+esc(k)+'">'+groups[k].map(function(u){return'<option value="'+u.id+'">'+esc(u.tag)+(u.area?" · "+esc(u.area):"")+'</option>'}).join("")+'</optgroup>'}).join("");$("ru").value=cur;
 var ftc=$("ft").value;$("ft").innerHTML='<option value="">All '+C.groupLabel+'</option>'+seen.map(function(k){return"<option>"+esc(k)+"</option>"}).join("");$("ft").value=ftc;
 var q=$("fq").value.trim().toLowerCase(),fT=$("ft").value,fL=$("fl").value,FILT=!!(q||fT||fL);
 var te=$("rb"),tc=te.value||S.tech||"";te.innerHTML='<option value="">Technician</option>'+(S.techs||[]).slice().sort().map(function(n){return'<option'+(n===tc?" selected":"")+'>'+esc(n)+'</option>'}).join("");
 if(!$("rsh").value&&S.shift)$("rsh").value=S.shift;
 $("teamlist").innerHTML=(S.techs||[]).map(function(n,i){return'<span class="chip">'+esc(n)+' <a onclick="EQM.delTech('+i+')">&times;</a></span>'}).join("")||'<span class="sub">No technicians yet.</span>';
 var dv=$("eqdel").value;$("eqdel").innerHTML='<option value="">Choose added equipment</option>'+S.extra.map(function(u){return'<option value="'+u.id+'">'+esc(u.tag)+'</option>'}).join("");$("eqdel").value=dv;
 onUnit();
 var cnt={ok:0,warn:0,bad:0,none:0},up=0,cards={},gc={},lg=[],rows="";
 LIST.forEach(function(u){var arr=S.data[u.id]||[],e=EQR[C.kind](u,arr),r=e.r;cnt[e.lv]++;if(r&&C.up.indexOf(r.st)>=0)up++;arr.forEach(function(x){lg.push({u:u,r:x})});
  var lab={ok:"OK",warn:"WATCH",bad:"ALARM",none:"NO READING"}[e.lv];
  var cd='<details class="card" data-id="'+u.id+'"'+(OPEN[u.id]||PRINTING?" open":"")+'><summary><div class="top"><h2><span class="chev">&#9656;</span>'+esc(u.tag)+'</h2><span style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end">'+(r?'<span class="badge '+(C.up.indexOf(r.st)>=0?"ok":(r.st=="Standby"||r.st=="Stopped")?"none":r.st=="Fault / tripped"||r.st=="Out of service"||r.st=="Defective"?"bad":"warn")+'">'+esc(r.st)+'</span>':"")+'<span class="badge '+e.lv+'">'+lab+'</span></span></div><div class="sub">'+esc(u.type)+" · "+esc(u.area||"")+'</div><div class="sub">'+esc(u.name||"")+'</div><div class="sub">'+esc([u.brand,u.model,u.rate].filter(Boolean).join(" · "))+(u.served&&u.served!==u.name?" · serves "+esc(u.served):"")+(u.spec?'<br>'+esc(u.spec):"")+(u.note?'<br>Check: '+esc(u.note):"")+(window.PLANX?PLANX.line(u.tag):"")+'</div>'+
   (r?'<div class="sub" style="margin-top:4px">'+esc(r.mo||"")+(r.psi!=null?" · "+f(r.psi)+" PSI":"")+(r.a!=null?" · "+f(r.a)+" A":"")+(r.tp!=null?" · "+f(r.tp)+" °C":"")+(r.lv?" · sump "+esc(r.lv):"")+'<br>Read '+dt(r.t)+" by "+esc(r.by||"n/a")+(r.sh?" ("+r.sh+" shift)":"")+'</div>':"")+'</summary><div class="body">'+qf(u,r)+'<h3 style="margin:6px 0 0">Insights &amp; recommendations</h3><ul>'+e.rec.map(function(x){return"<li>"+esc(x)+"</li>"}).join("")+'</ul></div></details>';
  var hit=!q||[u.tag,u.area,u.name,u.type,u.brand,u.model,u.served].join(" ").toLowerCase().indexOf(q)>=0;
  if(hit&&(!fT||grp(u)===fT)&&(!fL||e.lv===fL)){(cards[grp(u)]=cards[grp(u)]||[]).push(cd);var c=gc[grp(u)]=gc[grp(u)]||{n:0,bad:0,warn:0};c.n++;if(e.lv=="bad")c.bad++;else if(e.lv=="warn")c.warn++}
  if(r)rows+='<tr><td>'+esc(u.tag)+'</td><td>'+esc(u.type)+'</td><td>'+esc(u.area||"")+'</td><td>'+esc(r.st)+'</td><td>'+esc(r.mo||"")+'</td>'+(C.kind=="pump"?'<td>'+f(r.psi)+'</td><td>'+f(r.a)+'</td>':"")+'<td>'+f(r.tp)+'</td><td>'+lab+'</td><td>'+dt(r.t)+'</td><td>'+esc(r.by||"")+'</td><td>'+esc(r.sh||"")+'</td></tr>'});
 $("grid").innerHTML=seen.filter(function(k){return cards[k]}).map(function(k){var c=gc[k];return'<details class="card grp" data-g="'+esc(k)+'"'+(GOPEN[k]||PRINTING||FILT||c.bad?" open":"")+'><summary><span><span class="chev">&#9656;</span>'+esc(k)+' <span class="sub">('+c.n+')</span></span><span>'+(c.bad?'<span class="badge bad">'+c.bad+' alarm</span> ':"")+(c.warn?'<span class="badge warn">'+c.warn+' watch</span>':"")+'</span></summary><div class="grid">'+cards[k].join("")+'</div></details>'}).join("")||'<div class="card">No '+C.noun+'s match the filter.</div>';
 $("kpis").innerHTML=[[LIST.length,"Units"],[up,C.upLabel],[cnt.none,"No reading"],[cnt.ok,"OK"],[cnt.warn,"Watch"],[cnt.bad,"Alarm"]].map(function(k){return'<div class="card kpi"><b>'+k[0]+'</b><span>'+k[1]+'</span></div>'}).join("");
 $("sum").innerHTML="<h3>Overall</h3>"+(cnt.bad?"<b>"+cnt.bad+" unit"+(cnt.bad>1?"s":"")+" in alarm.</b> Open the cards marked ALARM for the recommended actions.":cnt.warn?"<b>No alarms, "+cnt.warn+" to watch.</b>":cnt.ok?"<b>All units with readings are OK.</b> "+cnt.none+" have no reading yet.":"No readings yet. Add a reading to start.");
 lg.sort(function(a,b){return b.r.t-a.r.t});
 $("log").innerHTML='<h3>Reading log</h3>'+(lg.length?'<div class="sc"><table><tr><th>Date &amp; time</th><th>Unit</th><th>Status</th><th>Mode</th>'+(C.kind=="pump"?"<th>PSI</th><th>Amps</th><th>Level</th>":"")+'<th>Temp</th><th>By</th><th>Shift</th><th>Remarks</th></tr>'+lg.slice(0,15).map(function(e){var r=e.r;return'<tr><td>'+dt(r.t)+'</td><td>'+esc(e.u.tag)+'</td><td>'+esc(r.st)+'</td><td>'+esc(r.mo||"")+'</td>'+(C.kind=="pump"?'<td>'+f(r.psi)+'</td><td>'+f(r.a)+'</td><td>'+esc(r.lv||"")+'</td>':"")+'<td>'+f(r.tp)+'</td><td>'+esc(r.by||"")+'</td><td>'+esc(r.sh||"")+'</td><td>'+esc(r.rm||"")+'</td></tr>'}).join("")+'</table></div>':'<p>No readings yet.</p>');
 $("printrep").innerHTML='<h2>'+esc(C.title)+' report</h2><p>Printed '+dt(Date.now())+'</p><div class="sc"><table><tr><th>Tag</th><th>Type</th><th>Area</th><th>Status</th><th>Mode</th>'+(C.kind=="pump"?"<th>PSI</th><th>Amps</th>":"")+'<th>Temp °C</th><th>Level</th><th>Date &amp; time</th><th>By</th><th>Shift</th></tr>'+rows+'</table></div><div class="sig"><div>Prepared by</div><div>Reviewed by</div></div>'}
function qf(u,r){var st=[].map.call($("rst").options,function(o){return o.text}),ms=modes(u);
 return '<div class="noprint" style="margin-top:10px"><div class="sub" style="margin-bottom:4px">Update actual status</div><div class="row"><select id="qs-'+u.id+'">'+st.map(function(x){return'<option'+(r&&r.st===x?' selected':'')+'>'+esc(x)+'</option>'}).join("")+'</select><select id="qm-'+u.id+'">'+ms.map(function(x){return'<option'+(r&&r.mo===x?' selected':'')+'>'+esc(x)+'</option>'}).join("")+'</select></div><div class="row"><select id="qsh-'+u.id+'" title="Shift" onchange="EQM.qShift(\''+u.id+'\')"><option value="">Shift</option>'+["First","Second","Third"].map(function(x){return'<option value="'+x+'"'+(S.shift===x?' selected':'')+'>'+x+' shift</option>'}).join("")+'</select><select id="qb-'+u.id+'" title="Technician" onchange="EQM.qTech(\''+u.id+'\')"><option value="">Technician</option>'+(S.techs||[]).slice().sort().map(function(n){var c=(S.st||{})[S.shift]||S.tech||"";return'<option'+(n===c?' selected':'')+'>'+esc(n)+'</option>'}).join("")+'</select><button onclick="EQM.quick(\''+u.id+'\')">Save status</button><button class="ghost" onclick="EQM.fill(\''+u.id+'\')">Add reading</button></div></div>'}
function fill(id){var s=$("qs-"+id),m=$("qm-"+id);$("ru").value=id;onUnit();if(s)$("rst").value=s.value;if(m)$("rmo").value=m.value;openRead();var i=C.kind=="pump"?$("rpsi"):$("rt");if(i&&i.offsetParent)i.focus({preventScroll:true})}
 function quick(id){var u=unit(id),by=($("qb-"+id)||{}).value||$("rb").value||S.tech,sh=($("qsh-"+id)||{}).value||$("rsh").value||S.shift;
 if(!u)return;if(!by||!sh){warn("Select the shift and technician first.");return}
 S.tech=by;S.shift=sh;(S.st=S.st||{})[sh]=by;save();
 var r={t:Date.now(),st:$("qs-"+id).value,mo:$("qm-"+id).value,tp:null,rm:"Status update",by:by,sh:sh};
 if(C.kind=="pump"){r.psi=null;r.a=null;r.lv=""}
 OPEN[id]=true;push({action:"addReading",unitId:id,reading:r})}
function qShift(id){var sh=$("qsh-"+id).value,n=(S.st||{})[sh];S.shift=sh;if(sh&&n&&(S.techs||[]).indexOf(n)>=0)$("qb-"+id).value=n;save()}
function qTech(id){var sh=$("qsh-"+id).value,n=$("qb-"+id).value;S.tech=n;if(sh&&n){S.st=S.st||{};S.st[sh]=n}save()}
function onShift(){var sh=$("rsh").value,n=(S.st||{})[sh];S.shift=sh;if(sh&&n&&(S.techs||[]).indexOf(n)>=0)$("rb").value=n;S.tech=$("rb").value||S.tech;save()}
function onTech(){var sh=$("rsh").value,n=$("rb").value;S.tech=n;if(sh&&n){S.st=S.st||{};S.st[sh]=n}save()}
function addReading(){var id=$("ru").value,u=unit(id),by=$("rb").value,sh=$("rsh").value;
 if(!u){warn("Choose the "+C.noun+".");return}if(!by||!sh){warn("Select the shift and the technician.");return}
 var r={t:$("rd").value?new Date($("rd").value).getTime():Date.now(),st:$("rst").value,mo:$("rmo").value,tp:g("rt"),rm:$("rr").value.trim(),by:by,sh:sh};
 if(isNaN(r.t))r.t=Date.now();
 if(C.kind=="pump"){r.psi=g("rpsi");r.a=g("ra");r.lv=u.grp==="Sewage and sump"?$("rlv").value:""}
 S.tech=by;S.shift=sh;(S.st=S.st||{})[sh]=by;save();
 push({action:"addReading",unitId:id,reading:r}).then(function(ok){if(ok){["rpsi","ra","rt","rr"].forEach(function(i){if($(i))$(i).value=""});MANUAL=false;tick();closeRead()}})}
function addEquip(){var u={type:$("eqt").value,tag:$("eqtag").value.trim(),area:$("eqarea").value.trim(),name:$("eqname").value.trim(),brand:$("eqbrand").value.trim(),rate:$("eqrate").value.trim()};
 if(C.kind=="pump")u.grp=$("eqg").value;
 if(!u.tag){warn("Enter the equipment tag.");return}
 if(LIST.some(function(x){return x.tag.toLowerCase()===u.tag.toLowerCase()})){warn("That tag already exists.");return}
 push({action:"addUnit",unit:u}).then(function(ok){if(ok){["eqtag","eqarea","eqname","eqbrand","eqrate"].forEach(function(i){$(i).value=""})}})}
function delEquip(){var id=$("eqdel").value,u=S.extra.filter(function(x){return x.id===id})[0];if(!u){warn("Choose the added equipment to delete.");return}
 if(!DELP){DELP=true;$("eqdelb").textContent="Click again to confirm";setTimeout(function(){DELP=false;$("eqdelb").textContent="Delete"},4000);return}
 DELP=false;$("eqdelb").textContent="Delete";push({action:"delUnit",id:id})}
function buildAdd(){var h='<div class="card"><h3>Add equipment</h3><div class="row"><select id="eqt">'+ETYPES.map(function(t){return"<option>"+t+"</option>"}).join("")+'</select>'+(C.kind=="pump"?'<select id="eqg">'+EGROUPS.map(function(t){return"<option>"+t+"</option>"}).join("")+'</select>':"")+'</div>'+
 '<div class="row"><input id="eqtag" placeholder="Tag e.g. '+(C.kind=="pump"?"TP-3-1":"PE-7")+'"><input id="eqarea" placeholder="Location / area"></div><div class="row"><input id="eqname" placeholder="Name or description (optional)"><input id="eqbrand" placeholder="Brand"><input id="eqrate" placeholder="Rating e.g. 5.5 kW / 7.5 HP"></div><div class="row"><button onclick="EQM.addEquip()">Add equipment</button></div>'+
 '<h3 style="margin-top:12px">Delete added equipment</h3><div class="row"><select id="eqdel"></select><button id="eqdelb" class="ghost" style="color:var(--bad)" onclick="EQM.delEquip()">Delete</button></div><p class="sub">Only equipment added here can be deleted. Equipment from the Equipment List stays.</p></div>';
 document.querySelector(".tools").insertAdjacentHTML("beforeend",h);
 var st=document.createElement("style");st.textContent=".rpop{display:none}.rpop.open{display:block;position:fixed;z-index:60;top:50%;left:50%;transform:translate(-50%,-50%);width:min(560px,94vw);max-height:90vh;overflow:auto;box-shadow:0 12px 40px rgba(0,0,0,.4)}#rpback{display:none;position:fixed;inset:0;z-index:55;background:rgba(0,0,0,.5)}#rpback.open{display:block}";document.head.appendChild(st);
 var card=document.querySelector(".tools .card");card.classList.add("rpop");card.insertAdjacentHTML("afterbegin",'<button class="ghost" style="float:right" onclick="EQM.closeRead()">Close</button>');
 document.body.insertAdjacentHTML("beforeend",'<div id="rpback" onclick="EQM.closeRead()"></div>');
 
 document.addEventListener("keydown",function(e){if(e.key==="Escape")closeRead()})}
function openRead(){document.querySelector(".rpop").classList.add("open");$("rpback").classList.add("open")}
function closeRead(){var c=document.querySelector(".rpop");if(c)c.classList.remove("open");if($("rpback"))$("rpback").classList.remove("open")}
function addTech(){var v=$("tn").value.trim();if(v)push({action:"addTech",name:v}).then(function(ok){if(ok)$("tn").value=""})}
function delTech(i){var n=S.techs[i];if(n&&confirm("Remove "+n+"? Past readings keep the name."))push({action:"delTech",name:n})}
function exportCsv(){var rows=[["Date","Time","Tag","Type","Area","Status","Mode"].concat(C.kind=="pump"?["PSI","Amps","Sump level"]:[],["Temp C","Shift","Technician","Remarks"])];
 LIST.forEach(function(u){(S.data[u.id]||[]).forEach(function(r){var d=new Date(r.t);rows.push([d.toLocaleDateString(),d.toLocaleTimeString(),u.tag,u.type,u.area||"",r.st,r.mo||""].concat(C.kind=="pump"?[r.psi==null?"":r.psi,r.a==null?"":r.a,r.lv||""]:[],[r.tp==null?"":r.tp,r.sh||"",r.by||"",r.rm||""]))})});
 var csv=rows.map(function(r){return r.map(function(v){return'"'+String(v).replace(/"/g,'""')+'"'}).join(",")}).join("\r\n"),a=document.createElement("a");a.href=URL.createObjectURL(new Blob([csv],{type:"text/csv"}));a.download=C.kind+"-readings.csv";a.click()}
function doPrint(){try{window.print()}catch(e){warn("Use your browser's Print (Ctrl/Cmd+P).")}}
function tick(){var d=new Date();$("clock").textContent=d.toLocaleString([],{weekday:"short",day:"2-digit",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit",second:"2-digit"});if(!MANUAL){var o=new Date(d.getTime()-d.getTimezoneOffset()*6e4).toISOString().slice(0,16);if($("rd").value!==o)$("rd").value=o}}
window.EQM={qShift:qShift,qTech:qTech,openRead:openRead,closeRead:closeRead,addEquip:addEquip,delEquip:delEquip,fill:fill,quick:quick,render:render,onUnit:onUnit,onShift:onShift,onTech:onTech,addReading:addReading,addTech:addTech,delTech:delTech,exportCsv:exportCsv,doPrint:doPrint,now:function(){MANUAL=false;tick()}};
buildAdd();prefs();$("rd").addEventListener("input",function(){MANUAL=true});tick();setInterval(tick,1000);render();pull();setInterval(pull,60000);
document.addEventListener("visibilitychange",function(){if(!document.hidden)pull()});
$("grid").addEventListener("toggle",function(e){if(PRINTING)return;var d=e.target;if(d.dataset&&d.dataset.id)OPEN[d.dataset.id]=d.open;if(d.dataset&&d.dataset.g)GOPEN[d.dataset.g]=d.open},true);
window.addEventListener("beforeprint",function(){PRINTING=true;render()});window.addEventListener("afterprint",function(){setTimeout(function(){PRINTING=false;render()},400)});
})();
