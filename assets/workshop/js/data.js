const repo='https://github.com/TimurPanin/';
const CONTENT={frames:["/assets/workshop/apps/clayler/technical.html", "/assets/workshop/apps/clayler/semantics.html", "/assets/workshop/apps/clayler/dictionary.html", "/assets/workshop/apps/clayler/sample-report.html"],pics:["/assets/workshop/media/screens/clayler-0.webp", "/assets/workshop/media/screens/clayler-1.webp", "/assets/workshop/media/screens/clayler-2.webp"],projects:[
 {name:'Clayler SEO',type:'Технический аудит сайтов',lead:'Показывает, где на сайте битые ссылки, дубли страниц и ошибки в метатегах.',made:'Написал краулер на Python и собрал интерфейс для проверки сайтов в браузере.',result:'В отчёте видно, на каких страницах есть ошибки и что исправить в первую очередь.',stack:['Python','JavaScript','HTML','CSS'],src:'page/index.html',links:[['О программе','https://timurpanin.ru/clayler-seo/'],['Скачать ZIP',repo+'Clayler-SEO/archive/refs/heads/main.zip'],['Код',repo+'Clayler-SEO']]},
 {name:'Shorts',type:'Видеомонтаж',lead:'Превращает фрагмент стрима в вертикальный ролик с субтитрами.',made:'Связал локальное распознавание речи с нарезкой и компоновкой видео в FFmpeg.',result:'Из одного фрагмента получается клип 9∶16 с синхронными подписями.',stack:['Python','FFmpeg','faster-whisper'],sample:['00:04 00:19','Фрагмент стрима','15 секунд','Видео','1080 × 1920','Субтитры','Речь текст']},
 {name:'ATLAS',type:'Игровая локализация',lead:'Помогает читать японские реплики на русском прямо во время игры.',made:'Собрал прототип подстановки перевода по точному совпадению, шаблону и контексту.',result:'Реплики можно править в отдельном редакторе и повторно использовать в игре.',stack:['Rust','JavaScript','Tauri'],sample:['日本語 Русский','また明日！','До завтра!','Сцена','Прощание','Совпадение','Точное']},
 {name:'Video Downloader GUI',type:'Приложение для Windows',lead:'Позволяет выбрать качество видео или сохранить только звук без работы в терминале.',made:'Разработал интерфейс на Tkinter для yt-dlp и добавил проверку ссылок.',result:'В одном окне можно выбрать формат, папку и следить за ходом загрузки.',stack:['Python','Tkinter','yt-dlp'],links:[['Исходный код',repo+'video-downloader-gui']],sample:['MP4 / 1080p','Файл проекта','clip.mp4','Качество','1920 × 1080','Звук','Сохранён']},
 {name:'1С «Магазин»',type:'Учебная конфигурация',lead:'Помогает разобраться, сколько товара осталось на каждом складе после продаж и перемещений.',made:'Настроил документы поступления, продажи, перемещения и списания.',result:'Конфигурация контролирует остатки и собирает складской отчёт.',stack:['1С:Предприятие 8.3','СКД'],sample:['Склад № 1','Остаток товара','32 шт.','Поступление','+ 40 шт.','Продажи','− 8 шт.']},
 {name:'Поле проекта',type:'Интерактивный холст',lead:'Бесконечный холст для схем, заметок и планирования проектов.',made:'Собрал редактор с фигурами, связями, группами и слоями.',result:'В демо можно перестраивать схему, не затрагивая личные проекты.',stack:['JavaScript','SVG','CSS'],sample:['ДЕМО','Поле проекта','Двигайте заметки, меняйте связи и крутите фигуры.']}
]

};
const ONEC_FRAME="/assets/workshop/apps/shop/index.html";
const ONEC_PREVIEW="/assets/workshop/media/screens/shop.webp";
const ATLAS_FRAME="/assets/workshop/apps/atlas/index.html";
const ATLAS_PREVIEW="/assets/workshop/media/screens/atlas.webp";
const DL_FRAME="/assets/workshop/apps/video-downloader/index.html";
const DL_PREVIEW="/assets/workshop/media/screens/video-downloader.webp";
const SHORTS_FRAME="/assets/workshop/apps/shorts/index.html";
const SHORTS_PREVIEW="/assets/workshop/media/screens/shorts.webp";
const POLE_FRAME="/assets/workshop/apps/project-canvas/";
const POLE_PREVIEW="/assets/workshop/media/screens/project-canvas.webp";
const previews=[CONTENT.pics[0],SHORTS_PREVIEW,ATLAS_PREVIEW,DL_PREVIEW,ONEC_PREVIEW,POLE_PREVIEW];
