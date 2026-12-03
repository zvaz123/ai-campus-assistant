/**
 * Словарь страницы «Абитуриенту» (/admission) на трёх языках.
 * Названия программ и групп остаются как в официальном каталоге СКУ (на русском),
 * а предметы ЕНТ, направления, корпуса, документы и весь интерфейс переводятся.
 */
import type { Locale } from "./locales";

type Plural = (n: number) => string;

export interface AdmissionDict {
  back: string;
  subtitle: string;
  title: string;
  intro: string;
  namesNote: string;
  search: string;
  subjectsAria: string;
  allSubjects: string;
  areaAria: string;
  allAreas: string;
  myScore: string;
  sortAria: string;
  sort: { none: string; chance: string; grantAsc: string; grantDesc: string; priceAsc: string; priceDesc: string; name: string };
  favorites: string;
  favAdd: string;
  favRemove: string;
  favEmpty: string;
  found: string;
  showMore: string;
  group: string;
  groupTitle: string;
  afterCollege: string;
  statGrant: string;
  statRural: string;
  statThreshold: string;
  college: string;
  noData: string;
  places: Plural;
  tagWhat: string;
  tags: Record<"KZ-US" | "KZ" | "IP", string>;
  grantNote: (n: number) => string;
  grantNoteQuota: string;
  chance: Record<"grant" | "rural" | "paid" | "below", string>;
  office: string;
  officeAddress: string;
  officePhones: string[];
  officeHours: string;
  applyOnline: string;
  entTitle: string;
  ent: { subjects: string; max: string; grantPeriod: string; paidPeriods: string; enrollment: string };
  docsTitle: string;
  docs: string[];
  dormsTitle: string;
  dormName: string;
  dormLine: string;
  dormNote: string;
  buildingsTitle: string;
  /** перевод корпусов по id из sku-data (для ru — данные как есть) */
  buildings: Record<string, { name?: string; address?: string; notes: string }> | null;
  sources: string;
  map: { hint: string; route: string; open2gis: string; noAddress: string; frame: string; city: string };
  cmp: {
    add: string;
    added: string;
    limit: string;
    open: string;
    clear: string;
    title: string;
    pickMore: string;
    close: string;
    remove: string;
    price: string;
    subjects: string;
    group: string;
    grant: string;
    rural: string;
    threshold: string;
    chance: string;
    enterScore: string;
    cheaper: string;
    easier: string;
  };
  subjects: Record<string, string> | null;
  areas: Record<string, string> | null;
}

const ruPlaces: Plural = (n) => {
  const d = n % 10;
  const dd = n % 100;
  return `${n} ${d === 1 && dd !== 11 ? "место" : d >= 2 && d <= 4 && (dd < 12 || dd > 14) ? "места" : "мест"}`;
};

