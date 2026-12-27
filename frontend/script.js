// The backend serves this site, so the API is on the same address. When the pages are opened
// from a separate development server, the API is expected on port 8000. To host the API
// somewhere else, set window.DEEPCHECK_API = "https://..." before this script.
const API_BASE = window.DEEPCHECK_API ??
  (location.protocol === "file:" || ["5173", "5500"].includes(location.port) ? "http://127.0.0.1:8000" : "");
const API_ENDPOINT = `${API_BASE}/predict`;
const API_FILE_FIELD = "image";
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const ALLOWED_TYPES = ["image/jpeg", "image/png"];

const translations = {
  en: {
    navHow: "How it works",
    navAbout: "About",
    eyebrow: "AI content verification",
    heroTitleOne: "Look closer.",
    heroTitleTwo: "Know what you see.",
    heroDescription: "Upload a photo or paste a website link to check whether it may be AI-generated. Clear, simple, and designed for everyone.",
    cardLabel: "AI CHECK",
    stepLabel: "STEP 1 OF 2",
    uploadTitle: "Upload your image",
    uploadDescription: "Choose a photo from your device, or drag it here.",
    chooseButton: "Choose image",
    uploadHint: "JPG or PNG · Up to 10 MB",
    imageSelected: "IMAGE SELECTED",
    analyzeButton: "Analyze image",
    removeImage: "Remove image",
    privacyNote: "Only upload images you have permission to use.",
    noFile: "Choose an image first.",
    invalidType: "Please choose a JPG or PNG image.",
    tooLarge: "This image is larger than 10 MB. Please choose a smaller file.",
    fileReady: "Image selected and ready to analyze.",
    apiNotConnected: "The image is ready, but the detection API is not connected yet. Set API_ENDPOINT at the top of script.js to your backend route.",
    analyzing: "Analyzing image…",
    apiError: "The analysis request failed. Check that the backend is running and the API endpoint is correct.",
    badResponse: "The API responded, but the result format was not recognized. Check the fields returned by your backend.",
    checkAnother: "Check another image",
    confidenceLabel: "Model confidence",
    resultDisclaimer: "AI detection can be wrong. Treat this result as an estimate, not proof.",
    resultAI: "Likely AI-generated",
    resultReal: "Likely a real image",
    resultUnknown: "Analysis complete",
    resultAIExplanation: "The model classified this image as likely AI-generated.",
    resultRealExplanation: "The model classified this image as likely real.",
    resultKicker: "DETECTION RESULT",
    heroFootnote: "A simpler way to question what you see online.",
    howKicker: "HOW IT WORKS",
    howTitle: "Three simple steps.",
    howDescription: "No complicated settings. Just choose an image and review the result.",
    stepOneTitle: "Upload a photo or paste a link",
    stepOneDescription: "Choose a JPG or PNG image, or paste the address of a web page.",
    stepTwoTitle: "Run the check",
    stepTwoDescription: "Several detection models analyze the image, or the images and text of the page.",
    stepThreeTitle: "Review the result",
    stepThreeDescription: "See the verdict, how the models voted and why, in plain words.",
    aboutKicker: "WHY DEEPCHECK",
    aboutTitle: "Images can be convincing. Checking should be simple.",
    aboutDescription: "DeepCheck is designed to make AI-image verification easier to understand, with clear language and a focused experience.",
    aboutDisclaimer: "The model may make mistakes, especially with edited, compressed, or unfamiliar images. Always consider the source and context too.",
    sampleTag: "ILLUSTRATIVE EXAMPLE",
    sampleCaption: "Artwork only — not an actual detection result.",
    footerText: "Built to help people approach online images with care.",
    buttonWorking: "Analyzing…",
    tabImage: "Image",
    tabSite: "Website",
    siteTitle: "Check a website",
    siteDescription: "Paste the address of a page. We check its images and its text.",
    siteLabel: "Page address",
    siteButton: "Check website",
    siteFactImages: "Up to 8 images",
    siteFactPrivacy: "Nothing is stored",
    siteChecking: "Checking the page. This can take up to a minute…",
    siteKicker: "WEBSITE CHECK",
    checkAnotherSite: "Check another website",
    sv_ai: "Likely contains AI-generated content",
    sv_real: "Looks human-made",
    sv_uncertain: "Hard to say",
    sv_no_content: "Nothing to check",
    svd_ai: "Most of what we could check looks AI-generated.",
    svd_real: "What we could check looks real or human-written.",
    svd_uncertain: "The signals are weak or point in different directions.",
    svd_no_content: "We found no usable images or English text on this page.",
    secImages: "Images",
    imgSummary: "{ai} of {n} look AI-generated, {real} look real, {u} unclear.",
    imgNone: "No suitable images found. We skip icons, logos and pictures under 150 px.",
    imgSkipped: "{k} more images were skipped (too small or not downloadable).",
    chipAI: "AI",
    chipReal: "Real",
    chipUnclear: "Unclear",
    chipNone: "No data",
    errInvalidUrl: "This does not look like a web address. Example: https://example.com/article",
    errBlocked: "This address cannot be checked because it points to a private or internal network.",
    errDns: "We could not find this website.",
    errFetch: "We could not open this page.",
    errHttp: "The website answered with an error ({code}).",
    errRedirects: "The page redirects too many times.",
    errTimeout: "The check took too long and was stopped.",
    errTooLarge: "The page is too large to check.",
    errNotHtml: "This address is not a web page.",
    errRate: "Too many checks in a short time. Please wait a few minutes.",
    errScan: "Something went wrong during the check.",
    errNetwork: "Could not reach the check server. Make sure the backend is running.",
    faq5Q: "How does the website check work?",
    faq6Q: "Why does it sometimes say \"Hard to say\"?",
    faq6A: "When the models disagree or none of them is sure, a clear answer would be a guess. Saying so is more honest than forcing a verdict.",
    whyMajorityAI: "Votes out of {n} models: {a} for AI, {r} for real. The majority decides: the verdict is AI.",
    whyMajorityReal: "Votes out of {n} models: {r} for real, {a} for AI. The majority decides: the verdict is real.",
    whyTitle: "Why this result",
    whyAllAI: "All {n} models agree: this image looks AI-generated.",
    whyAllReal: "All {n} models agree: this looks like a real photo.",
    whyLeaningAI: "{a} of {n} models lean towards AI, the others are not sure.",
    whyLeaningReal: "{r} of {n} models lean towards real, the others are not sure.",
    whySplit: "The models disagree: {a} say AI and {r} say real. This disagreement is the main reason the answer is not clear.",
    whySplitUnclear: "The models disagree: {a} say AI and {r} say real. This disagreement is the main reason the answer is not clear.",
    whyUnsure: "None of the models is sure. The image sits on the border between real and AI-generated.",
    factorsIntro: "Things that make the check less reliable:",
    factorSmall: "The image is small ({w} x {h}). The models work best on larger images.",
    factorCompressed: "The JPEG is strongly compressed, as happens in messengers and social networks. Compression hides the traces the models look for.",
    factorOffCenter: "The image is wide or tall, so the models look at its central square only.",
    nextAI: "What to do: do not rely on this tool alone. Check where the image came from and search for the original.",
    nextReal: "What to do: this does not prove the image is real. If it matters, check the source.",
    nextUnsure: "What to do: try the original file (not a screenshot or a messenger copy) and check the source.",
    whyNote: "The models cannot point to a specific detail in the image. Each one gives a probability based on patterns it learned from millions of examples.",
    votesTitle: "How each model voted",
    resultUncertain: "Hard to say",
    resultUncertainExplanation: "The model is not sure. This image sits between real and AI-generated, so do not rely on this result.",
    scaleLabel: "Chance this image is AI-generated",
    scaleReal: "Real",
    scaleUnclear: "Unclear",
    scaleAI: "AI",
    navFaq: "FAQ",
    navTeam: "Team",
    detailsProbability: "AI probability",
    detailsTime: "Check time",
    detailsFormat: "Format",
    faqKicker: "GOOD TO KNOW",
    faqTitle: "Questions and limits.",
    faqDescription: "What the check can do, and where it can be wrong.",
    faq1Q: "Can the result be wrong?",
    faq1A: "Yes. The model gives a probability, not a proof. New image generators, heavy compression, screenshots and edited photos can all lead to a wrong answer in either direction.",
    faq2Q: "Is my image saved?",
    faq2A: "In this prototype the server reads the image in memory to run the check and does not save it. Still, upload only images you have permission to use.",
    faq3Q: "Which images work best?",
    faq3A: "JPG or PNG up to 10 MB. The model looks at the central 384 x 384 area of the image, so very small pictures, icons and tiny thumbnails give unreliable results.",
    faq4Q: "Can it check videos?",
    faq4A: "Not yet. The current version checks single images only. Video is planned as a future step.",
    modelLabel: "Model",
    secondsShort: "s",
    statusIdle: ""
  },

  ru: {
    navHow: "Как это работает",
    navAbout: "О проекте",
    eyebrow: "Проверка контента на ИИ",
    heroTitleOne: "Посмотрите внимательнее.",
    heroTitleTwo: "Узнайте, что перед вами.",
    heroDescription: "Загрузите фото или вставьте ссылку на сайт, чтобы проверить, не создано ли это ИИ. Понятно и просто для каждого.",
    cardLabel: "ПРОВЕРКА НА ИИ",
    stepLabel: "ШАГ 1 ИЗ 2",
    uploadTitle: "Загрузите изображение",
    uploadDescription: "Выберите фотографию на устройстве или перетащите её сюда.",
    chooseButton: "Выбрать изображение",
    uploadHint: "JPG или PNG · До 10 МБ",
    imageSelected: "ИЗОБРАЖЕНИЕ ВЫБРАНО",
    analyzeButton: "Проверить изображение",
    removeImage: "Удалить изображение",
    privacyNote: "Загружайте только изображения, которые разрешено использовать.",
    noFile: "Сначала выберите изображение.",
    invalidType: "Выберите изображение в формате JPG или PNG.",
    tooLarge: "Файл больше 10 МБ. Выберите изображение меньшего размера.",
    fileReady: "Изображение выбрано и готово к проверке.",
    apiNotConnected: "Изображение готово, но API модели ещё не подключён. Укажите адрес backend в переменной API_ENDPOINT в начале script.js.",
    analyzing: "Идёт проверка изображения…",
    apiError: "Не удалось выполнить проверку. Убедитесь, что backend запущен и адрес API указан правильно.",
    badResponse: "API ответил, но формат результата не распознан. Проверьте поля, которые возвращает backend.",
    checkAnother: "Проверить другое изображение",
    confidenceLabel: "Уверенность модели",
    resultDisclaimer: "ИИ может ошибаться. Считайте этот результат оценкой, а не доказательством.",
    resultAI: "Вероятно, создано ИИ",
    resultReal: "Вероятно, настоящее изображение",
    resultUnknown: "Проверка завершена",
    resultAIExplanation: "Модель классифицировала изображение как вероятно созданное ИИ.",
    resultRealExplanation: "Модель классифицировала изображение как вероятно настоящее.",
    resultKicker: "РЕЗУЛЬТАТ ПРОВЕРКИ",
    heroFootnote: "Простой способ критичнее относиться к изображениям в интернете.",
    howKicker: "КАК ЭТО РАБОТАЕТ",
    howTitle: "Всего три шага.",
    howDescription: "Никаких сложных настроек: выберите изображение и посмотрите результат.",
    stepOneTitle: "Загрузите фото или вставьте ссылку",
    stepOneDescription: "Выберите файл JPG или PNG либо вставьте адрес веб-страницы.",
    stepTwoTitle: "Запустите проверку",
    stepTwoDescription: "Несколько моделей анализируют изображение либо картинки и текст страницы.",
    stepThreeTitle: "Посмотрите результат",
    stepThreeDescription: "Вы увидите вердикт, как проголосовали модели и почему, простыми словами.",
    aboutKicker: "ПОЧЕМУ DEEPCHECK",
    aboutTitle: "Изображения могут выглядеть убедительно. Проверка должна быть простой.",
    aboutDescription: "DeepCheck помогает понятнее проверять изображения, созданные искусственным интеллектом, без сложного интерфейса.",
    aboutDisclaimer: "Модель может ошибаться, особенно при обработке, сжатии или анализе незнакомых изображений. Учитывайте источник и контекст.",
    sampleTag: "ИЛЛЮСТРАТИВНЫЙ ПРИМЕР",
    sampleCaption: "Это иллюстрация, а не реальный результат проверки.",
    footerText: "Помогаем внимательнее относиться к изображениям в интернете.",
    buttonWorking: "Проверяем…",
    tabImage: "Изображение",
    tabSite: "Сайт",
    siteTitle: "Проверьте сайт",
    siteDescription: "Вставьте адрес страницы. Мы проверим её изображения и текст.",
    siteLabel: "Адрес страницы",
    siteButton: "Проверить сайт",
    siteFactImages: "До 8 изображений",
    siteFactPrivacy: "Ничего не сохраняется",
    siteChecking: "Проверяем страницу. Это может занять до минуты…",
    siteKicker: "ПРОВЕРКА САЙТА",
    checkAnotherSite: "Проверить другой сайт",
    sv_ai: "Вероятно, есть контент, созданный ИИ",
    sv_real: "Похоже на работу человека",
    sv_uncertain: "Трудно сказать",
    sv_no_content: "Нечего проверять",
    svd_ai: "Большая часть того, что удалось проверить, выглядит созданной ИИ.",
    svd_real: "То, что удалось проверить, выглядит настоящим или написанным человеком.",
    svd_uncertain: "Сигналы слабые или указывают в разные стороны.",
    svd_no_content: "На странице нет подходящих изображений или текста на английском.",
    secImages: "Изображения",
    imgSummary: "{ai} из {n} похожи на созданные ИИ, {real} на настоящие, {u} неясно.",
    imgNone: "Подходящих изображений не найдено. Иконки, логотипы и картинки меньше 150 px мы пропускаем.",
    imgSkipped: "Ещё {k} изображений пропущено (слишком маленькие или не скачались).",
    chipAI: "ИИ",
    chipReal: "Настоящее",
    chipUnclear: "Неясно",
    chipNone: "Нет данных",
    errInvalidUrl: "Это не похоже на адрес сайта. Пример: https://example.com/article",
    errBlocked: "Этот адрес нельзя проверить: он ведёт во внутреннюю или частную сеть.",
    errDns: "Не удалось найти этот сайт.",
    errFetch: "Не удалось открыть эту страницу.",
    errHttp: "Сайт ответил ошибкой ({code}).",
    errRedirects: "Страница слишком много раз перенаправляет.",
    errTimeout: "Проверка заняла слишком много времени и была остановлена.",
    errTooLarge: "Страница слишком большая для проверки.",
    errNotHtml: "По этому адресу не веб-страница.",
    errRate: "Слишком много проверок за короткое время. Подождите несколько минут.",
    errScan: "Во время проверки что-то пошло не так.",
    errNetwork: "Не удалось связаться с сервером проверки. Убедитесь, что backend запущен.",
    faq5Q: "Как работает проверка сайта?",
    faq6Q: "Почему иногда пишет «Трудно сказать»?",
    faq6A: "Когда модели спорят или ни одна не уверена, чёткий ответ был бы догадкой. Честнее так и сказать, чем выдавать вердикт.",
    whyMajorityAI: "Голоса {n} моделей: за ИИ — {a}, за настоящее — {r}. Решает большинство: вердикт — ИИ.",
    whyMajorityReal: "Голоса {n} моделей: за настоящее — {r}, за ИИ — {a}. Решает большинство: вердикт — настоящее.",
    whyTitle: "Почему такой результат",
    whyAllAI: "Все {n} модели согласны: изображение похоже на созданное ИИ.",
    whyAllReal: "Все {n} модели согласны: это похоже на настоящее фото.",
    whyLeaningAI: "{a} из {n} моделей склоняются к ИИ, остальные не уверены.",
    whyLeaningReal: "{r} из {n} моделей склоняются к настоящему, остальные не уверены.",
    whySplit: "Модели спорят: за «ИИ» — {a}, за «настоящее» — {r}. Именно это расхождение главная причина, почему ответ неясный.",
    whySplitUnclear: "Модели спорят: за «ИИ» — {a}, за «настоящее» — {r}. Именно это расхождение главная причина, почему ответ неясный.",
    whyUnsure: "Ни одна модель не уверена. Изображение на границе между настоящим и созданным ИИ.",
    factorsIntro: "Что снижает надёжность проверки:",
    factorSmall: "Изображение маленькое ({w} x {h}). Модели лучше работают с изображениями побольше.",
    factorCompressed: "JPEG сильно сжат, как бывает в мессенджерах и соцсетях. Сжатие стирает следы, по которым работают модели.",
    factorOffCenter: "Изображение широкое или высокое, поэтому модели смотрят только на его центральный квадрат.",
    nextAI: "Что делать: не полагайтесь только на этот сервис. Проверьте, откуда взято изображение, и поищите оригинал.",
    nextReal: "Что делать: это не доказывает, что изображение настоящее. Если это важно, проверьте источник.",
    nextUnsure: "Что делать: попробуйте исходный файл (не скриншот и не копию из мессенджера) и проверьте источник.",
    whyNote: "Модели не могут указать конкретную деталь на изображении. Каждая выдаёт вероятность по закономерностям, которые выучила на миллионах примеров.",
    votesTitle: "Как проголосовала каждая модель",
    resultUncertain: "Трудно сказать",
    resultUncertainExplanation: "Модель не уверена. Изображение находится между настоящим и созданным ИИ, поэтому не полагайтесь на этот результат.",
    scaleLabel: "Вероятность, что изображение создано ИИ",
    scaleReal: "Настоящее",
    scaleUnclear: "Неясно",
    scaleAI: "ИИ",
    navFaq: "Вопросы",
    navTeam: "Команда",
    detailsProbability: "Вероятность ИИ",
    detailsTime: "Время проверки",
    detailsFormat: "Формат",
    faqKicker: "ПОЛЕЗНО ЗНАТЬ",
    faqTitle: "Вопросы и ограничения.",
    faqDescription: "Что умеет проверка и где она может ошибаться.",
    faq1Q: "Результат может быть неверным?",
    faq1A: "Да. Модель выдаёт вероятность, а не доказательство. Новые генераторы изображений, сильное сжатие, скриншоты и обработанные фото могут привести к ошибке в обе стороны.",
    faq2Q: "Моё изображение сохраняется?",
    faq2A: "В этом прототипе сервер читает изображение в памяти только для проверки и не сохраняет его. Всё равно загружайте только изображения, которые разрешено использовать.",
    faq3Q: "Какие изображения подходят лучше всего?",
    faq3A: "JPG или PNG до 10 МБ. Модель смотрит на центральную область 384 x 384, поэтому очень маленькие картинки, иконки и миниатюры дают ненадёжный результат.",
    faq4Q: "Можно ли проверять видео?",
    faq4A: "Пока нет. Текущая версия проверяет только отдельные изображения. Видео запланировано на будущее.",
    modelLabel: "Модель",
    secondsShort: "с",
    statusIdle: ""
  },

  kz: {
    navHow: "Қалай жұмыс істейді",
    navAbout: "Жоба туралы",
    eyebrow: "AI мазмұнын тексеру",
    heroTitleOne: "Мұқият қараңыз.",
    heroTitleTwo: "Не көріп тұрғаныңызды біліңіз.",
    heroDescription: "Фото жүктеңіз немесе сайт сілтемесін қойыңыз, оның AI жасаған-жасамағанын тексеріңіз. Барлығына түсінікті әрі қарапайым.",
    cardLabel: "AI ТЕКСЕРУ",
    stepLabel: "1 / 2 ҚАДАМ",
    uploadTitle: "Суретті жүктеңіз",
    uploadDescription: "Құрылғыңыздан суретті таңдаңыз немесе осы жерге сүйреп әкеліңіз.",
    chooseButton: "Суретті таңдау",
    uploadHint: "JPG немесе PNG · 10 МБ дейін",
    imageSelected: "СУРЕТ ТАҢДАЛДЫ",
    analyzeButton: "Суретті тексеру",
    removeImage: "Суретті өшіру",
    privacyNote: "Тек пайдалануға рұқсатыңыз бар суреттерді жүктеңіз.",
    noFile: "Алдымен суретті таңдаңыз.",
    invalidType: "JPG немесе PNG форматындағы суретті таңдаңыз.",
    tooLarge: "Файл көлемі 10 МБ-тан үлкен. Басқа суретті таңдаңыз.",
    fileReady: "Сурет таңдалды және тексеруге дайын.",
    apiNotConnected: "Сурет дайын, бірақ анықтау API әлі қосылмаған. Backend мекенжайын script.js файлының басындағы API_ENDPOINT айнымалысына енгізіңіз.",
    analyzing: "Сурет тексеріліп жатыр…",
    apiError: "Тексеру орындалмады. Backend жұмыс істеп тұрғанын және API мекенжайын тексеріңіз.",
    badResponse: "API жауап берді, бірақ нәтиже форматы танылмады. Backend қайтарған өрістерді тексеріңіз.",
    checkAnother: "Басқа суретті тексеру",
    confidenceLabel: "Модель сенімділігі",
    resultDisclaimer: "AI анықтауы қателесуі мүмкін. Нәтижені дәлел емес, болжам ретінде қабылдаңыз.",
    resultAI: "AI жасаған болуы мүмкін",
    resultReal: "Шынайы сурет болуы мүмкін",
    resultUnknown: "Тексеру аяқталды",
    resultAIExplanation: "Модель бұл суретті AI жасаған болуы мүмкін деп жіктеді.",
    resultRealExplanation: "Модель бұл суретті шынайы болуы мүмкін деп жіктеді.",
    resultKicker: "ТЕКСЕРУ НӘТИЖЕСІ",
    heroFootnote: "Интернеттегі суреттерге сыни көзқараспен қараудың оңай жолы.",
    howKicker: "ҚАЛАЙ ЖҰМЫС ІСТЕЙДІ",
    howTitle: "Үш қарапайым қадам.",
    howDescription: "Күрделі баптаулар қажет емес. Суретті таңдап, нәтижені қараңыз.",
    stepOneTitle: "Фото жүктеңіз немесе сілтеме қойыңыз",
    stepOneDescription: "JPG немесе PNG файлын таңдаңыз не веб-бет мекенжайын қойыңыз.",
    stepTwoTitle: "Тексеруді бастаңыз",
    stepTwoDescription: "Бірнеше модель суретті не беттің суреттері мен мәтінін талдайды.",
    stepThreeTitle: "Нәтижені қараңыз",
    stepThreeDescription: "Қорытындыны, модельдер қалай дауыс бергенін және неге екенін қарапайым тілмен көресіз.",
    aboutKicker: "DEEPCHECK ТУРАЛЫ",
    aboutTitle: "Суреттер шынайы көрінуі мүмкін. Тексеру оңай болуы керек.",
    aboutDescription: "DeepCheck AI жасаған суреттерді түсінікті түрде тексеруге көмектесу үшін жасалған.",
    aboutDisclaimer: "Модель қателесуі мүмкін, әсіресе өңделген, сығылған немесе таныс емес суреттерде. Суреттің дереккөзі мен мәнмәтінін де ескеріңіз.",
    sampleTag: "КӨРНЕКІ МЫСАЛ",
    sampleCaption: "Бұл — иллюстрация, нақты тексеру нәтижесі емес.",
    footerText: "Интернеттегі суреттерге мұқият қарауға көмектесеміз.",
    buttonWorking: "Тексерілуде…",
    tabImage: "Сурет",
    tabSite: "Сайт",
    siteTitle: "Сайтты тексеріңіз",
    siteDescription: "Бет мекенжайын қойыңыз. Біз оның суреттері мен мәтінін тексереміз.",
    siteLabel: "Бет мекенжайы",
    siteButton: "Сайтты тексеру",
    siteFactImages: "8 суретке дейін",
    siteFactPrivacy: "Ештеңе сақталмайды",
    siteChecking: "Бет тексерілуде. Бұл бір минутқа дейін созылуы мүмкін…",
    siteKicker: "САЙТТЫ ТЕКСЕРУ",
    checkAnotherSite: "Басқа сайтты тексеру",
    sv_ai: "AI жасаған мазмұн болуы мүмкін",
    sv_real: "Адам жасағанға ұқсайды",
    sv_uncertain: "Айту қиын",
    sv_no_content: "Тексеретін ештеңе жоқ",
    svd_ai: "Тексерілгеннің көбі AI жасағандай көрінеді.",
    svd_real: "Тексерілгені шынайы немесе адам жазғандай көрінеді.",
    svd_uncertain: "Белгілер әлсіз немесе әр жаққа бағыттайды.",
    svd_no_content: "Бетте жарамды суреттер немесе ағылшын мәтіні табылмады.",
    secImages: "Суреттер",
    imgSummary: "{n} суреттің {ai} AI жасағандай, {real} шынайыдай, {u} белгісіз.",
    imgNone: "Жарамды суреттер табылмады. Белгішелер, логотиптер және 150 px-тен кіші суреттерді өткізіп жібереміз.",
    imgSkipped: "Тағы {k} сурет өткізілді (тым кішкентай немесе жүктелмеді).",
    chipAI: "AI",
    chipReal: "Шынайы",
    chipUnclear: "Белгісіз",
    chipNone: "Дерек жоқ",
    errInvalidUrl: "Бұл сайт мекенжайына ұқсамайды. Мысалы: https://example.com/article",
    errBlocked: "Бұл мекенжайды тексеру мүмкін емес: ол ішкі немесе жеке желіге апарады.",
    errDns: "Бұл сайт табылмады.",
    errFetch: "Бұл бетті ашу мүмкін болмады.",
    errHttp: "Сайт қатемен жауап берді ({code}).",
    errRedirects: "Бет тым көп бағыттайды.",
    errTimeout: "Тексеру тым ұзаққа созылып, тоқтатылды.",
    errTooLarge: "Бет тексеруге тым үлкен.",
    errNotHtml: "Бұл мекенжай веб-бет емес.",
    errRate: "Қысқа уақытта тым көп тексеру. Бірнеше минут күтіңіз.",
    errScan: "Тексеру кезінде бірдеңе дұрыс болмады.",
    errNetwork: "Тексеру серверіне қосыла алмадық. Backend жұмыс істеп тұрғанын тексеріңіз.",
    faq5Q: "Сайтты тексеру қалай жұмыс істейді?",
    faq6Q: "Неге кейде «Айту қиын» деп жазады?",
    faq6A: "Модельдер таласқанда немесе ешқайсысы сенімді болмағанда, нақты жауап болжам болар еді. Қорытынды таңудан гөрі осылай айту адалырақ.",
    whyMajorityAI: "{n} модель дауысы: AI жағына — {a}, шынайы жағына — {r}. Көпшілік шешеді: қорытынды — AI.",
    whyMajorityReal: "{n} модель дауысы: шынайы жағына — {r}, AI жағына — {a}. Көпшілік шешеді: қорытынды — шынайы.",
    whyTitle: "Неге бұл нәтиже",
    whyAllAI: "Барлық {n} модель келіседі: сурет AI жасаған сияқты.",
    whyAllReal: "Барлық {n} модель келіседі: бұл шынайы фотоға ұқсайды.",
    whyLeaningAI: "{n} модельдің {a} моделі AI жағына бейім, қалғандары сенімді емес.",
    whyLeaningReal: "{n} модельдің {r} моделі шынайы жағына бейім, қалғандары сенімді емес.",
    whySplit: "Модельдер таласады: «AI» — {a}, «шынайы» — {r}. Жауап белгісіз болуының басты себебі осы.",
    whySplitUnclear: "Модельдер таласады: «AI» — {a}, «шынайы» — {r}. Жауап белгісіз болуының басты себебі осы.",
    whyUnsure: "Ешбір модель сенімді емес. Сурет шынайы мен AI жасаған арасындағы шекарада тұр.",
    factorsIntro: "Тексеру сенімділігін төмендететін жайттар:",
    factorSmall: "Сурет кішкентай ({w} x {h}). Модельдер үлкенірек суреттермен жақсы жұмыс істейді.",
    factorCompressed: "JPEG қатты сығылған, мессенджерлер мен әлеуметтік желілерде осылай болады. Сығу модельдер іздейтін іздерді өшіреді.",
    factorOffCenter: "Сурет енді немесе биік, сондықтан модельдер тек оның ортаңғы шаршысын қарайды.",
    nextAI: "Не істеу керек: тек осы қызметке сенбеңіз. Суреттің қайдан алынғанын тексеріп, түпнұсқаны іздеңіз.",
    nextReal: "Не істеу керек: бұл суреттің шынайы екенін дәлелдемейді. Маңызды болса, дереккөзін тексеріңіз.",
    nextUnsure: "Не істеу керек: бастапқы файлды (скриншот немесе мессенджер көшірмесі емес) қолданып көріңіз және дереккөзін тексеріңіз.",
    whyNote: "Модельдер суреттегі нақты бөлшекті көрсете алмайды. Әрқайсысы миллиондаған мысалдан үйренген заңдылықтар бойынша ықтималдық береді.",
    votesTitle: "Әр модель қалай дауыс берді",
    resultUncertain: "Айту қиын",
    resultUncertainExplanation: "Модель сенімді емес. Сурет шынайы мен AI жасаған арасында тұр, сондықтан бұл нәтижеге сүйенбеңіз.",
    scaleLabel: "Суреттің AI жасаған болу ықтималдығы",
    scaleReal: "Шынайы",
    scaleUnclear: "Белгісіз",
    scaleAI: "AI",
    navFaq: "Сұрақтар",
    navTeam: "Команда",
    detailsProbability: "AI ықтималдығы",
    detailsTime: "Тексеру уақыты",
    detailsFormat: "Формат",
    faqKicker: "БІЛГЕН ЖӨН",
    faqTitle: "Сұрақтар мен шектеулер.",
    faqDescription: "Тексеру нені істей алады және қайда қателесуі мүмкін.",
    faq1Q: "Нәтиже қате болуы мүмкін бе?",
    faq1A: "Иә. Модель дәлел емес, ықтималдық береді. Жаңа генераторлар, қатты сығу, скриншоттар және өңделген суреттер екі жаққа да қате жауап беруі мүмкін.",
    faq2Q: "Суретім сақталады ма?",
    faq2A: "Бұл прототипте сервер суретті тек тексеру үшін жадта оқиды және сақтамайды. Дегенмен тек пайдалануға рұқсатыңыз бар суреттерді жүктеңіз.",
    faq3Q: "Қандай суреттер жақсы жұмыс істейді?",
    faq3A: "10 МБ дейінгі JPG немесе PNG. Модель суреттің ортаңғы 384 x 384 аймағын қарайды, сондықтан өте кішкентай суреттер мен белгішелер сенімсіз нәтиже береді.",
    faq4Q: "Видеоны тексеруге бола ма?",
    faq4A: "Әзірге жоқ. Қазіргі нұсқа тек жеке суреттерді тексереді. Видео болашаққа жоспарланған.",
    modelLabel: "Модель",
    secondsShort: "с",
    statusIdle: ""
  }
};

