const $=id=>document.getElementById(id);
const projects=CONTENT.projects, labels=['Техничка','Семантика','Словарь','Пример технического аудита'];
const personal=[
 {lead:'Я сделал Clayler, чтобы находить битые ссылки, дубли и ошибки в метатегах без ручного обхода сайта.',made:'Написал краулер на Python и собрал браузерный интерфейс.',result:'По отчёту вижу, какие страницы исправить в первую очередь.'},
 {lead:'Собрал инструмент, который превращает фрагмент стрима в вертикальный ролик с субтитрами.',made:'Связал локальное распознавание речи с FFmpeg для нарезки и монтажа.',result:'Получаю ролик 9:16 с субтитрами без ручной расшифровки.'},
 {lead:'Делаю ATLAS, чтобы читать японские реплики на русском прямо в игре.',made:'Добавил подстановку перевода по совпадению, шаблону и контексту.',result:'Могу править реплики в редакторе и использовать перевод повторно.'},
 {lead:'Сделал приложение, чтобы выбирать качество видео и скачивать его без терминала.',made:'Собрал интерфейс на Tkinter для yt-dlp и добавил проверку ссылок.',result:'В одном окне выбираю формат, место сохранения и вижу ход загрузки.'},
 {lead:'Собрал учебную конфигурацию, чтобы разобраться, как 1С ведёт остатки товаров.',made:'Настроил поступление, продажи, перемещение и списание.',result:'Могу проверить остатки по складам и собрать складской отчёт.'}
];
projects.forEach((p,i)=>Object.assign(p,personal[i]));
const projectCount=projects.length+' проектов';
const poleIndex=5;

