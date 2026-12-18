(() => {
  const block=document.querySelector('#making');
  if(!block)return;
  const by=id=>document.getElementById(id);
  const items=[
    {
      short:'Черновик', title:'Проверка идеи',
      alt:'Первый плоский эскиз: зелёный ретромонитор на тёмном рабочем столе',
      text:'Я начал с плоского эскиза: тёмный стол и зелёный экран Clayler. Хотел проверить, можно ли показать программу как часть рабочего места, а не как карточку со скриншотом.'
    },
    {
      short:'Объём', title:'Из картинки в 3D',
      alt:'Первый объёмный стол с бежевым монитором, клавиатурой, мышью и лампой',
      text:'Потом я перешёл к объёмной сцене, которую можно повернуть. Она уже напоминала рабочее место, но всё ещё была стендом для одного Clayler с условной техникой.'
    },
    {
      short:'Интерактив', title:'Монитор стал витриной проектов',
      alt:'Рабочий стол с ретромонитором, на его экране открыто приложение и видны ярлыки',
      text:'Я хотел, чтобы по монитору можно было кликнуть, открыть программу и походить по её меню. Так появились ярлыки, переключение проектов и настоящий интерфейс Clayler на тестовых данных.'
    },
    {
      short:'Рабочее место', title:'Стенд стал личной мастерской',
      alt:'Современный монитор на кронштейне, личная клавиатура и мышь, стол на ножках и системник в вечернем свете',
      text:'Поменял условную ретротехнику на вещи, которые есть у меня: тонкий монитор на кронштейне, мышь G703 и клавиатуру Flame. С тёплой лампой сцена стала больше похожа на моё рабочее место.'
    },
    {
      short:'Комната', title:'У рабочего места появилась комната',
      alt:'Готовая уютная комната со столом, окном, ковром, растением на тумбе, постером и включённым монитором',
      text:'Мне не нравилось, что стол стоял перед глухой стеной. Добавил окно, ковёр и немного декора. Главное не изменилось: по клику на экран можно открыть мои проекты.'
    },
    {
      short:'Итог', title:'Итог',
      alt:'Финальная мастерская в дневном режиме: деревянный стол, монитор с проектами, лампа, ковёр и системный блок',
      text:'Перенёс комнату из Blender в WebGL, добавил фактуру дерева и ковра, а мышь и клавиатуру оставил из прежней сцены. Пока 3D грузится, уже виден кадр новой комнаты. Лампа плавно переключает день и ночь, над кружкой поднимается пар. На мониторе открываются шесть демо, в ящике лежат SEO-кейсы, а системный блок ведёт на GitHub.'
    }
  ];
  const imgs=items.map((_,i)=>'/assets/workshop/media/history/'+(i===5?'stage-6-current.webp':'stage-'+(i+1)+'.webp'));
  function reveal(){
    if(location.hash==='#making'){
      by('makingFold').open=true;
      requestAnimationFrame(()=>by('makingFold').scrollIntoView({block:'start',behavior:'instant'}));
    }
  }
  addEventListener('hashchange',reveal);
  reveal();
  const rail=by('makingSteps'),shot=by('makingShot'),caption=by('makingCaption'),one=by('makingSingle'),pair=by('makingPair'),compare=by('makingCompare');
  if(!imgs||imgs.length!==items.length)return;
  let index=0,comparing=false;
  const asNum=n=>String(n+1).padStart(2,'0');
  const controls=items.map((item,k)=>{
    const b=document.createElement('button');b.type='button';b.className='makingStep';
    b.setAttribute('aria-pressed','false');
    const serial=document.createElement('span');serial.className='makingNum';serial.textContent=asNum(k);
    const title=document.createElement('span');title.textContent=item.short;b.append(serial,title);
    b.onclick=()=>pick(k);
    b.addEventListener('keydown',e=>{
      const target=e.key==='Home'?0:e.key==='End'?items.length-1:e.key==='ArrowLeft'?Math.max(0,k-1):e.key==='ArrowRight'?Math.min(items.length-1,k+1):-1;
      if(target<0)return;e.preventDefault();pick(target);controls[target].focus();
    });
    rail.append(b);return b;
  });
  function pick(k){
    index=Math.max(0,Math.min(items.length-1,k));comparing=false;draw();
  }
  function draw(){
    one.hidden=comparing;pair.hidden=!comparing;
    compare.setAttribute('aria-pressed',String(comparing));
    compare.textContent=comparing?'Вернуться к этапам':'Сравнить первый кадр и итог';
    controls.forEach((b,k)=>b.setAttribute('aria-pressed',String(!comparing&&k===index)));
    const item=items[index];
    if(!comparing){
      by('makingCounter').textContent=asNum(index)+' / '+String(items.length).padStart(2,'0');
      by('makingTitle').textContent=item.title;by('makingText').textContent=item.text;
      shot.src=imgs[index];shot.alt=item.alt;
      by('makingPrev').disabled=index===0;by('makingNext').disabled=index===items.length-1;
      caption.hidden=false;
    }else{
      const a=by('firstStill'),b=by('lastStill');
      a.src=imgs[0];a.alt=items[0].alt;b.src=imgs[items.length-1];b.alt=items[items.length-1].alt;
    }
  }
  compare.onclick=()=>{comparing=!comparing;draw();};
  by('makingPrev').onclick=()=>pick(index-1);
  by('makingNext').onclick=()=>pick(index+1);
  draw();
})();
