// Asset rolling plan: loads the saved plan and matches it to equipment by tag.
// Used by the Overview, the Asset plan page and the equipment cards.
(function(){
var KEY="plan-local",API="/.netlify/functions/api",P={rows:[],updated:0,source:"",mapping:null},idx={},LOCAL=false;
function norm(s){return String(s==null?"":s).toUpperCase().replace(/[^A-Z0-9]/g,"")}
function esc(s){return String(s==null?"":s).replace(/[&<>"]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]})}
function pin(){try{return(JSON.parse(localStorage.getItem("condmon-prefs")||"{}")).pin||(JSON.parse(localStorage.getItem("hvac-prefs")||"{}")).pin||""}catch(e){return""}}
function index(){idx={};P.rows.forEach(function(r){var k=norm(r.tag);if(k)(idx[k]=idx[k]||[]).push(r)})}
function req(method,body){return fetch(API+(method==="GET"?"?kind=plan":""),{method:method,headers:{"Content-Type":"application/json","x-team-pin":pin()},body:body?JSON.stringify(Object.assign({kind:"plan"},body)):undefined}).then(function(r){return r.json().catch(function(){return null}).then(function(j){if(r.ok&&(!j||!Array.isArray(j.rows))){var e=new Error("No server");e.status=404;throw e}if(!r.ok){var e2=new Error((j&&j.error)||("HTTP "+r.status));e2.status=r.status;throw e2}return j})})}
function noServer(e){return e.status===404||e.status===403||e.status===405||!e.status}
function localLoad(){try{var o=JSON.parse(localStorage.getItem(KEY)||"null");if(o&&Array.isArray(o.rows))P=o}catch(e){}index()}
function load(cb){req("GET").then(function(j){P=j;LOCAL=false;index()}).catch(function(e){if(noServer(e)){LOCAL=true;localLoad()}}).then(function(){if(cb)cb(P)})}
function save(rows,mapping,source){
 var done=function(j){P=j;index();return j};
 var loc=function(){var j={rows:rows,mapping:mapping,updated:Date.now(),source:source||""};try{localStorage.setItem(KEY,JSON.stringify(j))}catch(e){}LOCAL=true;return done(j)};
 if(LOCAL)return Promise.resolve(loc());
 return req("POST",{action:"setPlan",rows:rows,mapping:mapping,source:source||""}).then(done).catch(function(e){if(noServer(e))return loc();throw e})}
var DONE=/done|complete|closed|replaced|finished|implemented/i;
function status(r,now){now=now||new Date();var y=now.getFullYear();
 if(r.status&&DONE.test(r.status))return{k:"done",t:"Done"};
 if(r.due){var d=new Date(r.due+"T00:00:00"),days=Math.round((d-now)/864e5);
  if(days<0)return{k:"overdue",t:"Overdue by "+(-days)+" days"};if(days<=90)return{k:"soon",t:"Due in "+days+" days"};if(d.getFullYear()===y)return{k:"year",t:"Due "+r.due};return{k:"later",t:"Due "+r.due}}
 if(r.year!=null){if(r.year<y)return{k:"overdue",t:"Overdue ("+r.year+")"};if(r.year===y)return{k:"year",t:"Planned "+y};if(r.year===y+1)return{k:"next",t:"Planned "+r.year};return{k:"later",t:"Planned "+r.year}}
 return{k:"later",t:"No date"}}
var ORD={overdue:0,soon:1,year:2,next:3,later:4,done:5};
function rowsFor(tag){return idx[norm(tag)]||[]}
function line(tag){var rs=rowsFor(tag).map(function(r){return{r:r,s:status(r)}}).filter(function(x){return x.s.k!=="done"}).sort(function(a,b){return ORD[a.s.k]-ORD[b.s.k]});if(!rs.length)return"";var x=rs[0],c=x.s.k=="overdue"?"var(--bad)":x.s.k=="soon"||x.s.k=="year"?"var(--warn)":"var(--mute)";
 return'<br><span style="color:'+c+'">Plan: '+esc(x.r.action||"Planned work")+" · "+esc(x.s.t)+(x.r.cost!=null?" · "+Number(x.r.cost).toLocaleString():"")+(rs.length>1?" (+"+(rs.length-1)+" more)":"")+"</span>"}
function scan(items,units){var have={};units.forEach(function(u){have[norm(u.tag)]=u});
 var o={rows:P.rows.length,matched:0,unmatched:0,overdue:0,soon:0,year:0,next:0,cost:0,byYear:{},top:[],updated:P.updated};
 P.rows.forEach(function(r){var u=have[norm(r.tag)],s=status(r);if(u)o.matched++;else o.unmatched++;
  if(s.k==="done")return;var yr=r.year!=null?r.year:(r.due?+r.due.slice(0,4):null);if(yr!=null){var b=o.byYear[yr]=o.byYear[yr]||{n:0,cost:0};b.n++;b.cost+=r.cost||0}
  if(s.k==="overdue")o.overdue++;else if(s.k==="soon")o.soon++;else if(s.k==="year")o.year++;else if(s.k==="next")o.next++;
  if(yr===new Date().getFullYear())o.cost+=r.cost||0;
  if(u&&(s.k==="overdue"||s.k==="soon"))o.top.push({r:r,s:s,u:u})});
 o.top.sort(function(a,b){return ORD[a.s.k]-ORD[b.s.k]});
 o.top.slice(0,5).forEach(function(x){items.push({sev:x.s.k=="overdue"?1.2:.9,tag:x.s.k=="overdue"?"PLAN OVERDUE":"PLAN DUE SOON",cls:"warn",t:x.u.tag+" · "+(x.r.action||"Planned work"),d:x.s.t+(x.r.cost!=null?", budget "+Number(x.r.cost).toLocaleString():"")+". Open the Asset plan to review.",h:"plan.html"})});
 if(o.overdue+o.soon>5)items.push({sev:.8,tag:"PLAN",cls:"none",t:(o.overdue+o.soon-Math.min(5,o.top.length))+" more plan items overdue or due soon",d:"See the Asset plan page for the full list.",h:"plan.html"});
 return o}
window.PLANX={load:load,save:save,rowsFor:rowsFor,line:line,scan:scan,status:status,norm:norm,get:function(){return P},isLocal:function(){return LOCAL}};
})();