let current=0, panel=-1, screen=0, opener=null, didOpen=false, busy=false;
const viewer=$('viewer'),dock=$('dock');
let lampOn=true;
function toggleLamp(){
 lampOn=!lampOn;
 $('display3d').classList.toggle('lamp-lit',lampOn);
 $('lampSwitch').setAttribute('aria-pressed',String(lampOn));
 $('lampLabel').textContent=lampOn?'Свет вкл.':'Свет выкл.';
 window.setSceneLamp?.(lampOn);
 window.workshopSound?.(lampOn?'lampOn':'lampOff');
}
$('lampSwitch').onclick=toggleLamp;
function make(tag, text){const e=document.createElement(tag);if(text)e.textContent=text;return e;}
function select(i){
 current=(i+projects.length)%projects.length;
 const p=projects[current];
 for(const [id,value] of Object.entries({title:p.name,kind:p.type,lead:p.lead,made:p.made,result:p.result,visname:p.name+' · интерфейс',mobilefacts:p.made+' '+p.result}))$(id).textContent=value;
 $('title').classList.toggle('long',p.name.length>14);
 $('tags').replaceChildren(...p.stack.map(t=>make('span',t)));
 $('outrow').replaceChildren(...(p.links||[]).map(([name,url])=>{const a=make('a',name);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a;}));
 document.querySelectorAll('.projectbtn').forEach((el,j)=>{
  el.setAttribute('aria-pressed',String(j===current));
  el.querySelector('.row-action').textContent=j===current?'На экране':'На экран';
 });
 document.querySelectorAll('.sceneTab').forEach((el,j)=>el.setAttribute('aria-pressed',String(j===current)));
 $('sceneProject').value=String(current);
 $('visualFallback').src=previews[current];$('visualFallback').hidden=$('display3d').classList.contains('rendered');
 window.renderScreen?.(current);
}
const shortNames=['Clayler SEO','Shorts','ATLAS','Загрузчик','1С: Магазин','Поле проекта'];
const appMarks=[
 ['#454b52','#e7c7a6','Аудит сайтов','<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.2 15.2 4.8 4.8M7.8 10.5l1.8 1.8 3.8-4"/>'],
 ['#54403e','#f2c8bc','Видеомонтаж','<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 5v14m10-14v14M3 9h4m-4 6h4m10-6h4m-4 6h4m-7-5-2 2 2 2"/>'],
 ['#3d515f','#c4e1f4','Локализация игр','<path d="M13 14H8l-4 3v-4a2 2 0 0 1-1-2V6a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v3m-9-.5h5m-2.5 0v3M14 19h2l4 2v-3a2 2 0 0 0 1-2v-3a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v4a2 2 0 0 0 1 2z"/>'],
 ['#4c4a59','#ddd1f2','Загрузка видео','<path d="M12 3v12m-4-4 4 4 4-4M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>'],
 ['#5b4b38','#f5d399','Складской учёт','<path d="M3 8l9-4 9 4v9l-9 4-9-4zM3 8l9 4 9-4m-9 4v9M7.5 6l9 4v4"/>'],
 ['#364941','#cae7a5','Холст · демо','<rect x="3.5" y="4.5" width="7" height="6" rx="1"/><rect x="13.5" y="13.5" width="7" height="6" rx="1"/><path d="M7 10.5v4a2 2 0 0 0 2 2h4.5M14.5 6.5h5m-2.5-2.5v5"/>']
];
for(const [i,p] of projects.entries()){
 const t=make('button',shortNames[i]);t.className='sceneTab';t.type='button';t.setAttribute('aria-label',p.name);t.onclick=()=>select(i);$('sceneTabs').append(t);
 const opt=make('option',p.name);opt.value=String(i);$('sceneProject').append(opt);
 const b=make('button');b.type='button';b.className='projectbtn';b.setAttribute('aria-label',p.name);
 for(const [cls,t] of [['row-no',String(i+1).padStart(2,'0')],['row-name',p.name],['row-kind',p.type],['row-action','На экран']]){
  const el=make('span',t);el.className=cls;b.append(el);
 }
 b.onclick=()=>{select(i);$('workbench').scrollIntoView({block:'start'});$('open').focus({preventScroll:true});};$('projectrow').append(b);
 const [bg,ink,desc,mark]=appMarks[i];
 const icon=make('button');icon.type='button';icon.className='deskicon';icon.setAttribute('aria-label',p.name);
 const pict=make('span');pict.className='deskAppIcon';pict.style.setProperty('--app-bg',bg);pict.style.setProperty('--app-ink',ink);
 pict.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round">'+mark+'</svg>';
 const title=make('span',i===3?'Загрузчик':p.name);title.className='deskAppName';title.append(make('small',desc));
 icon.append(pict,title);icon.onclick=()=>{window.workshopSound?.('project');launch(i);$('closeWindow').focus();};$('deskicons').append(icon);
}
function showWindow(i){
 panel=i;
 $('osdesktop').classList.toggle('clay-focus',i>=0);
 $('osdesktop').dataset.mode=i<0?'home':'app';
 $('oswindow').hidden=i<0;$('oshelp').hidden=i>=0;
 $('home').setAttribute('aria-current',i<0?'page':'false');
 $('taskopen').textContent=i<0?'':projects[i].name;
 $('deskArrange').hidden=i>=0;
 window.desktopMode?.(i<0);
 $('deskState').textContent=i<0?projectCount:i===poleIndex?'Демо без сохранения':'Тестовые данные';
 $('viewerNote').textContent=i<0?'Рабочий стол':'Окно проекта';
 $('deskicons').querySelectorAll('button').forEach((b,j)=>b.setAttribute('aria-current',String(j===i)));
 if(i<0){dock.replaceChildren();return;}
 $('viewerTitle').textContent=projects[i].name;
 if(i===poleIndex)showPole();else if(i===0)showClay(0);else if(i===4)showOnec();else if(i===2)showAtlas();else if(i===3)showDownloader();else if(i===1)showShorts();else showSample(i);
}
function launch(i){select(i);showWindow(current);}
function showClay(n,query=''){
 screen=n;
 const frame=make('iframe');frame.title='Clayler SEO — '+labels[n];frame.setAttribute('sandbox','allow-scripts');frame.src=CONTENT.frames[n]+(query?'?demoQuery='+encodeURIComponent(query):'');dock.replaceChildren(frame);
}
function showPole(){
 const frame=make('iframe');frame.title='Поле проекта: интерактивное демо';frame.setAttribute('sandbox','allow-scripts');
 frame.src=POLE_FRAME;dock.replaceChildren(frame);
}
function showShorts(){
 const frame=make('iframe');frame.title='Shorts — интерактивный терминал';frame.setAttribute('sandbox','allow-scripts');frame.setAttribute('allow','clipboard-write');
 frame.src=SHORTS_FRAME;dock.replaceChildren(frame);
}
function showDownloader(){
 const frame=make('iframe');frame.title='Video Downloader GUI — интерактивное демо';frame.setAttribute('sandbox','allow-scripts');
 frame.src=DL_FRAME;dock.replaceChildren(frame);
}
function showAtlas(){
 const frame=make('iframe');frame.title='ATLAS — интерактивное демо';frame.setAttribute('sandbox','allow-scripts');
 frame.src=ATLAS_FRAME;dock.replaceChildren(frame);
}
function showOnec(){
 const frame=make('iframe');frame.title='1С «Магазин» — интерактивное демо';frame.setAttribute('sandbox','allow-scripts');
 frame.src=ONEC_FRAME;dock.replaceChildren(frame);
}
function showSample(i){
 const p=projects[i], s=make('article');s.className='sample';
 s.append(Object.assign(make('div','Интерактивный макет'),{className:'tag'}),make('h2',p.sample[1]),make('p',p.lead));
 const d=make('dl');
 for(const [a,b] of [[p.sample[3],p.sample[4]],[p.sample[5],p.sample[6]]]){const x=make('div');x.append(make('dt',a),make('dd',b));d.append(x);}
 const out=make('output');out.className='testout';out.setAttribute('aria-live','polite');
 const actions=[
 null,
 ['Субтитры включены','Показать / скрыть субтитры','Субтитры скрыты'],
 ['また明日！ До завтра!','Следующая реплика','おはよう！ Доброе утро!'],
 ['MP4 · 1080p','Переключить формат','MP3 · только звук'],
 ['На складе 32 шт.','Показать движение товара','Приход: 40 шт. · Продано: 8 шт.']
 ][i];
 out.textContent=actions[0];const b=make('button',actions[1]);b.type='button';b.onclick=()=>{out.textContent=out.textContent===actions[0]?actions[2]:actions[0];};
 s.append(d,b,out);dock.replaceChildren(s);
}
function enter(home=false){
 if(viewer.open||busy)return;window.workshopSound?.('monitor');busy=true;opener=document.activeElement;didOpen=true;
 const show=()=>{busy=false;home===true?showWindow(-1):launch(current);if(typeof viewer.showModal==='function')viewer.showModal();else viewer.setAttribute('open','');document.body.classList.add('viewing');$('close').focus({preventScroll:true});};
 if(window.zoomScene&&!matchMedia('(prefers-reduced-motion: reduce)').matches)window.zoomScene(show);else show();
}
function exit(){if(typeof viewer.close==='function')viewer.close();else{viewer.removeAttribute('open');cleanup();}}
function cleanup(){if(!didOpen)return;didOpen=false;document.body.classList.remove('viewing');showWindow(-1);window.resetZoom?.();opener?.focus({preventScroll:true});}
window.enterStudio=enter;
window.enterDesktop=()=>enter(true);
$('open').onclick=enter;$('close').onclick=exit;
$('closeWindow').onclick=$('home').onclick=()=>{const i=panel;if(i>=0)window.workshopSound?.('project');showWindow(-1);if(i>=0)$('deskicons').querySelectorAll('button')[i]?.focus();};
viewer.addEventListener('close',cleanup);
$('sceneProject').onchange=e=>select(Number(e.target.value));
let down=null,suppress=0;
$('switch').addEventListener('pointerdown',e=>{if(e.isPrimary&&!e.target.closest('button'))down=[e.clientX,e.clientY];});
$('switch').addEventListener('pointercancel',()=>{down=null;});
$('switch').addEventListener('pointerup',e=>{if(!down)return;const dx=e.clientX-down[0],dy=e.clientY-down[1];down=null;if(Math.abs(dx)>39&&Math.abs(dx)>Math.abs(dy)*1.3){select(current+(dx<0?1:-1));suppress=Date.now();}});
addEventListener('message',e=>{
 if(!viewer.open||panel!==0||e.source!==dock.querySelector('iframe')?.contentWindow||e.data?.studio!=='clay-nav')return;
 const [path,q]=String(e.data.path).split('?'), n={'index':0,'semantics':1,'dictionary':2,'audit-example':3}[path];
 if(Number.isInteger(n))showClay(n,q||'');
});
select(0);

