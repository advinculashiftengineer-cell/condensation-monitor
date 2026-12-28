// Status rules and demo data shared by the Pumps page, the Elevators page and the Overview.
// Units come from equipment.js (your Equipment List). Readings come from the server (or demo data).
(function(){
var WEEK=7*864e5,PT={t1:70,t2:85},ET={t1:35,t2:40};
function f(v){return v==null?"–":(+v).toFixed(1)}
function mk(){var o={lv:"ok",rec:[]};o.up=function(x){if(x=="bad"||(x=="warn"&&o.lv=="ok"))o.lv=x};return o}
function pump(u,arr){var r=arr[arr.length-1];
 if(!r)return{lv:"none",rec:["No reading yet. Add a reading to see the status."],r:null};
 var o=mk(),fire=!!u.fire,sump=u.grp==="Sewage and sump";
 if(r.st=="Fault / tripped"){o.up("bad");o.rec.push(fire?"Fire pump is faulted or tripped. This is a fire protection impairment: inform the supervisor and the fire safety officer now, check the controller alarm, power supply and driver, and do not leave the system without a working pump.":"Pump is faulted or tripped. Check the overload relay, motor insulation, power supply and any VFD fault code before resetting, and make sure the standby pump has started.")}
 if(r.st=="Under maintenance"){o.up(fire?"bad":"warn");o.rec.push(fire?"Fire pump is under maintenance, which is an impairment of the fire system. Record the expected return time and inform the fire safety officer.":"Pump is under maintenance. Record the expected return date and confirm the standby pump is available.")}
 if(r.st=="Defective"){o.up("bad");o.rec.push((fire?"Fire pump is defective, which is a fire protection impairment: inform the fire safety officer now. ":"Pump is defective. ")+"Raise a repair request, tag it out, make sure the standby pump is available, and add it to the asset rolling plan for repair or replacement.")}
 if(r.mo=="Off"){o.up(fire?"bad":"warn");o.rec.push(fire?"Fire pump controller is in Off. Return it to Auto so the pump starts on a pressure drop.":"Pump is switched Off. Confirm this is intended and note the reason.")}
 if(r.mo=="Hand"){o.up("warn");o.rec.push(fire?"Fire pump is in Hand. It will not start automatically on a pressure drop. Return it to Auto after the check.":"Pump is in Hand, which bypasses automatic control. Return it to Auto after the check.")}
 if(sump){if(r.lv=="High"&&r.st!="Running"){o.up("bad");o.rec.push("Sump level is high and the pump is not running. Check the float switch, the pump and the control panel at once, and prepare a portable pump if needed to prevent flooding.")}
  else if(r.lv=="High"){o.up("warn");o.rec.push("Sump level is high while the pump is running. Check that it is pumping down, and look for a blocked discharge or a partly blocked impeller.")}
  else if(r.lv=="Low"&&r.st=="Running"){o.up("warn");o.rec.push("Sump level is low while the pump is running. Check the float switch to avoid dry running.")}}
 if(r.tp!=null){if(r.tp>=PT.t2){o.up("bad");o.rec.push("Motor temperature is "+f(r.tp)+" °C, above the alarm limit of "+PT.t2+" °C. Stop the pump if it is safe to do so, check the bearings, cooling and load, and start the standby pump.")}
  else if(r.tp>=PT.t1){o.up("warn");o.rec.push("Motor temperature is "+f(r.tp)+" °C, above the watch limit of "+PT.t1+" °C. Check ventilation, bearing lubrication and the motor current.")}}
 if(fire){var tested=arr.some(function(x){return x.mo=="Test run"&&Date.now()-x.t<WEEK});
  if(!tested){o.up("warn");o.rec.push("No weekly test run is logged in the last 7 days. Run the fire pump on test (Test run), record pressure and amps, and log it here.")}}
 if(!o.rec.length)o.rec.push(r.st=="Standby"||r.st=="Stopped"?"Pump is on standby. Confirm it is the standby unit of a duty and standby pair, and test it at your planned interval.":"Pump is normal. Keep logging at your usual rounds.");
 return{lv:o.lv,rec:o.rec,r:r}}
function elev(u,arr){var r=arr[arr.length-1];
 if(!r)return{lv:"none",rec:["No reading yet. Add a reading to see the status."],r:null};
 var o=mk(),svc=u.type==="Service elevator";
 if(r.st=="Out of service"){o.up("bad");o.rec.push("Elevator is out of service. Put a notice at the landings, inform the building manager and the elevator contractor, and record the fault code and the time."+(svc?" Plan deliveries and waste handling around the outage.":" Check that the other passenger elevators can serve the peak hours."))}
 if(r.st=="Under maintenance"){o.up("warn");o.rec.push("Elevator is under maintenance. Record the expected return time and put a notice at the landings.")}
 if(r.st=="Defective"){o.up("bad");o.rec.push("Elevator is defective. Put a notice at the landings, raise a repair request with the elevator contractor, and add it to the asset rolling plan for repair or replacement.")}
 if(r.st=="Shutdown"){o.up("warn");o.rec.push("Elevator is shut down (fire, energy or other reason). Record the reason and when it will return.")}
 if(r.mo=="Fire service"){o.up("bad");o.rec.push("Elevator is in fire service mode. Check the fire alarm panel and reset to normal only after the fire alarm is cleared.")}
 if(r.mo=="Inspection"){o.up("warn");o.rec.push("Elevator is in Inspection mode (technician control). Return it to Normal after the work.")}
 if(r.mo=="Independent"){o.rec.push("Elevator is on Independent service. Return it to Normal when done.")}
 if(r.tp!=null){if(r.tp>=ET.t2){o.up("bad");o.rec.push("Machine room temperature is "+f(r.tp)+" °C, above the alarm limit of "+ET.t2+" °C. Check the machine room ventilation and AC, because overheating trips the drive and shortens its life.")}
  else if(r.tp>=ET.t1){o.up("warn");o.rec.push("Machine room temperature is "+f(r.tp)+" °C, above the watch limit of "+ET.t1+" °C. Check the machine room ventilation and AC.")}}
 if(!o.rec.length)o.rec.push("Elevator is in normal service. Keep logging at your usual rounds.");
 return{lv:o.lv,rec:o.rec,r:r}}
// Sample readings used only in demo mode (no server).
function demo(kind){var key=kind+"-local";
 try{var o=JSON.parse(localStorage.getItem(key)||"null");if(o&&o.data)return o}catch(e){}
 var list=(window.EQUIP&&EQUIP[kind=="pump"?"pumps":"elevators"])||[],o={data:{},techs:["Technician 1","Technician 2"]},NOW=Date.now();
 list.forEach(function(u,k){if(k%3==2&&kind=="pump")return;o.data[u.id]=[];
  for(var i=0;i<8;i++){var r={t:NOW-(7-i)*36e5*3,by:"Sample",sh:"First",rm:""};
   if(kind=="pump"){r.st=(k%4==1)?"Standby":"Running";r.mo="Auto";r.psi=u.fire?null:+(60+4*Math.sin(i+k)).toFixed(1);r.a=+(18+2*Math.sin(i/2+k)).toFixed(1);r.tp=+(52+6*Math.sin(i/3+k)).toFixed(1);r.lv=u.grp==="Sewage and sump"?"Normal":""}
   else{r.st="In service";r.mo="Normal";r.tp=+(30+2*Math.sin(i/2+k)).toFixed(1)}
   o.data[u.id].push(r)}});

 var set=function(id,fn){var a=o.data[id];if(a)fn(a[a.length-1])};
 if(kind=="pump"){set("pmp-0001",function(r){r.mo="Test run"});set("pmp-0003",function(r){r.st="Fault / tripped"});set("pmp-0029",function(r){r.lv="High";r.st="Stopped"});set("pmp-0031",function(r){r.tp=88})}
 else{set("elv-011",function(r){r.st="Out of service"});set("elv-013",function(r){r.st="Under maintenance"});set("elv-015",function(r){r.tp=37})}
 try{localStorage.setItem(key,JSON.stringify(o))}catch(e){}return o}
window.EQR={pump:pump,elev:elev,demo:demo,PT:PT,ET:ET};
})();