Object.entries(window.DC_TEXTS || {}).forEach(([key, [en, ru, kz]]) => {
  translations.en[key] = en;
  translations.ru[key] = ru;
  translations.kz[key] = kz;
});

const languageButton = document.getElementById("languageButton");
const languageMenu = document.getElementById("languageMenu");
const fileInput = document.getElementById("fileInput");
const dropArea = document.getElementById("dropArea");
const uploadState = document.getElementById("uploadState");
const previewState = document.getElementById("previewState");
const previewImage = document.getElementById("previewImage");
const fileName = document.getElementById("fileName");
const fileMeta = document.getElementById("fileMeta");
const chooseButton = document.getElementById("chooseButton");
const removeImageButton = document.getElementById("removeImageButton");
const analyzeButton = document.getElementById("analyzeButton");
const statusMessage = document.getElementById("statusMessage");
const resultCard = document.getElementById("resultCard");
const checkAnotherButton = document.getElementById("checkAnotherButton");

let selectedFile = null;
let previewUrl = null;
let currentLanguage = getSavedLanguage();

function getSavedLanguage() {
  try {
    const saved = localStorage.getItem("deepcheck-language");
    return saved && translations[saved] ? saved : "en";
  } catch {
    return "en";
  }
}

function t(key) {
  return translations[currentLanguage]?.[key] ??
         translations.en[key] ??
         key;
}