const ru: AdmissionDict = {
  back: "Вход",
  subtitle: "Абитуриенту",
  title: "Специальности СКУ им. М. Козыбаева",
  intro: "{n} программ бакалавриата набора 2026–2027: предметы ЕНТ, проходные баллы на грант 2025 и стоимость. Введите свой балл — подскажем, куда вы проходили бы в прошлом году.",
  namesNote: "",
  search: "Поиск по названию: IT, право, 6B06102…",
  subjectsAria: "Предметы ЕНТ",
  allSubjects: "Все предметы ЕНТ",
  areaAria: "Направление",
  allAreas: "Все направления",
  myScore: "Мой балл ЕНТ (из 140)",
  sortAria: "Сортировка",
  sort: { none: "Без сортировки", chance: "Сначала проходные", grantAsc: "Балл на грант ↑", grantDesc: "Балл на грант ↓", priceAsc: "Сначала дешевле", priceDesc: "Сначала дороже", name: "По названию" },
  favorites: "Избранное",
  favAdd: "В избранное",
  favRemove: "Убрать из избранного",
  favEmpty: "Пока пусто. Нажмите ♡ на карточке, чтобы сохранить программу.",
  found: "Найдено: {n}",
  showMore: "Показать ещё {n} из {left}",
  group: "Группа: {name}",
  groupTitle: "Группа программ {code}: {name}",
  afterCollege: "После колледжа: {s}",
  statGrant: "Грант 2025",
  statRural: "Сельская квота",
  statThreshold: "Порог",
  college: "колледж: {n}",
  noData: "нет данных",
  places: ruPlaces,
  tagWhat: "Что значит {tag}",
  tags: {
    "KZ-US": "Программа Международного кампуса СКУ — совместно с Университетом Аризоны (США). Стоимость 5 000 000 ₸ в год.",
    KZ: "Отдельный вариант программы со стоимостью 2 500 000 ₸ в год. Что именно означает пометка, на сайте СКУ не расшифровано — уточните в приёмной комиссии.",
    IP: "Пометка из каталога СКУ, обычная стоимость 671 550 ₸ в год. Расшифровка на сайте не дана — уточните в приёмной комиссии.",
  },
  grantNote: (n) => `По общему конкурсу было всего ${n} ${n === 1 ? "грант" : "гранта"} — поэтому проходной балл высокий.`,
  grantNoteQuota: " Основная часть грантов — по сельской квоте ({n}).",
  chance: {
    grant: "Выше проходного на грант 2025",
    rural: "Проходил бы по сельской квоте 2025",
    paid: "Выше порога — можно на платное",
    below: "Ниже порогового балла",
  },
  office: "Приёмная комиссия",
  officeAddress: "г. Петропавловск, ул. Жумабаева, 114, учебный корпус №6, ауд. 118",
  officePhones: ["8 (7152) 49-30-37", "Call-центр 8 (7152) 35-00-09"],
  officeHours: "09:00–18:00, в период приёма документов — без выходных",
  applyOnline: "Онлайн-подача: {url}",
  entTitle: "ЕНТ и сроки",
  ent: {
    subjects: "5 предметов: история Казахстана, грамотность чтения, математическая грамотность и два профильных предмета",
    max: "максимум {n}",
    grantPeriod: "основное ЕНТ для участия в конкурсе на грант — май–июль",
    paidPeriods: "для платного зачисления ЕНТ можно сдать в январе, марте и августе",
    enrollment: "оригиналы документов в приёмную комиссию — с 10 по 25 августа",
  },
  docsTitle: "Документы для зачисления",
  docs: [
    "заявление на зачисление",
    "документ об образовании (подлинник)",
    "документ, удостоверяющий личность",
    "6 фотографий 3×4 см",
    "медицинская справка по форме 075/у",
    "сертификат ЕНТ",
    "выписка из ведомости творческого / специального экзамена (для педагогических, творческих программ и здравоохранения)",
    "электронное свидетельство о гранте (при наличии)",
    "документы на квоту или преимущественное право (при наличии)",
  ],
  dormsTitle: "Общежития",
  dormName: "Общежитие №{n}",
  dormLine: "{p} мест · {price}/мес",
  dormNote: "Цена для обладателей гранта, 2023–2024; платно — 12 000 ₸/мес. Заявка — astra.ku.edu.kz.",
  buildingsTitle: "Корпуса университета",
  buildings: null,
  map: { hint: "Нажмите на корпус — покажем его на карте и построим маршрут.", route: "Маршрут", open2gis: "2ГИС", noAddress: "Адрес уточняется", frame: "Карта: {name}", city: "Петропавловск" },
  cmp: {
    add: "Сравнить",
    added: "В сравнении",
    limit: "Сравнить можно до 3 программ",
    open: "Сравнить ({n})",
    clear: "Очистить",
    title: "Сравнение программ",
    pickMore: "Выберите ещё хотя бы одну программу",
    close: "Закрыть",
    remove: "Убрать из сравнения",
    price: "Стоимость в год",
    subjects: "Предметы ЕНТ",
    group: "Группа",
    grant: "Грант 2025 (общий конкурс)",
    rural: "Сельская квота 2025",
    threshold: "Пороговый балл",
    chance: "Ваши шансы",
    enterScore: "Введите свой балл ЕНТ в фильтре — покажем шансы",
    cheaper: "дешевле",
    easier: "проще",
  },
  sources: "Источники: {src}. Проходные баллы прошлых лет — ориентир, а не гарантия: каждый год они меняются. Перед подачей документов сверьте данные на {site} и testcenter.kz.",
  subjects: null,
  areas: null,
};

