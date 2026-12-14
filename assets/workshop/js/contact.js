(()=>{
 const header=document.querySelector('#viewer .viewhead');
 const popup=document.getElementById('contactPanel'),open=document.getElementById('contactToggle');
 const cross=document.getElementById('contactClose'),input=document.getElementById('contactHandle'),status=document.getElementById('contactStatus');
 const viewer=document.getElementById('viewer');
 function show(on,restore=false){
  popup.hidden=!on;open.setAttribute('aria-expanded',String(on));
  if(on){status.textContent='';cross.focus({preventScroll:true});}
  else if(restore&&viewer.open)open.focus({preventScroll:true});
 }
 open.onclick=()=>show(popup.hidden,!popup.hidden);
 cross.onclick=()=>show(false,true);
 viewer.addEventListener('keydown',e=>{if(e.key==='Escape'&&!popup.hidden){e.preventDefault();e.stopImmediatePropagation();show(false,true);}},true);
 viewer.addEventListener('cancel',e=>{if(!popup.hidden){e.preventDefault();e.stopImmediatePropagation();show(false,true);}},true);
 viewer.addEventListener('close',()=>show(false));
 document.addEventListener('pointerdown',e=>{if(!popup.hidden&&!popup.contains(e.target)&&!open.contains(e.target))show(false);},true);
 document.getElementById('contactCopy').onclick=async()=>{
  let copied=false;
  try{if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(input.value);copied=true;}}catch{}
  if(!copied){input.focus({preventScroll:true});input.select();try{copied=document.execCommand('copy');}catch{}}
  status.textContent=copied?'Ник скопирован.':'Ник выделен. Скопируй его вручную.';
 };
 popup.querySelector('.contact-open').addEventListener('click',()=>show(false,true));
})();