function fmt(key, values = {}) {
  return t(key).replace(/\{(\w+)\}/g, (_, name) => values[name] ?? "");
}

let lastResult = null;
let lastSite = null;

function setLanguage(language) {
  if (!translations[language]) return;

  currentLanguage = language;
  document.documentElement.lang = language === "kz" ? "kk" : language;

  document.querySelectorAll("[data-i18n]").forEach((element) => {
    const key = element.dataset.i18n;
    if (translations[language][key] !== undefined) {
      element.textContent = translations[language][key];
    }
  });

  document.querySelectorAll("[data-i18n-label]").forEach((element) => element.setAttribute("aria-label", t(element.dataset.i18nLabel)));

  languageButton.firstChild.textContent = language.toUpperCase() + " ";
  languageButton.setAttribute("aria-expanded", "false");
  languageMenu.classList.add("hidden");

  try {
    localStorage.setItem("deepcheck-language", language);
  } catch {

  }

  if (selectedFile) {
    analyzeButton.querySelector("span").textContent = t("analyzeButton");
  }

  if (lastResult && !resultCard.classList.contains("hidden")) {
    showResult(lastResult, { scroll: false });
    renderHeat();
  }

  if (lastSite && !document.getElementById("siteReport").classList.contains("hidden")) {
    renderSiteReport(lastSite, { scroll: false });
  }

  if (!analyzeButton.disabled && analyzeButton.classList.contains("is-loading")) {
    analyzeButton.querySelector("span").textContent = t("buttonWorking");
  }

  document.dispatchEvent(new Event("deepcheck:language"));
}