(()=>{
 const surface=$('deskicons'), desk=$('osdesktop'), drop=$('deskDrop'), status=$('deskState');
 const arrange=$('deskArrange'), reset=$('deskReset'), marquee=$('deskMarquee'), icons=[...surface.querySelectorAll('button')];
 const key='timur-workshop-icons-v1';
 const clamp=(n,lo,hi)=>Math.max(lo,Math.min(n,hi));
 let saved=null,spec=null,cells=[],drag=null,box=null,selected=new Set(),mode=false,pick=-1,ignoreClick=false,storageOK=true;
 try{
  const v=JSON.parse(localStorage.getItem(key));
  if(Array.isArray(v)&&(v.length===icons.length||v.length===icons.length-1)&&v.every(a=>Array.isArray(a)&&a.length===2&&a.every(n=>Number.isFinite(n)&&n>=0&&n<=1)))saved=v;
 }catch{}
 function xy(el,x,y){el.style.left=x+'px';el.style.top=y+'px';}
 function near(x,y,s){return clamp(Math.round(x/s.dx),0,s.cols-1)+s.cols*clamp(Math.round(y/s.dy),0,s.rows-1);}
 function pos(cell,s=spec){return [s.pad+(cell%s.cols)*s.dx,s.pad+Math.floor(cell/s.cols)*s.dy];}
 function draw(){
  if(!spec)return;
  icons.forEach((b,i)=>{xy(b,...pos(cells[i]));b.dataset.cell=String(cells[i]);});
 }
 function layout(){
  const w=surface.clientWidth,h=surface.clientHeight;
  if(!w||!h||drag)return;
  const pad=w<600?8:16;
  const cols=w<600?Math.max(3,Math.floor((w-2*pad)/76)):Math.max(3,Math.floor((w-2*pad)/90));
  const dx=(w-2*pad)/cols;
  desk.style.setProperty('--slot-w',Math.max(1,dx-3)+'px');
  // Size the grid from the actual labels, including wraps after font loading.
  const rowMin=Math.max(79,Math.max(0,...icons.map(b=>b.offsetHeight))+5);
  const rows=Math.max(Math.ceil(icons.length/cols),Math.floor((h-2*pad)/rowMin),1);
  const dy=(h-2*pad)/rows;
  spec={pad,cols,rows,dx,dy,w,h};
  if(saved){
   const all=Array.from({length:cols*rows},(_,i)=>i);
   cells=saved.map(([x,y])=>{
    const col=x*(cols-1),row=y*(rows-1);
    const dist=c=>(c%cols-col)**2+(Math.floor(c/cols)-row)**2;
    all.sort((a,b)=>dist(a)-dist(b)||a-b);
    return all.shift();
   });
   while(cells.length<icons.length)cells.push(all.shift());
  }else cells=icons.map((_,i)=>i);
  draw();
 }
 function record(){
  saved=cells.map(c=>[(c%spec.cols)/Math.max(1,spec.cols-1),Math.floor(c/spec.cols)/Math.max(1,spec.rows-1)]);
  try{localStorage.setItem(key,JSON.stringify(saved));}catch{storageOK=false;}
 }
 function move(i,target){
  if(!spec||cells[i]===target)return false;
  const clash=cells.indexOf(target);
  if(clash>=0)cells[clash]=cells[i];
  cells[i]=target;record();draw();window.workshopSound?.('place');
  status.textContent=icons[i].getAttribute('aria-label')+': '+(storageOK?'место сохранено':'ярлык перемещён');
  return true;
 }
 function dragMembers(i){
  return selected.has(i)&&selected.size>1?[...selected]:[i];
 }
 function limits(members){
  const cols=members.map(j=>cells[j]%spec.cols),rows=members.map(j=>Math.floor(cells[j]/spec.cols));
  return [-Math.min(...cols),spec.cols-1-Math.max(...cols),-Math.min(...rows),spec.rows-1-Math.max(...rows)];
 }
 function plan(members,dx,dy){
  const [l,r,t,b]=limits(members),x=clamp(dx,l,r),y=clamp(dy,t,b);
  const targets=members.map(j=>cells[j]+x+y*spec.cols);
  const blocked=members.length>1&&cells.some((cell,j)=>!members.includes(j)&&targets.includes(cell));
  return {x,y,targets,blocked};
 }
 function commit(members,dx,dy){
  const dest=plan(members,dx,dy);
  if(dest.blocked){
   status.textContent='Место занято. Выберите свободное место.';
   return;
  }
  if(members.length===1){move(members[0],dest.targets[0]);return;}
  if(!dest.x&&!dest.y)return;
  members.forEach((j,k)=>cells[j]=dest.targets[k]);
  record();draw();window.workshopSound?.('place');
  status.textContent=storageOK?'Группа перемещена, раскладка сохранена':'Группа перемещена';
 }
 function aim(members,dx,dy){
  const dest=plan(members,dx,dy);
  drop.hidden=false;drop.classList.toggle('is-blocked',dest.blocked);
  while(drop.children.length<dest.targets.length)drop.append(document.createElement('span'));
  [...drop.children].forEach((el,k)=>{
   el.hidden=k>=dest.targets.length;
   if(!el.hidden){xy(el,...pos(dest.targets[k]));el.style.setProperty('--drop-h',icons[members[k]].offsetHeight+'px');}
  });
 }
 function offsetTo(i,target){
  const a=cells[i];
  return [target%spec.cols-a%spec.cols,Math.floor(target/spec.cols)-Math.floor(a/spec.cols)];
 }
 function choose(i){pick=i;icons.forEach((b,j)=>b.dataset.pick=String(i===j));}
 function selectIcons(items,announce=false){
  selected=new Set(items);
  icons.forEach((b,j)=>{
   const isSelected=selected.has(j);
   b.classList.toggle('is-selected',isSelected);
   if(isSelected)b.setAttribute('aria-description','Выделен');else b.removeAttribute('aria-description');
  });
  if(announce){
   const n=selected.size;
   status.textContent=n===0?projectCount:n===1?'Выбран 1 ярлык':'Выбрано '+n+(n<5?' ярлыка':' ярлыков');
  }
 }
 function paintBox(e){
  const r=surface.getBoundingClientRect();
  const x=clamp(e.clientX-r.left,0,r.width),y=clamp(e.clientY-r.top,0,r.height);
  if(!box.active&&Math.hypot(x-box.x,y-box.y)<4)return;
  box.active=true;
  const left=Math.min(box.x,x),top=Math.min(box.y,y),right=Math.max(box.x,x),bottom=Math.max(box.y,y);
  xy(marquee,left,top);marquee.style.width=(right-left)+'px';marquee.style.height=(bottom-top)+'px';marquee.hidden=false;
  const next=new Set(box.base);
  icons.forEach((b,i)=>{
   const p=b.getBoundingClientRect();
   if(p.right-r.left>left&&p.left-r.left<right&&p.bottom-r.top>top&&p.top-r.top<bottom)next.add(i);
  });
  selectIcons(next);
 }
 function endBox(cancel=false){
  if(!box)return;
  const original=box.original;
  const active=box.active;
  const pointer=box.pointer;
  box=null;marquee.hidden=true;
  if(surface.hasPointerCapture(pointer))surface.releasePointerCapture(pointer);
  if(cancel)selectIcons(original,true);
  else if(active)selectIcons(selected,true);
  else selectIcons([],true);
 }
 function toggle(on){
  endBox(true);mode=on;choose(-1);desk.classList.toggle('is-arranging',mode);
  arrange.setAttribute('aria-pressed',String(mode));arrange.textContent=mode?'Готово':'Расставить ярлыки';
  reset.hidden=!mode;status.textContent=mode?'Выберите ярлык, затем место или другой ярлык.':projectCount;
 }
 function abort(){
  if(drag){drag.members.forEach(j=>icons[j].classList.remove('isDragging'));drag=null;}
  drop.hidden=true;draw();
 }
 window.desktopMode=home=>{abort();toggle(false);selectIcons([]);if(home)requestAnimationFrame(layout);};
 if(window.ResizeObserver){
  const deskResize=new ResizeObserver(layout);
  deskResize.observe(surface);icons.forEach(b=>deskResize.observe(b));
 }else addEventListener('resize',layout);
 arrange.onclick=()=>toggle(!mode);
 reset.onclick=()=>{saved=null;try{localStorage.removeItem(key);}catch{}choose(-1);layout();status.textContent='Исходная раскладка восстановлена';};
 surface.addEventListener('pointerdown',e=>{
  ignoreClick=false;
  if(!e.isPrimary||e.button!==0||!spec)return;
  const i=icons.indexOf(e.target.closest('.deskicon'));
  if(i<0){
   if(mode)return;
   const r=surface.getBoundingClientRect();
   box={pointer:e.pointerId,x:e.clientX-r.left,y:e.clientY-r.top,active:false,original:new Set(selected),base:e.ctrlKey||e.metaKey||e.shiftKey?new Set(selected):new Set()};
   surface.setPointerCapture(e.pointerId);
   return;
  }
  if(!mode&&(e.ctrlKey||e.metaKey||e.shiftKey))return;
  drag={i,pointer:e.pointerId,x:e.clientX,y:e.clientY,members:dragMembers(i),shiftX:0,shiftY:0,active:false};
  if(e.pointerType!=='mouse')icons[i].setPointerCapture(e.pointerId);
 });
 surface.addEventListener('pointermove',e=>{
  if(box?.pointer===e.pointerId){paintBox(e);return;}
  if(!drag||drag.pointer!==e.pointerId)return;
  const {i,x,y,members}=drag,dx=e.clientX-x,dy=e.clientY-y,slot=spec;
  if(!drag.active){
   if(Math.hypot(dx,dy)<7)return;
   icons[i].setPointerCapture(e.pointerId);
   if(!selected.has(i)&&!mode)selectIcons([]);
   members.forEach(j=>icons[j].classList.add('isDragging'));
   drag.active=true;choose(-1);
  }
  const [l,r,t,b]=limits(members);
  const fitX=clamp(dx,l*slot.dx,r*slot.dx),fitY=clamp(dy,t*slot.dy,b*slot.dy);
  members.forEach(j=>{const [sx,sy]=pos(cells[j]);xy(icons[j],sx+fitX,sy+fitY);});
  drag.shiftX=Math.round(fitX/slot.dx);drag.shiftY=Math.round(fitY/slot.dy);
  aim(members,drag.shiftX,drag.shiftY);
 });
 surface.addEventListener('pointerup',e=>{
  if(box?.pointer===e.pointerId){paintBox(e);endBox();return;}
  if(!drag||drag.pointer!==e.pointerId)return;
  const {members,shiftX,shiftY,active}=drag;abort();
  if(active){ignoreClick=true;setTimeout(()=>ignoreClick=false,0);commit(members,shiftX,shiftY);}
 });
 surface.addEventListener('pointercancel',e=>{if(box?.pointer===e.pointerId)endBox(true);abort();});
 surface.addEventListener('lostpointercapture',e=>{if(box?.pointer===e.pointerId&&e.target===surface)endBox(true);if(drag&&e.target===icons[drag.i])abort();});
 surface.addEventListener('click',e=>{
  if(ignoreClick){e.preventDefault();e.stopImmediatePropagation();ignoreClick=false;return;}
  if(!spec)return;
  const i=icons.indexOf(e.target.closest('.deskicon'));
  if(!mode){
   if(i>=0&&(e.ctrlKey||e.metaKey||e.shiftKey)){
    e.preventDefault();e.stopImmediatePropagation();
    const next=new Set(selected);if(next.has(i))next.delete(i);else next.add(i);
    selectIcons(next,true);
   }
   return;
  }
  e.preventDefault();e.stopImmediatePropagation();
  if(pick<0){
   if(i>=0){choose(i);status.textContent='Укажите место или используйте клавиши со стрелками.';}
   return;
  }
  if(i===pick){choose(-1);return;}
  const r=surface.getBoundingClientRect();
  const target=i>=0?cells[i]:near(e.clientX-r.left-spec.pad-spec.dx/2,e.clientY-r.top-spec.pad-spec.dy/2,spec);
  commit(dragMembers(pick),...offsetTo(pick,target));icons[pick].focus({preventScroll:true});choose(-1);
 },true);
 surface.addEventListener('keydown',e=>{
  const i=icons.indexOf(e.target);
  const d={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
  if(i<0||!d||!spec||!(e.altKey||mode))return;
  e.preventDefault();
  commit(dragMembers(i),...d);
 });
 viewer.addEventListener('keydown',e=>{
  if(desk.dataset.mode!=='home'||mode)return;
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='a'){
   e.preventDefault();selectIcons(icons.map((_,i)=>i),true);
  }
 });
 viewer.addEventListener('cancel',e=>{
  if(box){e.preventDefault();endBox(true);}
  else if(mode){e.preventDefault();toggle(false);arrange.focus();}
  else if(selected.size){e.preventDefault();selectIcons([],true);}
 });
})();
