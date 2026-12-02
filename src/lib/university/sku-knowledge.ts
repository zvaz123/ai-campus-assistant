/**
 * Разделы базы знаний чата, собранные из sku-data.ts (а не написанные вручную):
 * так цифры для абитуриентов живут в одном месте — и на странице /admission, и в ответах ассистента.
 * Формат — тот же Markdown, что и в папке /knowledge (разделы «## …», ключевые слова <!-- kw: … -->).
 */
import { fmtTenge, pairKey, PROGRAM_GROUPS, PROGRAMS, SKU_INFO, SKU_SOURCES, type ProgramGroup } from "./sku-data";

const frontmatter = (title: string, source: string, keywords: string) =>
  `---\ntitle: ${title}\ncategory: admission\nlang: ru\nsource: ${source}\nkeywords: ${keywords}\n---\n`;

function scoreLine(g: ProgramGroup): string {
  const parts: string[] = [];
  if (g.grant) parts.push(`общий конкурс — от **${g.grant[0]}** баллов (${g.grant[1]} грантов)`);
  if (g.rural) parts.push(`сельская квота — от **${g.rural[0]}** (${g.rural[1]} грантов)`);
  return parts.length
    ? `Проходной балл на грант в СКУ в 2025 году: ${parts.join("; ")}.`
    : "Проходной балл на грант в СКУ за 2025 год по общему конкурсу не опубликован (грантов могло не быть или они распределялись по квотам) — уточните в приёмной комиссии.";
}

function thresholdLine(g: ProgramGroup): string {
  const t: string[] = [];
  if (g.threshold) t.push(`для выпускников школ — **${g.threshold}** баллов`);
  if (g.thresholdShort) t.push(`для выпускников колледжей (сокращённая форма) — **${g.thresholdShort}**`);
  return t.length ? `Пороговый (минимальный) балл ЕНТ для поступления, 2025: ${t.join(", ")}.` : "";
}

/** Один раздел на группу образовательных программ. */
function groupSection(g: ProgramGroup): string {
  const progs = PROGRAMS.filter((p) => p.group === g.code);
  const kw = [g.code, g.name, ...progs.map((p) => `${p.name.replace(/\s*\(.*?\)\s*/g, " ").trim()}, ${p.code}`), ...g.subjects, "баллы", "баллов", "сколько баллов", "нужно", "проходной", "грант", "стоимость", "сколько стоит", "стоит обучение", "цена", "предметы", "какие предметы", "что сдавать", "сдавать", "поступить на", "специальность"].join(", ");
  const lines = progs.map((p) => {
    const col = p.college ? ` Для выпускников колледжей — ${p.college.join(" и ")}.` : "";
    return `- **${p.code} ${p.name}** — ${fmtTenge(p.price)} в год.${col}`;
  });
  return `## ${g.code} ${g.name}: предметы ЕНТ, баллы и стоимость
<!-- kw: ${kw} -->
Профильные предметы ЕНТ: **${g.subjects.join(" и ")}**.
${scoreLine(g)}
${thresholdLine(g)}
Образовательные программы набора 2026–2027 (очно, стоимость за учебный год):
${lines.join("\n")}
Цифры прошлых лет — ориентир: проходной балл каждый год меняется. Актуальное — на ${SKU_INFO.site} и testcenter.kz.`.replace(/\n{2,}/g, "\n");
}

/** Раздел «какие специальности по паре предметов». */
function pairSection(pair: string, groups: ProgramGroup[]): string {
  const lines = groups.map((g) => {
    const progs = PROGRAMS.filter((p) => p.group === g.code).map((p) => p.name);
    const score = g.grant ? ` — грант 2025 от ${g.grant[0]}` : g.rural ? ` — сельская квота 2025 от ${g.rural[0]}` : "";
    return `- **${g.code} ${g.name}**${score}: ${progs.join("; ")}`;
  });
  const subj = pair.split(" + ");
  return `## Специальности для предметов ЕНТ «${pair}»
<!-- kw: ${subj.join(", ")}, ${subj.join(" ")}, предметы, профильные, какие специальности, куда поступить, с ${subj[0]}, специальности, ЕНТ -->
С профильными предметами **${pair}** в СКУ им. М. Козыбаева можно поступить на:
${lines.join("\n")}`;
}

export function admissionProgramsMarkdown(): string {
  const groups = Object.values(PROGRAM_GROUPS).filter((g) => PROGRAMS.some((p) => p.group === g.code));
  const byPair = new Map<string, ProgramGroup[]>();
  for (const g of groups) {
    const key = pairKey(g.subjects);
    byPair.set(key, [...(byPair.get(key) ?? []), g]);
  }
  const cheapest = Math.min(...PROGRAMS.map((p) => p.price));
  const overview = `## Какие специальности есть в СКУ: список и обзор специальностей
<!-- kw: специальности, специальности, какие специальности есть, есть специальности, список специальностей, перечень, все специальности, образовательные программы, бакалавриат, направления, мамандықтар, programs, majors -->
В наборе 2026–2027 в СКУ им. М. Козыбаева — **${PROGRAMS.length}** программ бакалавриата в ${groups.length} группах: педагогика, IT, инженерия, право и экономика, естественные науки, сельское хозяйство, медицина, филология, туризм и творческие специальности. Стоимость — от ${fmtTenge(cheapest)} в год; программы с пометкой (KZ) — 2 500 000 ₸, (KZ-US) — 5 000 000 ₸, медицина — 1 011 560 ₸, стоматология — 1 700 000 ₸, фармация — 791 000 ₸.
Полный список с баллами и фильтром по предметам ЕНТ — на странице «Абитуриенту» (/admission). Спросите, например: «Сколько баллов нужно на информационные системы?» или «Куда поступить с биологией и химией?».`;

  return (
    frontmatter(
      "Специальности и баллы для абитуриентов",
      `${SKU_SOURCES.programs}; ${SKU_SOURCES.scores}`,
      "абитуриент, поступление, специальность, образовательная программа, ЕНТ, баллы, проходной балл, грант, стоимость обучения, предметы, мамандық, түсу, ҰБТ, грант, admission, major, score",
    ) +
    [overview, ...groups.map(groupSection), ...[...byPair].map(([pair, gs]) => pairSection(pair, gs))].join("\n\n")
  );
}