languageButton.addEventListener("click", () => {
  const open = languageMenu.classList.contains("hidden");
  languageMenu.classList.toggle("hidden", !open);
  languageButton.setAttribute("aria-expanded", String(open));
});

languageMenu.querySelectorAll("[data-language]").forEach((button) => {
  button.addEventListener("click", () => {
    setLanguage(button.dataset.language);
  });
});

document.addEventListener("click", (event) => {
  if (!event.target.closest(".language-switcher")) {
    languageMenu.classList.add("hidden");
    languageButton.setAttribute("aria-expanded", "false");
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    languageMenu.classList.add("hidden");
    languageButton.setAttribute("aria-expanded", "false");
  }
});


function setStatus(message, kind = "info") {
  statusMessage.textContent = message;
  statusMessage.className =
    "status-message" + (message ? ` is-${kind}` : "");
}

function formatBytes(bytes) {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function validateFile(file) {
  if (!file) return t("noFile");

  const extensionOk = /\.(jpe?g|png)$/i.test(file.name);

  if (!ALLOWED_TYPES.includes(file.type) && !extensionOk) {
    return t("invalidType");
  }

  if (file.size > MAX_FILE_SIZE) {
    return t("tooLarge");
  }

  return "";
}

function handleFile(file) {
  const error = validateFile(file);

  if (error) {
    setStatus(error, "error");
    return;
  }

  if (previewUrl) {
    URL.revokeObjectURL(previewUrl);
  }

  selectedFile = file;
  previewUrl = URL.createObjectURL(file);

  previewImage.src = previewUrl;
  fileName.textContent = file.name;
  fileMeta.textContent = formatBytes(file.size);

  uploadState.classList.add("hidden");
  previewState.classList.remove("hidden");
  analyzeButton.disabled = false;
  resultCard.classList.add("hidden");

  setStatus(t("fileReady"), "success");
  fileInput.value = "";
}

function resetImage() {
  selectedFile = null;

  if (previewUrl) {
    URL.revokeObjectURL(previewUrl);
  }

  previewUrl = null;

  previewImage.removeAttribute("src");
  fileName.textContent = "";
  fileMeta.textContent = "";

  uploadState.classList.remove("hidden");
  previewState.classList.add("hidden");

  analyzeButton.disabled = true;
  analyzeButton.classList.remove("is-loading");
  analyzeButton.querySelector("span").textContent = t("analyzeButton");

  resultCard.classList.add("hidden");
  setStatus("");
}


chooseButton.addEventListener("click", (event) => {
  event.stopPropagation();
  fileInput.click();
});

dropArea.addEventListener("click", (event) => {
  if (event.target.closest("button")) return;
  if (event.target === fileInput) return;

  fileInput.click();
});

dropArea.addEventListener("keydown", (event) => {
  if (event.target !== dropArea) return;

  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    fileInput.click();
  }
});

