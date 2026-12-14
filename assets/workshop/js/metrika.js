/* Existing timurpanin.ru counter. Counts visits in production only; no session replay on the new home page. */
(()=>{
 if(location.protocol!=='https:'||location.hostname!=='timurpanin.ru')return;
 const id=113429856;window.ym=window.ym||function(){(window.ym.a=window.ym.a||[]).push(arguments);};
 window.ym.l=Date.now();
 if(!document.querySelector('script[data-workshop-metrika]')){
  const s=document.createElement('script');s.async=true;s.dataset.workshopMetrika='true';
  s.src='https://mc.yandex.ru/metrika/tag.js?id='+id;document.head.appendChild(s);
 }
 window.ym(id,'init',{ssr:true,webvisor:false,clickmap:true,accurateTrackBounce:true,trackLinks:true});
})();
