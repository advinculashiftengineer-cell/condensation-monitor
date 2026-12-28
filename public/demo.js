// Sample data used only in demo mode (no server found). Saved in this browser only.
(function(){
var NOW=Date.now();
function cond(){var defs=[["Lobby",24,55,2,null],["Basement Parking",27,78,2.5,22],["Chiller Plant Room",26,68,2,21.5],["Amenity Deck",29,72,3,25]],o={locs:[],data:{},techs:["Technician 1","Technician 2"]};
 defs.forEach(function(d,k){var id="l"+k;o.locs.push({id:id,name:d[0]});o.data[id]=[];
  for(var i=0;i<24;i++){var n=Math.sin(i*12.9898+k*7.1)*0.4,T=d[1]+d[3]*Math.sin((i-8)/24*2*Math.PI)+n,RH=Math.max(30,Math.min(98,d[2]-2.2*(T-d[1])+n*3+(k==1&&i>16?i-16:0)));
   o.data[id].push({t:NOW-(23-i)*36e5,T:+T.toFixed(1),RH:+RH.toFixed(1),S:d[4]==null?null:+(d[4]+n*0.5).toFixed(1),by:"Sample",sh:"First",ac:"",as:"Operating"})}});
 var a=o.data.l1,b=a[a.length-1];b.ac="AC-B1-03";b.as="Defective";a=o.data.l3;b=a[a.length-1];b.ac="AC-L3-01";b.as="Energy savings shutdown";return o}
function hvac(){var defs=[["Fresh air fan","FAF-01","Roof",1,1,0,0],["Kitchen exhaust fan","KEF-01","Kitchen",1,1,0,0],["Toilet exhaust fan","TEF-01","Amenity floor",1,1,0,0],["Supply fan","SF-01","Mechanical room",1,1,0,0],["Basement exhaust fan","BEF-B1-01","Basement 1",1,1,1,1],["Jet fan","JF-B1-01","Basement 1",1,1,1,1],["Pressurization blower","PB-01","Stair 1",0,0,0,0],["Smoke extraction fan","SEF-01","Roof",0,0,0,0]],
 o={units:[],data:{},techs:["Technician 1","Technician 2"],lim:{co1:25,co2:50,t1:35,t2:40}};
 defs.forEach(function(d,k){var id="u"+k;o.units.push({id:id,type:d[0],tag:d[1],area:d[2],name:"",vfd:!!d[3],timer:!!d[4],tsens:!!d[5],csens:!!d[6],on:"06:00",off:"22:00"});o.data[id]=[];
  for(var i=0;i<12;i++){var fls=!d[3],co=d[6]?12+10*Math.sin(i/2+k)+(k==4&&i>8?(i-8)*9:0):null;
   o.data[id].push({t:NOW-(11-i)*36e5,by:"Sample",sh:"First",st:fls?"Stopped":"Running",mo:fls?"Auto (fire alarm)":"Auto / VFD",hz:d[3]?+(35+8*Math.sin(i/3)).toFixed(1):null,a:null,tp:d[5]?+(30+3*Math.sin(i/4)).toFixed(1):null,co:co==null?null:+co.toFixed(1),rm:""})}});
 var a=o.data.u1,r=a[a.length-1];r.st="Fault / tripped";r.hz=0;a=o.data.u2;r=a[a.length-1];r.st="Under maintenance";return o}
window.DEMO={load:function(kind){var key=kind=="hvac"?"hvac-local":"cond-local";
 try{var o=JSON.parse(localStorage.getItem(key)||"null");if(o&&(o.locs||o.units))return o}catch(e){}
 var n=kind=="hvac"?hvac():cond();try{localStorage.setItem(key,JSON.stringify(n))}catch(e){}return n}};
})();