fileInput.addEventListener("change", () => {
  if (fileInput.files?.[0]) {
    handleFile(fileInput.files[0]);
  }
});


["dragenter", "dragover"].forEach((eventName) => {
  dropArea.addEventListener(eventName, (event) => {
    event.preventDefault();
    event.stopPropagation();
    dropArea.classList.add("drag-over");
  });
});

["dragleave", "drop"].forEach((eventName) => {
  dropArea.addEventListener(eventName, (event) => {
    event.preventDefault();
    event.stopPropagation();
    dropArea.classList.remove("drag-over");
  });
});

dropArea.addEventListener("drop", (event) => {
  const file = event.dataTransfer?.files?.[0];

  if (file) {
    handleFile(file);
  }
});

removeImageButton.addEventListener("click", resetImage);
checkAnotherButton.addEventListener("click", resetImage);


function normalizeLabel(data) {
  const raw =
    data?.prediction ??
    data?.label ??
    data?.result ??
    data?.classification ??
    data?.class ??
    data?.status;

  if (typeof data?.is_ai_generated === "boolean") {
    return data.is_ai_generated ? "ai" : "real";
  }

  if (typeof data?.is_fake === "boolean") {
    return data.is_fake ? "ai" : "real";
  }

  if (typeof data?.is_real === "boolean") {
    return data.is_real ? "real" : "ai";
  }

  if (typeof raw === "boolean") {
    return raw ? "ai" : "real";
  }

  const value = String(raw ?? "")
    .toLowerCase()
    .replace(/[\s-]+/g, "_");

  if ([
    "ai",
    "fake",
    "deepfake",
    "ai_generated",
    "synthetic",
    "generated",
    "artificial",
    "fake_image"
  ].includes(value)) {
    return "ai";
  }

  if ([
    "uncertain",
    "unclear",
    "inconclusive",
    "unknown"
  ].includes(value)) {
    return "uncertain";
  }

  if ([
    "real",
    "genuine",
    "authentic",
    "original",
    "real_image",
    "not_fake"
  ].includes(value)) {
    return "real";
  }

  return null;
}

function normalizeConfidence(data) {
  let value =
    data?.confidence ??
    data?.probability ??
    data?.score ??
    data?.confidence_score;

  if (value && typeof value === "object") {
    value =
      value.ai_generated ??
      value.fake ??
      value.real ??
      value.score;
  }

  if (value === undefined || value === null || value === "") {
    return null;
  }

  const number = Number(value);

  if (!Number.isFinite(number)) {
    return null;
  }

  return Math.round(
    Math.max(0, Math.min(100, number <= 1 ? number * 100 : number))
  );
}

function showResult(data, options = {}) {
  lastResult = data;
  const label = normalizeLabel(data);

  if (!label) {
    throw new Error("unrecognized-response");
  }

  const confidence = normalizeConfidence(data);

  // Position on the Real -> AI scale, in percent.
  let aiPercent = Number(data?.ai_probability) * 100;

  if (!Number.isFinite(aiPercent)) {
    if (label === "uncertain" || confidence === null) {
      aiPercent = 50;
    } else {
      aiPercent = label === "ai" ? confidence : 100 - confidence;
    }
  }

  aiPercent = Math.max(0, Math.min(100, aiPercent));

  const view = {
    ai: { cls: "is-ai", icon: "alert", title: "resultAI", text: "resultAIExplanation" },
    real: { cls: "is-real", icon: "check", title: "resultReal", text: "resultRealExplanation" },
    uncertain: { cls: "is-uncertain", icon: "help", title: "resultUncertain", text: "resultUncertainExplanation" }
  }[label];

  const resultBadge = document.getElementById("resultBadge");
  const resultSymbol = document.getElementById("resultSymbol");
  const resultTitle = document.getElementById("resultTitle");
  const resultDescription = document.getElementById("resultDescription");
  const marker = document.getElementById("spectrumMarker");

  resultBadge.textContent = t("resultKicker");
  resultBadge.className = "result-badge " + view.cls;

  resultSymbol.innerHTML = icon(view.icon);
  resultSymbol.className = "result-symbol " + view.cls;

  resultTitle.textContent = t(view.title);
  resultDescription.textContent = t(view.text);

  document.getElementById("confidenceValue").textContent =
    `${Math.round(aiPercent)}%`;

  marker.className = "spectrum-marker " + view.cls;
  marker.style.left = `${aiPercent}%`;

  const timeMs = Number(data?.processing_time_ms);
  document.getElementById("detailTime").textContent =
    Number.isFinite(timeMs) ? `${(timeMs / 1000).toFixed(2)} ${t("secondsShort")}` : "—";

  document.getElementById("detailFormat").textContent = data?.format || "—";

  const votesBox = document.getElementById("modelVotesBox");
  const votesList = document.getElementById("modelVotes");
  votesList.textContent = "";

  if (Array.isArray(data?.models) && data.models.length) {
    data.models.forEach((item) => {
      const percent = Math.round(Number(item.ai_probability) * 100);
      const row = document.createElement("li");
      const name = document.createElement("span");
      const track = document.createElement("span");
      const fill = document.createElement("span");
      const value = document.createElement("strong");

      name.className = "vote-name";
      name.textContent = item.key;
      track.className = "vote-track";
      fill.style.width = `${percent}%`;
      fill.className = percent >= 65 ? "is-ai" : percent <= 35 ? "is-real" : "is-uncertain";
      value.textContent = `${percent}%`;

      track.appendChild(fill);
      row.append(name, track, value);
      votesList.appendChild(row);
    });
    votesBox.classList.remove("hidden");
  } else {
    votesBox.classList.add("hidden");
  }

  document.getElementById("detailModel").textContent =
    data?.model_version ? `${t("modelLabel")}: ${data.model_version}` : "";

  resultCard.classList.remove("hidden");
  setStatus("");

  renderExplanation(data?.explanation, label);

  if (options.scroll !== false) {
    resultCard.scrollIntoView({
      behavior: "smooth",
      block: "nearest"
    });
  }
}

function renderExplanation(info, label) {
  const box = document.getElementById("whyBox");
  const main = document.getElementById("whyMain");
  const list = document.getElementById("whyFactors");
  const next = document.getElementById("whyNext");

  list.textContent = "";

  if (!info) {
    box.classList.add("hidden");
    return;
  }

  const values = { n: info.total, a: info.ai_votes, r: info.real_votes };
  const mainKey = {
    all_ai: "whyAllAI",
    all_real: "whyAllReal",
    majority_ai: "whyMajorityAI",
    majority_real: "whyMajorityReal",
    leaning_ai: "whyLeaningAI",
    leaning_real: "whyLeaningReal",
    split: label === "uncertain" ? "whySplitUnclear" : "whySplit",
    unsure: "whyUnsure"
  }[info.agreement];

  main.textContent = mainKey ? fmt(mainKey, values) : "";

  const factorKeys = {
    small_image: "factorSmall",
    compressed: "factorCompressed",
    off_center: "factorOffCenter"
  };

  (info.factors || []).forEach((code) => {
    if (!factorKeys[code]) return;

    const item = document.createElement("li");
    item.textContent = fmt(factorKeys[code], { w: info.width, h: info.height });
    list.appendChild(item);
  });

  next.textContent = t({ ai: "nextAI", real: "nextReal", uncertain: "nextUnsure" }[label]);
  box.classList.remove("hidden");
}


/* ===== Three free checks. Kept in this browser: real limits need accounts and payment. ===== */

