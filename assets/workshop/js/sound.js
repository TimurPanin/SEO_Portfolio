(()=>{
'use strict';
const toggles=[...document.querySelectorAll('[data-workshop-sound]')];
const Ctx=window.AudioContext||window.webkitAudioContext;
const sr=24000,tau=2*Math.PI;
let ctx=null,master=null,on=false,wanted=false,request=0,previous=-1;
const buffers=new Map(),active=new Set();
const duration={ready:.14,lampOn:.105,lampOff:.10,monitor:.23,project:.085,place:.09};
function envelope(t,attack,decay){return t<0?0:Math.min(1,t/attack)*Math.exp(-t/decay);}
function tone(t,f,a,d,amp){return Math.sin(tau*f*t)*envelope(t,a,d)*amp;}
function sound(kind,t,broad,soft){
 switch(kind){
 case 'lampOn':return broad*.27*envelope(t,.0013,.008)+tone(t,175,.0018,.025,.21)+tone(t-.014,570,.0018,.014,.08);
 case 'lampOff':return broad*.20*envelope(t,.0013,.007)+tone(t,141,.0016,.024,.20)+tone(t-.011,410,.0012,.012,.07);
 case 'monitor':return tone(t,392,.012,.070,.19)+tone(t-.055,587.33,.012,.064,.13)+tone(t-.055,1174.66,.018,.041,.018);
 case 'project':return soft*.21*envelope(t,.0022,.010)+tone(t,290,.003,.022,.13)+tone(t-.008,465,.003,.020,.064);
 case 'place':return soft*.34*envelope(t,.0018,.012)+tone(t,118,.002,.025,.21)+tone(t,240,.003,.018,.063);
 case 'ready':return tone(t,440,.010,.043,.15)+tone(t-.04,659.25,.017,.041,.09);
 default:return 0;
 }
}
function create(kind){
 if(buffers.has(kind))return buffers.get(kind);
 const seconds=duration[kind];
 const clip=ctx.createBuffer(1,Math.ceil(sr*seconds),sr),data=clip.getChannelData(0);
 let seed=341341,u=0,v=0;
 for(let i=0;i<data.length;i++){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  const r=seed/2147483648-1;u+=.34*(r-u);v+=.075*(r-v);
  const t=i/sr;
  const tail=Math.min(1,Math.max(0,(seconds-t)/.018));
  data[i]=sound(kind,t,u,v)*tail;
 }
 buffers.set(kind,clip);return clip;
}
function play(kind){
 if(!on||document.hidden||ctx?.state!=='running'||!duration[kind])return;
 const t=ctx.currentTime;
 if(t-previous<.052)return;
 previous=t;
 const src=ctx.createBufferSource();src.buffer=create(kind);src.connect(master);active.add(src);
 src.onended=()=>{active.delete(src);src.disconnect();};src.start();
}
function sync(message=''){
 for(const b of toggles){
  b.setAttribute('aria-pressed',String(on));
  b.title=on?'Выключить звуки мастерской':'Включить звуки мастерской';
  b.querySelector('.sound-state').textContent=on?'Звук вкл.':'Звук выкл.';
 }
 document.getElementById('workshopSoundStatus').textContent=message;
}
function stop(){
 on=false;
 if(master&&ctx){master.gain.cancelScheduledValues(ctx.currentTime);master.gain.value=0;}
 for(const s of active){try{s.stop();}catch{}}
 active.clear();previous=-1;
}
async function toggle(){
 wanted=!wanted;
 const n=++request;
 if(!wanted){stop();sync();return;}
 if(!Ctx){wanted=false;sync('В этом браузере звуки недоступны.');return;}
 try{
  if(!ctx){ctx=new Ctx();master=ctx.createGain();master.gain.value=0;master.connect(ctx.destination);}
  if(ctx.state!=='running')await ctx.resume();
  if(n!==request||!wanted)return;
  if(ctx.state!=='running')throw Error('Audio context not ready');
  on=true;master.gain.value=.21;sync();play('ready');
 }catch{
  if(n!==request)return;
  wanted=false;stop();sync('Не удалось включить звук. Можно попробовать ещё раз.');
 }
}
for(const b of toggles)b.addEventListener('click',toggle);
window.workshopSound=play;
sync();
})();