const kk: AdmissionDict = {
  back: "Кіру",
  subtitle: "Талапкерге",
  title: "М. Қозыбаев атындағы СҚУ мамандықтары",
  intro: "2026–2027 жылғы қабылдаудың {n} бакалавриат бағдарламасы: ҰБТ пәндері, 2025 жылғы гранттың өту балдары және оқу ақысы. Балыңызды енгізіңіз — өткен жылы қайда өтер едіңіз, соны көрсетеміз.",
  namesNote: "Бағдарламалар атаулары СҚУ-дың ресми каталогындағыдай (орыс тілінде) берілген.",
  search: "Іздеу: атауы немесе коды, мысалы 6B06102",
  subjectsAria: "ҰБТ пәндері",
  allSubjects: "Барлық ҰБТ пәндері",
  areaAria: "Бағыт",
  allAreas: "Барлық бағыттар",
  myScore: "Менің ҰБТ балым (140-тан)",
  sortAria: "Сұрыптау",
  sort: { none: "Сұрыптаусыз", chance: "Алдымен өтетіндер", grantAsc: "Грант балы ↑", grantDesc: "Грант балы ↓", priceAsc: "Алдымен арзаны", priceDesc: "Алдымен қымбаты", name: "Атауы бойынша" },
  favorites: "Таңдаулылар",
  favAdd: "Таңдаулыларға қосу",
  favRemove: "Таңдаулылардан алып тастау",
  favEmpty: "Әзірге бос. Бағдарламаны сақтау үшін карточкадағы ♡ белгісін басыңыз.",
  found: "Табылды: {n}",
  showMore: "Тағы {n} көрсету ({left} қалды)",
  group: "Топ: {name}",
  groupTitle: "Бағдарламалар тобы {code}: {name}",
  afterCollege: "Колледжден кейін: {s}",
  statGrant: "Грант 2025",
  statRural: "Ауыл квотасы",
  statThreshold: "Шекті балл",
  college: "колледж: {n}",
  noData: "дерек жоқ",
  places: (n) => `${n} орын`,
  tagWhat: "{tag} нені білдіреді",
  tags: {
    "KZ-US": "СҚУ Халықаралық кампусының бағдарламасы — Аризона университетімен (АҚШ) бірлесіп. Оқу ақысы жылына 5 000 000 ₸.",
    KZ: "Бағдарламаның оқу ақысы жылына 2 500 000 ₸ болатын жеке нұсқасы. Белгінің мағынасы СҚУ сайтында түсіндірілмеген — қабылдау комиссиясынан нақтылаңыз.",
    IP: "СҚУ каталогындағы белгі, әдеттегі оқу ақысы жылына 671 550 ₸. Мағынасы сайтта түсіндірілмеген — қабылдау комиссиясынан нақтылаңыз.",
  },
  grantNote: (n) => `Жалпы конкурс бойынша небәрі ${n} грант болды — сондықтан өту балы жоғары.`,
  grantNoteQuota: " Гранттардың негізгі бөлігі — ауыл квотасы бойынша ({n}).",
  chance: {
    grant: "2025 жылғы грант балынан жоғары",
    rural: "2025 жылы ауыл квотасы бойынша өтер едіңіз",
    paid: "Шекті балдан жоғары — ақылы негізде түсуге болады",
    below: "Шекті балдан төмен",
  },
  office: "Қабылдау комиссиясы",
  officeAddress: "Петропавл қ., Жұмабаев к-сі, 114, №6 оқу ғимараты, 118 ауд.",
  officePhones: ["8 (7152) 49-30-37", "Call-орталық 8 (7152) 35-00-09"],
  officeHours: "09:00–18:00, құжат қабылдау кезінде — демалыссыз",
  applyOnline: "Онлайн өтінім: {url}",
  entTitle: "ҰБТ және мерзімдер",
  ent: {
    subjects: "5 пән: Қазақстан тарихы, оқу сауаттылығы, математикалық сауаттылық және екі бейіндік пән",
    max: "ең жоғары балл — {n}",
    grantPeriod: "грант конкурсына қатысу үшін негізгі ҰБТ — мамыр–шілде",
    paidPeriods: "ақылы негізде түсу үшін ҰБТ-ны қаңтарда, наурызда және тамызда тапсыруға болады",
    enrollment: "құжаттардың түпнұсқалары қабылдау комиссиясына 10–25 тамыз аралығында тапсырылады",
  },
  docsTitle: "Оқуға қабылдау құжаттары",
  docs: [
    "оқуға қабылдау туралы өтініш",
    "білімі туралы құжат (түпнұсқа)",
    "жеке басын куәландыратын құжат",
    "3×4 см 6 фотосурет",
    "075/у нысанындағы медициналық анықтама",
    "ҰБТ сертификаты",
    "шығармашылық / арнайы емтихан ведомосынан үзінді (педагогикалық, шығармашылық бағдарламалар мен денсаулық сақтау үшін)",
    "грант туралы электрондық куәлік (бар болса)",
    "квотаға немесе басым құқыққа арналған құжаттар (бар болса)",
  ],
  dormsTitle: "Жатақханалар",
  dormName: "№{n} жатақхана",
  dormLine: "{p} орын · {price}/ай",
  dormNote: "Грант иегерлеріне арналған баға, 2023–2024; ақылы — айына 12 000 ₸. Өтінім — astra.ku.edu.kz.",
  buildingsTitle: "Университет ғимараттары",
  buildings: {
    k1: { name: "№1 оқу ғимараты", address: "Пушкин к-сі, 86 (бас ғимарат)", notes: "Университеттің бас ғимараты. Студенттермен жұмыс департаменті — 152 каб. (жатақханаға орналасу, студенттік мәселелер)." },
    k2: { name: "№2 оқу ғимараты", notes: "1-қабатта — отбасылық кофехана-наубайхана." },
    k3: { name: "№3 оқу ғимараты", notes: "Оқу аудиториялары." },
    k4: { name: "№4 оқу ғимараты", notes: "Асхана — 1-қабат." },
    k5: { name: "№5 оқу ғимараты", notes: "Холлда кофехана және буфет — 1-қабат." },
    k6: { name: "№6 оқу ғимараты", address: "Жұмабаев к-сі, 114", notes: "Қабылдау комиссиясы — 118 ауд. Буфет және COFFEE/TEA — 1-қабат." },
    k7: { name: "№7 оқу ғимараты", notes: "Әскери кафедра." },
    k8: { name: "№8 оқу ғимараты", notes: "Профилакторий." },
    k10: { name: "№10 ғимарат", notes: "Студенттерге арналған тұрғын бөлмелері бар ғимарат (258 орын)." },
    ulk: { name: "Оқу-зертханалық кешен (ОЗК)", address: "Пушкин к-сі, 86Б", notes: "2022 жылы салынған: аграрлық бағыт, инженерия, IT және медицина зертханалары. Мұнда компьютерлік сыныптар да бар." },
    pool: { name: "Бассейн", notes: "Университеттің жүзу бассейні: дене шынықтыру сабақтары мен спорт секциялары («Сұңқар» клубы)." },
  },
  map: { hint: "Ғимаратты басыңыз — картада көрсетіп, бағыт құрамыз.", route: "Бағыт", open2gis: "2ГИС", noAddress: "Мекенжайы нақтылануда", frame: "Карта: {name}", city: "Петропавл" },
  cmp: {
    add: "Салыстыру",
    added: "Салыстыруда",
    limit: "3 бағдарламаға дейін салыстыруға болады",
    open: "Салыстыру ({n})",
    clear: "Тазалау",
    title: "Бағдарламаларды салыстыру",
    pickMore: "Тағы кемінде бір бағдарлама таңдаңыз",
    close: "Жабу",
    remove: "Салыстырудан алып тастау",
    price: "Жылдық оқу ақысы",
    subjects: "ҰБТ пәндері",
    group: "Топ",
    grant: "Грант 2025 (жалпы конкурс)",
    rural: "Ауыл квотасы 2025",
    threshold: "Шекті балл",
    chance: "Сіздің мүмкіндігіңіз",
    enterScore: "Сүзгіге ҰБТ балыңызды енгізіңіз — мүмкіндікті көрсетеміз",
    cheaper: "арзанырақ",
    easier: "оңайырақ",
  },
  sources: "Дереккөздер: {src}. Өткен жылдардың өту балдары — кепілдік емес, бағдар ғана: олар жыл сайын өзгереді. Құжат тапсырар алдында деректерді {site} және testcenter.kz сайттарынан тексеріңіз.",
  subjects: {
    Биология: "Биология",
    "Всемирная история": "Дүниежүзі тарихы",
    География: "География",
    "Иностранный язык": "Шет тілі",
    Информатика: "Информатика",
    "Казахская / Русская литература": "Қазақ / Орыс әдебиеті",
    "Казахская литература": "Қазақ әдебиеті",
    "Казахский / Русский язык": "Қазақ / Орыс тілі",
    "Казахский язык": "Қазақ тілі",
    Математика: "Математика",
    "Основы права": "Құқық негіздері",
    "Русская литература": "Орыс әдебиеті",
    "Русский язык": "Орыс тілі",
    Физика: "Физика",
    Химия: "Химия",
    "Творческий экзамен": "Шығармашылық емтихан",
  },
  areas: {
    "Педагогические науки": "Педагогикалық ғылымдар",
    "Искусство и гуманитарные науки": "Өнер және гуманитарлық ғылымдар",
    "Журналистика и информация": "Журналистика және ақпарат",
    "Бизнес, управление и право": "Бизнес, басқару және құқық",
    "Естественные науки, математика и статистика": "Жаратылыстану ғылымдары, математика және статистика",
    "Информационно-коммуникационные технологии": "Ақпараттық-коммуникациялық технологиялар",
    "Инженерные, обрабатывающие и строительные отрасли": "Инженерлік, өңдеу және құрылыс салалары",
    "Сельское хозяйство и биоресурсы": "Ауыл шаруашылығы және биоресурстар",
    Здравоохранение: "Денсаулық сақтау",
    Услуги: "Қызмет көрсету",
  },
};