const DCTrial = (() => {
  const FREE = 3;
  let used = 0;
  let demo = false;

  try {
    used = Number(localStorage.getItem("deepcheck-used")) || 0;
    demo = sessionStorage.getItem("deepcheck-demo") === "1";
  } catch { /* storage is off: count in memory */ }

  const save = (storage, key, value) => { try { window[storage].setItem(key, value); } catch { /* memory only */ } };

  function show() {
    document.getElementById("trialNote").textContent =
      demo ? t("trialDemo") : fmt("trialLeft", { n: Math.max(0, FREE - used) });
  }

  function allow() {
    if (demo || used < FREE) return true;
    document.getElementById("payDialog").showModal();
    return false;
  }

  function spend() {
    used += 1;
    save("localStorage", "deepcheck-used", String(used));
    show();
  }

  function startDemo() {
    demo = true;
    save("sessionStorage", "deepcheck-demo", "1");
    show();
  }

  return { allow, spend, show, startDemo };
})();

document.addEventListener("deepcheck:language", DCTrial.show);
document.getElementById("payGo").addEventListener("click", () => {
  DCTrial.startDemo();
  document.getElementById("payDialog").close();
});
document.getElementById("payPlans").addEventListener("click", () => {
  document.getElementById("payDialog").close();
  document.getElementById("plans").scrollIntoView();
});

/* Heat map of the checked photo: built only when the person asks for it. */
const heatButton = document.getElementById("heatButton");
const heatView = document.getElementById("heatView");
const heat = { file: null, map: null, state: "idle" };   // idle, wait, open, closed, fail

function renderHeat() {
  heatButton.textContent = t({ wait: "heatWait", open: "heatHide" }[heat.state] || "heatShow");
  heatButton.disabled = heat.state === "wait";
  heatView.classList.toggle("hidden", heat.state !== "open" && heat.state !== "fail");
  heatView.classList.toggle("is-failed", heat.state === "fail");
  document.getElementById("heatNote").textContent =
    t(heat.state === "fail" ? "heatFail" : heat.map?.clear === false ? "heatFlat" : "heatNote");
}

function resetHeat() {
  Object.assign(heat, { file: selectedFile, map: null, state: "idle" });
  renderHeat();
}

heatButton.addEventListener("click", async () => {
  if (heat.map) {
    heat.state = heat.state === "open" ? "closed" : "open";
    return renderHeat();
  }
  const file = heat.file;
  heat.state = "wait";
  renderHeat();
  try {
    const body = new FormData();
    body.append("image", file, "image.jpg");
    const response = await fetch(`${API_BASE}/heatmap`, { method: "POST", body });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const map = await response.json();
    if (heat.file !== file) return;
    const image = document.getElementById("heatImage");
    image.src = previewImage.src;
    await image.decode();
    drawHeat(document.getElementById("heatCanvas"), map, image.naturalWidth, image.naturalHeight);
    Object.assign(heat, { map, state: "open" });
  } catch (error) {
    console.error("DeepCheck heat map error:", error);
    heat.state = "fail";
  }
  renderHeat();
});

async function analyzeSelectedImage() {
  if (!selectedFile) {
    setStatus(t("noFile"), "error");
    return;
  }

  if (!API_ENDPOINT.trim()) {
    setStatus(t("apiNotConnected"), "error");
    return;
  }

  if (!DCTrial.allow()) return;

  const buttonLabel = analyzeButton.querySelector("span");

  analyzeButton.disabled = true;
  analyzeButton.classList.add("is-loading");
  buttonLabel.textContent = t("buttonWorking");

  setStatus(t("analyzing"), "info");
  resultCard.classList.add("hidden");

  try {
    const formData = new FormData();

    formData.append(
      API_FILE_FIELD,
      selectedFile,
      selectedFile.name
    );

    const response = await fetch(API_ENDPOINT, {
      method: "POST",
      body: formData
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const data = await response.json();
    resetHeat();
    showResult(data);
    DCTrial.spend();

  } catch (error) {
    console.error("DeepCheck analysis error:", error);

    setStatus(
      error.message === "unrecognized-response"
        ? t("badResponse")
        : t("apiError"),
      "error"
    );

  } finally {
    analyzeButton.disabled = !selectedFile;
    analyzeButton.classList.remove("is-loading");
    buttonLabel.textContent = t("analyzeButton");
  }
}

analyzeButton.addEventListener("click", analyzeSelectedImage);




/* ===== Icons: Solar by 480 Design, CC BY 4.0 ===== */

const ICON_PATHS = {
  alert: '<path fill="currentColor" d="M12 3C9.68925 3 8.23007 5.58716 5.31171 10.7615L4.94805 11.4063C2.52291 15.7061 1.31034 17.856 2.40626 19.428C3.50217 21 6.21356 21 11.6363 21H12.3637C17.7864 21 20.4978 21 21.5937 19.428C22.6897 17.856 21.4771 15.7061 19.0519 11.4063L18.6883 10.7615C15.7699 5.58716 14.3107 3 12 3Z" opacity=".5"/><path fill="currentColor" d="M12 7.25C12.4142 7.25 12.75 7.58579 12.75 8V13C12.75 13.4142 12.4142 13.75 12 13.75C11.5858 13.75 11.25 13.4142 11.25 13V8C11.25 7.58579 11.5858 7.25 12 7.25Z"/><path fill="currentColor" d="M12 17C12.5523 17 13 16.5523 13 16C13 15.4477 12.5523 15 12 15C11.4477 15 11 15.4477 11 16C11 16.5523 11.4477 17 12 17Z"/>',
  check: '<path fill="currentColor" d="M22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2C17.5228 2 22 6.47715 22 12Z" opacity=".5"/><path fill="currentColor" d="M16.0303 8.96967C16.3232 9.26256 16.3232 9.73744 16.0303 10.0303L11.0303 15.0303C10.7374 15.3232 10.2626 15.3232 9.96967 15.0303L7.96967 13.0303C7.67678 12.7374 7.67678 12.2626 7.96967 11.9697C8.26256 11.6768 8.73744 11.6768 9.03033 11.9697L10.5 13.4393L12.7348 11.2045L14.9697 8.96967C15.2626 8.67678 15.7374 8.67678 16.0303 8.96967Z"/>',
  help: '<path fill="currentColor" d="M22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2C17.5228 2 22 6.47715 22 12Z" opacity=".5"/><path fill="currentColor" d="M12 7.75C11.3787 7.75 10.875 8.25368 10.875 8.875C10.875 9.28921 10.5392 9.625 10.125 9.625C9.71079 9.625 9.375 9.28921 9.375 8.875C9.375 7.42525 10.5503 6.25 12 6.25C13.4497 6.25 14.625 7.42525 14.625 8.875C14.625 9.58584 14.3415 10.232 13.883 10.704C13.7907 10.7989 13.7027 10.8869 13.6187 10.9708C13.4029 11.1864 13.2138 11.3753 13.0479 11.5885C12.8289 11.8699 12.75 12.0768 12.75 12.25V13C12.75 13.4142 12.4142 13.75 12 13.75C11.5858 13.75 11.25 13.4142 11.25 13V12.25C11.25 11.5948 11.555 11.0644 11.8642 10.6672C12.0929 10.3733 12.3804 10.0863 12.6138 9.85346C12.6842 9.78321 12.7496 9.71789 12.807 9.65877C13.0046 9.45543 13.125 9.18004 13.125 8.875C13.125 8.25368 12.6213 7.75 12 7.75Z"/><path fill="currentColor" d="M12 17C12.5523 17 13 16.5523 13 16C13 15.4477 12.5523 15 12 15C11.4477 15 11 15.4477 11 16C11 16.5523 11.4477 17 12 17Z"/>',
  info: '<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.5"><circle cx="12" cy="12" r="10"/><path d="M12 17V11"/><path stroke-linejoin="round" d="M12 8H12.0001"/></g>',
  image: '<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.5"><path d="M12 22C7.28595 22 4.92893 22 3.46447 20.5355C2 19.0711 2 16.714 2 12C2 7.28595 2 4.92893 3.46447 3.46447C4.92893 2 7.28595 2 12 2C16.714 2 19.0711 2 20.5355 3.46447C22 4.92893 22 7.28595 22 12C22 16.714 22 19.0711 20.5355 20.5355C19.0711 22 16.714 22 12 22Z"/><circle cx="16" cy="8" r="2"/><path d="M2 12.5001L3.75159 10.9675C4.66286 10.1702 6.03628 10.2159 6.89249 11.0721L11.1822 15.3618C11.8694 16.0491 12.9512 16.1428 13.7464 15.5839L14.0446 15.3744C15.1888 14.5702 16.7369 14.6634 17.7765 15.599L21 18.5001"/></g>',
  text: '<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.5"><path d="M11 22H13C16.7712 22 18.6569 22 19.8284 20.8284C21 19.6569 21 17.7712 21 14V10C21 6.22876 21 4.34315 19.8284 3.17157C18.6569 2 16.7712 2 13 2H11C7.22876 2 5.34315 2 4.17157 3.17157C3 4.34315 3 6.22876 3 10V14C3 17.7712 3 19.6569 4.17157 20.8284C5.34315 22 7.22876 22 11 22Z"/><path d="M8 12H16"/><path d="M8 8H16"/><path d="M8 16H13"/></g>',
  globe: '<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.5"><path d="M22 12C22 13.3132 21.7413 14.6136 21.2388 15.8268C20.7362 17.0401 19.9997 18.1425 19.0711 19.0711C18.1425 19.9997 17.0401 20.7362 15.8268 21.2388C14.6136 21.7413 13.3132 22 12 22C10.6868 22 9.38642 21.7413 8.17317 21.2388C6.95991 20.7362 5.85752 19.9997 4.92893 19.0711C4.00035 18.1425 3.26375 17.0401 2.7612 15.8268C2.25866 14.6136 2 13.3132 2 12C2 10.6868 2.25866 9.38642 2.76121 8.17316C3.26375 6.95991 4.00035 5.85752 4.92893 4.92893C5.85752 4.00035 6.95991 3.26375 8.17317 2.7612C9.38642 2.25866 10.6868 2 12 2C13.3132 2 14.6136 2.25866 15.8268 2.76121C17.0401 3.26375 18.1425 4.00035 19.0711 4.92893C19.9997 5.85752 20.7362 6.95991 21.2388 8.17317C21.7413 9.38642 22 10.6868 22 12L22 12Z"/><path d="M16 12C16 13.3132 15.8965 14.6136 15.6955 15.8268C15.4945 17.0401 15.1999 18.1425 14.8284 19.0711C14.457 19.9997 14.016 20.7362 13.5307 21.2388C13.0454 21.7413 12.5253 22 12 22C11.4747 22 10.9546 21.7413 10.4693 21.2388C9.98396 20.7362 9.54301 19.9997 9.17157 19.0711C8.80014 18.1425 8.5055 17.0401 8.30448 15.8268C8.10346 14.6136 8 13.3132 8 12C8 10.6868 8.10346 9.38642 8.30448 8.17316C8.5055 6.95991 8.80014 5.85752 9.17157 4.92893C9.54301 4.00035 9.98396 3.26375 10.4693 2.7612C10.9546 2.25866 11.4747 2 12 2C12.5253 2 13.0454 2.25866 13.5307 2.76121C14.016 3.26375 14.457 4.00035 14.8284 4.92893C15.1999 5.85752 15.4945 6.95991 15.6955 8.17317C15.8965 9.38642 16 10.6868 16 12L16 12Z"/><path d="M2 12H22"/></g>'
};

Object.assign(ICON_PATHS, window.DC_ICONS || {});

document.querySelectorAll("[data-icon]").forEach((element) => {
  element.innerHTML = icon(element.dataset.icon);
});

function icon(name) {
  return `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${ICON_PATHS[name] || ""}</svg>`;
}

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]
  ));
}

/* ===== Website check ===== */

const SCAN_ENDPOINT = `${API_BASE}/scan-url`;

const siteForm = document.getElementById("siteForm");
const siteInput = document.getElementById("siteInput");
const siteButton = document.getElementById("siteButton");
const siteReport = document.getElementById("siteReport");

const modeTabs = [...document.querySelectorAll("[data-mode]")];

function setMode(mode, options = {}) {
  modeTabs.forEach((tab) => {
    const active = tab.dataset.mode === mode;
    tab.classList.toggle("is-active", active);
    tab.setAttribute("aria-selected", String(active));
    tab.tabIndex = active ? 0 : -1;
    document.getElementById(tab.getAttribute("aria-controls")).classList.toggle("hidden", !active);
  });

  document.querySelectorAll("[data-report]").forEach((report) => report.classList.add("hidden"));
  setStatus("");

  if (options.focus) modeTabs.find((tab) => tab.dataset.mode === mode).focus();
}

modeTabs.forEach((tab, index) => {
  tab.addEventListener("click", () => setMode(tab.dataset.mode));
  tab.addEventListener("keydown", (event) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = modeTabs[(index + step + modeTabs.length) % modeTabs.length];
    setMode(next.dataset.mode, { focus: true });
  });
});

class ScanFailure extends Error {
  constructor(code, info) {
    super(code);
    this.code = code;
    this.info = info;
  }
}

function scanErrorMessage(error) {
  const map = {
    invalid_url: "errInvalidUrl",
    blocked_address: "errBlocked",
    blocked_port: "errBlocked",
    dns_failed: "errDns",
    fetch_failed: "errFetch",
    http_error: "errHttp",
    too_many_redirects: "errRedirects",
    timeout: "errTimeout",
    too_large: "errTooLarge",
    not_html: "errNotHtml",
    rate_limited: "errRate",
    scan_failed: "errScan"
  };

  if (error instanceof ScanFailure) {
    return fmt(map[error.code] || "errScan", { code: error.info });
  }

  return t("errNetwork");
}

async function scanWebsite(event) {
  event.preventDefault();

  const address = siteInput.value.trim();

  if (!address) {
    setStatus(t("errInvalidUrl"), "error");
    siteInput.focus();
    return;
  }

  if (!DCTrial.allow()) return;

  const label = siteButton.querySelector("span");

  siteButton.disabled = true;
  siteButton.classList.add("is-loading");
  label.textContent = t("buttonWorking");
  siteReport.classList.add("hidden");
  setStatus(t("siteChecking"), "info");

  try {
    const response = await fetch(SCAN_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: address })
    });

    let data = null;

    try {
      data = await response.json();
    } catch {
      data = null;
    }

    if (!response.ok) {
      throw new ScanFailure(data?.detail?.code, data?.detail?.info);
    }

    renderSiteReport(data);
    DCTrial.spend();
    setStatus("");
  } catch (error) {
    console.error("DeepCheck website scan error:", error);
    setStatus(scanErrorMessage(error), "error");
  } finally {
    siteButton.disabled = false;
    siteButton.classList.remove("is-loading");
    label.textContent = t("siteButton");
  }
}

siteForm.addEventListener("submit", scanWebsite);

function verdictChip(verdict) {
  const map = {
    ai: ["is-ai", "chipAI"],
    real: ["is-real", "chipReal"],
    uncertain: ["is-uncertain", "chipUnclear"]
  };
  const [cls, key] = map[verdict] || ["is-neutral", "chipNone"];
  return `<span class="chip ${cls}">${esc(t(key))}</span>`;
}