const en: AdmissionDict = {
  back: "Sign in",
  subtitle: "Applicants",
  title: "Kozybayev University programmes",
  intro: "{n} bachelor's programmes for 2026–2027 admission: UNT subjects, 2025 grant cut-off scores and tuition fees. Enter your score to see where you would have got in last year.",
  namesNote: "Programme names are shown as in the official SKU catalogue (in Russian).",
  search: "Search by name or code, e.g. 6B06102",
  subjectsAria: "UNT subjects",
  allSubjects: "All UNT subjects",
  areaAria: "Field of study",
  allAreas: "All fields",
  myScore: "My UNT score (out of 140)",
  sortAria: "Sort",
  sort: { none: "No sorting", chance: "Best chances first", grantAsc: "Grant score ↑", grantDesc: "Grant score ↓", priceAsc: "Cheapest first", priceDesc: "Most expensive first", name: "By name" },
  favorites: "Favourites",
  favAdd: "Add to favourites",
  favRemove: "Remove from favourites",
  favEmpty: "Nothing here yet. Tap ♡ on a card to save a programme.",
  found: "Found: {n}",
  showMore: "Show {n} more of {left}",
  group: "Group: {name}",
  groupTitle: "Programme group {code}: {name}",
  afterCollege: "After college: {s}",
  statGrant: "Grant 2025",
  statRural: "Rural quota",
  statThreshold: "Minimum",
  college: "college: {n}",
  noData: "no data",
  places: (n) => `${n} ${n === 1 ? "place" : "places"}`,
  tagWhat: "What does {tag} mean",
  tags: {
    "KZ-US": "A Kozybayev University International Campus programme, run jointly with the University of Arizona (USA). Tuition: 5,000,000 ₸ a year.",
    KZ: "A separate version of the programme priced at 2,500,000 ₸ a year. The SKU website does not explain this label, so check with the admissions office.",
    IP: "A label from the SKU catalogue; standard tuition of 671,550 ₸ a year. The website does not explain it, so check with the admissions office.",
  },
  grantNote: (n) => `Only ${n} ${n === 1 ? "grant was" : "grants were"} available in the general competition, which is why the cut-off is high.`,
  grantNoteQuota: " Most grants went to the rural quota ({n}).",
  chance: {
    grant: "Above the 2025 grant cut-off",
    rural: "Would have qualified under the 2025 rural quota",
    paid: "Above the minimum — paid study possible",
    below: "Below the minimum score",
  },
  office: "Admissions office",
  officeAddress: "Academic building No. 6, room 118, 114 Zhumabayev St, Petropavlovsk",
  officePhones: ["8 (7152) 49-30-37", "call centre 8 (7152) 35-00-09"],
  officeHours: "09:00–18:00; open every day during the admission period",
  applyOnline: "Apply online: {url}",
  entTitle: "UNT and deadlines",
  ent: {
    subjects: "5 subjects: History of Kazakhstan, reading literacy, mathematical literacy and two specialised subjects",
    max: "maximum {n}",
    grantPeriod: "main UNT for the grant competition — May–July",
    paidPeriods: "for paid admission, the UNT can also be taken in January, March and August",
    enrollment: "original documents go to the admissions office from 10 to 25 August",
  },
  docsTitle: "Enrolment documents",
  docs: [
    "application for enrolment",
    "education certificate (original)",
    "identity document",
    "6 photos, 3×4 cm",
    "medical certificate, form 075/u",
    "UNT certificate",
    "transcript of the creative / special exam (for teaching, creative and healthcare programmes)",
    "electronic grant certificate (if any)",
    "documents for a quota or priority right (if any)",
  ],
  dormsTitle: "Dormitories",
  dormName: "Dormitory No. {n}",
  dormLine: "{p} places · {price}/month",
  dormNote: "Price for grant holders, 2023–2024; others pay 12,000 ₸/month. Apply at astra.ku.edu.kz.",
  buildingsTitle: "University buildings",
  buildings: {
    k1: { name: "Academic building No. 1", address: "86 Pushkin St (main building)", notes: "The university's main building. Student Affairs Department — office 152 (dormitory check-in, student matters)." },
    k2: { name: "Academic building No. 2", notes: "Family-run coffee shop and bakery on the ground floor." },
    k3: { name: "Academic building No. 3", notes: "Lecture rooms." },
    k4: { name: "Academic building No. 4", notes: "Canteen on the ground floor." },
    k5: { name: "Academic building No. 5", notes: "Coffee shop in the lobby and a snack bar on the ground floor." },
    k6: { name: "Academic building No. 6", address: "114 Zhumabayev St", notes: "Admissions office — room 118. Snack bar and COFFEE/TEA on the ground floor." },
    k7: { name: "Academic building No. 7", notes: "Military department." },
    k8: { name: "Academic building No. 8", notes: "Health centre (profilaktorium)." },
    k10: { name: "Building No. 10", notes: "Building with student living rooms (258 places)." },
    ulk: { name: "Teaching and Laboratory Complex (ULK)", address: "86B Pushkin St", notes: "Built in 2022: labs for agriculture, engineering, IT and medicine, plus computer classrooms." },
    pool: { name: "Swimming pool", notes: "University swimming pool for PE classes and sports clubs (Suñqar club)." },
  },
  map: { hint: "Tap a building to see it on the map and get directions.", route: "Directions", open2gis: "2GIS", noAddress: "Address to be confirmed", frame: "Map: {name}", city: "Petropavl" },
  cmp: {
    add: "Compare",
    added: "Comparing",
    limit: "You can compare up to 3 programmes",
    open: "Compare ({n})",
    clear: "Clear",
    title: "Programme comparison",
    pickMore: "Pick at least one more programme",
    close: "Close",
    remove: "Remove from comparison",
    price: "Tuition per year",
    subjects: "UNT subjects",
    group: "Group",
    grant: "Grant 2025 (general competition)",
    rural: "Rural quota 2025",
    threshold: "Minimum score",
    chance: "Your chances",
    enterScore: "Enter your UNT score in the filters to see your chances",
    cheaper: "cheaper",
    easier: "easier",
  },
  sources: "Sources: {src}. Past cut-off scores are a guide, not a guarantee: they change every year. Check the figures on {site} and testcenter.kz before applying.",
  subjects: {
    Биология: "Biology",
    "Всемирная история": "World History",
    География: "Geography",
    "Иностранный язык": "Foreign Language",
    Информатика: "Computer Science",
    "Казахская / Русская литература": "Kazakh / Russian Literature",
    "Казахская литература": "Kazakh Literature",
    "Казахский / Русский язык": "Kazakh / Russian Language",
    "Казахский язык": "Kazakh Language",
    Математика: "Mathematics",
    "Основы права": "Fundamentals of Law",
    "Русская литература": "Russian Literature",
    "Русский язык": "Russian Language",
    Физика: "Physics",
    Химия: "Chemistry",
    "Творческий экзамен": "Creative exam",
  },
  areas: {
    "Педагогические науки": "Education",
    "Искусство и гуманитарные науки": "Arts and Humanities",
    "Журналистика и информация": "Journalism and Information",
    "Бизнес, управление и право": "Business, Management and Law",
    "Естественные науки, математика и статистика": "Natural Sciences, Mathematics and Statistics",
    "Информационно-коммуникационные технологии": "Information and Communication Technologies",
    "Инженерные, обрабатывающие и строительные отрасли": "Engineering, Manufacturing and Construction",
    "Сельское хозяйство и биоресурсы": "Agriculture and Bioresources",
    Здравоохранение: "Health",
    Услуги: "Services",
  },
};

export const ADMISSION_DICT: Record<Locale, AdmissionDict> = { ru, kk, en };

/** Перевод предмета ЕНТ / пары «A + B» / направления; без перевода — как есть. */
export function trSubject(d: AdmissionDict, s: string): string {
  const parts = [...new Set(s.split(" + "))]; // «Творческий экзамен + Творческий экзамен» → один раз
  return parts.map((x) => d.subjects?.[x] ?? x).join(" + ");
}
export const trArea = (d: AdmissionDict, a: string) => d.areas?.[a] ?? a;