function renderSiteReport(data, options = {}) {
  lastSite = data;

  const verdict = data.site_verdict;
  const view = {
    ai: ["is-ai", "alert"],
    real: ["is-real", "check"],
    uncertain: ["is-uncertain", "help"],
    no_content: ["is-neutral", "info"]
  }[verdict] || ["is-neutral", "info"];

  let host = "";

  try {
    host = new URL(data.url).hostname;
  } catch {
    host = data.url;
  }

  const images = data.images || {};
  const items = Array.isArray(images.items) ? images.items : [];

  const imageLine = images.analyzed
    ? fmt("imgSummary", { ai: images.ai, n: images.analyzed, real: images.real, u: images.uncertain })
    : t("imgNone");

  const skippedLine = images.skipped && images.analyzed
    ? `<p class="part-note">${esc(fmt("imgSkipped", { k: images.skipped }))}</p>`
    : "";

  const gallery = items.map((item) => {
    const percent = Math.round(item.ai_probability * 100);
    const votes = (item.models || [])
      .map((m) => `${m.key} ${Math.round(m.ai_probability * 100)}%`)
      .join(", ");
    const thumb = String(item.thumbnail || "").startsWith("data:image/jpeg;base64,")
      ? item.thumbnail
      : "";

    return `
      <figure class="shot" title="${esc(votes)}">
        <img src="${thumb}" alt="" loading="lazy">
        <figcaption>
          ${verdictChip(item.prediction)}
          <span class="shot-percent">${percent}%</span>
          <small>${esc(item.width)} × ${esc(item.height)}</small>
        </figcaption>
      </figure>`;
  }).join("");

  siteReport.innerHTML = `
    <div class="result-topline">
      <span class="result-badge ${view[0]}">${esc(t("siteKicker"))}</span>
      <button class="text-button" type="button" data-action="another">${esc(t("checkAnotherSite"))}</button>
    </div>

    <div class="report-site">
      <span class="report-host">${esc(host)}</span>
      ${data.title ? `<span class="report-title">${esc(data.title)}</span>` : ""}
    </div>

    <div class="result-main">
      <div class="result-symbol ${view[0]}">${icon(view[1])}</div>
      <div class="result-copy">
        <h3>${esc(t("sv_" + verdict))}</h3>
        <p>${esc(t("svd_" + verdict))}</p>
      </div>
    </div>

    <div class="report-parts">
      <article class="report-part">
        <div class="part-head">${icon("image")}<h4>${esc(t("secImages"))}</h4>${verdictChip(images.verdict)}</div>
        <p>${esc(imageLine)}</p>
        ${skippedLine}
      </article>
    </div>

    ${gallery ? `<div class="gallery">${gallery}</div>` : ""}

    <p class="result-disclaimer">${esc(t("resultDisclaimer"))}</p>`;

  siteReport.classList.remove("hidden");

  if (options.scroll !== false) {
    siteReport.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
}

siteReport.addEventListener("click", (event) => {
  if (event.target.closest('[data-action="another"]')) {
    siteReport.classList.add("hidden");
    siteInput.value = "";
    siteInput.focus();
  }
});

document.getElementById("currentYear").textContent =
  new Date().getFullYear();

setLanguage(currentLanguage);


(() => {
  "use strict";

  const canvas = document.getElementById("cipherReachBackground");
  if (!canvas) return;

  const ctx = canvas.getContext("2d", { alpha: true });
  if (!ctx) return;

  const ART_COLS = 96;

  const MAP = [
    "..........................................................................................okc8k8",
    "........................................................................................48okgkl9",
    "........................................................................................hecookcd",
    "..................................................................................vulckgir.oogdd",
    "................................................................................vqilgg.kihgg8c9g",
    "...........................................................................wtskppmvphcggh.d44gca",
    "........................................................................xpgkkkppmvvl555678754.gd",
    "......................................................................okskkhkslhmvi95444a854..4g",
    "........v8.4cg.k.ccy................................................ys.ksxxskokkkpako5889a5654g.",
    ".....8uppk.89gpdhpklk.c8g8cggokx.................................yklyyloolkhkko9d.9bk448kl.c8845",
    "....4c.hvktokokkakpplkohdgkkkklqx.........................xxkcgoymmmmmlhl8kokks8d....c545855..5.",
    "..qg8.hvu.ggkoptkdo.sshkklok5klkgx......................kskmpklmmmtddchxlk8wwok9c...95599.54444.",
    "cdkg8kpppoockghpmptkkkhkhkopwoppkkggk.................gophgpppisthtdcgtms8kklogcc....888.9544.4.",
    "qqk8.c88a8cccoilullpokhkdkokpllltodgkcck............okmggkdhf8k8ollpdxplo8kgdgk99......44.984..5",
    "dlcc8g5868gck8cpzyyxlkokkcggkolmxlcsokgoc..........cplk5.xx88...ooodlypoogkgkoc8d9.8.cg.4.tg..45",
    "h8c..469a88...oovvmyxsggcgk8lsplllkltmokgo.........4lix..kk......e8lmmdgcggddc8c88.89c4...kc....",
    "c..4.5546844..clutyyyxphkc88kgdkkkkgdkgplpx.........k8o.........xpsyppddcccc9d88c..s4...........",
    "g.44.48.54....8hlpxyuxxwkkcccgc8.c..dc5klppx...................xplktdockocc888c.c.gs............",
    "c5.4.44.4..c8..klllttxttsgcsw.c..8cc8g.ghlpk..................kxkllgedolso8kk8c..8g..............",
    ".644......okc..kpiplhslssggoswc.dwdd.cc.xpldc.................yi8mmdh9kkoo8kk88g.8..............",
    "4.7544...gso....kospokkkkgooos..dsxd..d.y8oldx................tkookotc.csg848gwo................",
    "4554.4..8t8.......cg88ssggkkoo8c88o8..g.o.4ydq................kkpcchcd.os4ss.gw.................",
    "..44...4u.............wscgswgoggc...8cc....sck.................lp8cl.w5kk4ss.....................",
    ".....4.k..................swkkkhdc..8g.c.w.....................plccldwwg84......................",
    "46..........................48gdolc..c.d.o.....................lk8kkd.wkd8......................",
    "...5..........................8dgkc..wcgd8.....................yg.pd9..kk84......................",
    "..5.5.........................cc.kc..wxxc......................xp8occ..oog8......................",
    "...d..........................os.g...4ws.......................gl9c8s4.wwsk......................",
    "..............................os................................l98cw4..........................",
    "g...............................................................kc.9............................"
  ];

  const SPLIT_COL = 48;
  const GLYPHS = ["0", "1", "X", "x", ">", "$", "s", "S", "-", ".", "/"];
  const reduceMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  );

  let width = 0;
  let height = 0;
  let dpr = 1;
  let cells = [];
  let pointer = { x: -1000, y: -1000, active: false };
  let animationFrame = 0;
  let lastTime = 0;
  let disposed = false;

  function resize() {
    const bounds = canvas.getBoundingClientRect();

    width = Math.max(1, bounds.width || window.innerWidth);
    height = Math.max(1, bounds.height || window.innerHeight);
    dpr = Math.min(2, window.devicePixelRatio || 1);

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const cellSize = Math.min(
      width / ART_COLS,
      height / Math.max(MAP.length, 24)
    );

    const artWidth = ART_COLS * cellSize;
    const artHeight = MAP.length * cellSize;
    const startX = (width - artWidth) / 2;
    const startY = (height - artHeight) / 2;

    cells = [];

    MAP.forEach((row, rowIndex) => {
      for (let col = 0; col < Math.min(row.length, ART_COLS); col++) {
        const token = row[col];

        if (token === ".") continue;

        const value = parseInt(token, 36);

        if (!Number.isFinite(value)) continue;

        const tone = value >> 2;
        if (tone < 1) continue;

        cells.push({
          x: startX + (col + 0.5) * cellSize,
          y: startY + (rowIndex + 0.5) * cellSize,
          col,
          row: rowIndex,
          tone,
          variant: value & 3,
          cellSize
        });
      }
    });

    draw(reduceMotion.matches ? 0 : performance.now());
  }

  function draw(time) {
    if (disposed) return;

    ctx.clearRect(0, 0, width, height);

    const cycle = (time / 1000) % 8;

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    for (const cell of cells) {
      const toneStrength = Math.min(1, cell.tone / 8);
      let alpha = 0.18 + toneStrength * 0.28;

      let wave = 0;

      if (cycle < 3.5 && cell.col >= SPLIT_COL) {
        const front =
          ART_COLS - 1 -
          (cycle / 3.5) * (ART_COLS - SPLIT_COL);

        wave = Math.exp(-Math.pow((cell.col - front) / 5.5, 2));
      }

      else if (cycle >= 4.1 && cell.col < SPLIT_COL) {
        const progress = (cycle - 4.1) / 3.0;
        const front = SPLIT_COL - progress * SPLIT_COL;

        wave = Math.exp(-Math.pow((cell.col - front) / 5.5, 2));
      }

      let pointerGlow = 0;

      if (pointer.active) {
        const distance = Math.hypot(
          cell.x - pointer.x,
          cell.y - pointer.y
        );

        pointerGlow = Math.max(0, 1 - distance / 150);
      }

      const highlight = Math.min(
        1,
        wave * 0.72 + pointerGlow * 0.45
      );

      alpha = Math.min(0.85, alpha + highlight * 0.35);

      const useAccent =
        highlight > 0.18 ||
        ((cell.col * 3 + cell.row * 5) % 31 === 0);

      const color = useAccent
      ? `rgba(49, 78, 245, ${alpha})`
      : `rgba(43, 50, 75, ${alpha})`;

      ctx.fillStyle = color;

      const size = cell.cellSize;

      if (cell.tone >= 6 && cell.variant === 0) {
        const square = Math.max(1, size * 0.46);

        ctx.fillRect(
          cell.x - square / 2,
          cell.y - square / 2,
          square,
          square
        );
      } else {
        const glyph =
          GLYPHS[(cell.tone + cell.variant * 2) % GLYPHS.length];

        ctx.font = `600 ${Math.max(
          5,
          size * 0.78
        )}px ui-monospace, SFMono-Regular, Menlo, monospace`;

        ctx.fillText(glyph, cell.x, cell.y + size * 0.02);
      }
    }
  }

  function animate(now) {
    if (disposed) return;

    if (!reduceMotion.matches) {
      if (now - lastTime > 24) {
        draw(now);
        lastTime = now;
      }

      animationFrame = requestAnimationFrame(animate);
    }
  }

  function updatePointer(event) {
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    pointer.active = true;

    if (reduceMotion.matches) {
      draw(0);
    }
  }

  function clearPointer() {
    pointer.active = false;

    if (reduceMotion.matches) {
      draw(0);
    }
  }

  resize();

  window.addEventListener("resize", resize, { passive: true });
  window.addEventListener("pointermove", updatePointer, { passive: true });
  window.addEventListener("pointerleave", clearPointer, { passive: true });

  if (!reduceMotion.matches) {
    animationFrame = requestAnimationFrame(animate);
  }

  reduceMotion.addEventListener?.("change", () => {
    cancelAnimationFrame(animationFrame);

    if (reduceMotion.matches) {
      draw(0);
    } else {
      animationFrame = requestAnimationFrame(animate);
    }
  });

  window.addEventListener(
    "pagehide",
    () => {
      disposed = true;

      cancelAnimationFrame(animationFrame);

      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", updatePointer);
      window.removeEventListener("pointerleave", clearPointer);
    },
    { once: true }
  );
})();