/**
 * ДВИЖОК 1 — Экспертная система (Rule-Based Engine).
 * Детерминированно: правила NLU → фиксированный запрос к БД → шаблон ответа.
 * Для регламентов возвращается дословный текст документа со ссылкой на источник.
 */
import type { Locale } from "@/lib/i18n/locales";
import type { CampusUser, UniversityProvider } from "@/lib/university/types";
import { dataSource } from "./data-source";
import { fetchData } from "./data-tools";
import { classifyRules, isThanks } from "./nlu-rules";
import { isConfidentHit, searchKnowledge, type SearchHit } from "./rag";
import { greetingText, helpText, notFoundText, renderData, thanksText } from "./render";
import { DATA_INTENTS, type AssistantResponse, type EngineContext, type Source, type TraceStep } from "./types";

const ms = (t: number) => Math.round(performance.now() - t);

export function faqAnswer(hit: SearchHit, locale: Locale): string {
  const c = hit.chunk;
  const note: Record<Locale, string> = {
    ru: "",
    kk: "\n\n_Ереже мәтіні түпнұсқа тілінде берілген._",
    en: "\n\n_The regulation text is shown in its original language._",
  };
  return `**${c.docTitle} — ${c.heading}**\n\n${c.text} [1]${c.lang !== locale ? note[locale] : ""}`;
}

export function toSources(hits: SearchHit[]): Source[] {
  return hits.map((h, i) => ({ n: i + 1, title: h.chunk.docTitle, heading: h.chunk.heading, source: h.chunk.source, kind: "doc" as const, section: h.chunk.section }));
}

export async function runRuleEngine(ctx: EngineContext, user: CampusUser, provider: UniversityProvider): Promise<AssistantResponse> {
  const t0 = performance.now();
  const trace: TraceStep[] = [];
  const emit = ctx.onEvent ?? (() => {});

  emit({ type: "stage", key: "rules" });
  let t = performance.now();
  const courseNames = await provider.getCourseNames(user).catch(() => [] as string[]);
  const nlu = classifyRules(ctx.message, courseNames, ctx.lastIntent);
  const ents = Object.entries(nlu.entities)
    .filter(([, v]) => v)
    .map(([k, v]) => `${k}=${v}`)
    .join(" · ");
  trace.push({
    key: "rules",
    status: "ok",
    ms: ms(t),
    detail: `intent=${nlu.intent}${ents ? ` · ${ents}` : ""}${nlu.matched?.length ? ` · rules: ${nlu.matched.slice(0, 4).join(", ")}` : ""}`,
  });

  let reply = "";
  let sources: Source[] = [];
  let cards: AssistantResponse["cards"] = [];
  let miss = false;

  if (DATA_INTENTS.includes(nlu.intent)) {
    emit({ type: "stage", key: "data" });
    t = performance.now();
    const data = await fetchData(nlu.intent, nlu.entities, user, provider, ctx.locale);
    trace.push({ key: "data", status: "ok", ms: ms(t), detail: data.detail });
    t = performance.now();
    reply = renderData(nlu.intent, data, user, ctx.locale);
    cards = data.cards;
    const src = dataSource(nlu.intent, data, ctx.locale, 1);
    if (src) sources = [src];
    trace.push({ key: "template", status: "ok", ms: ms(t), detail: `template:${nlu.intent}.${ctx.locale}` });
  } else if (nlu.intent === "greeting" || nlu.intent === "help") {
    reply =
      nlu.intent === "help" ? helpText(ctx.locale) : isThanks(ctx.message) ? thanksText(ctx.locale) : greetingText(user, ctx.locale);
    trace.push({ key: "template", status: "ok", ms: 0, detail: `template:${nlu.intent}.${ctx.locale}` });
  } else {
    t = performance.now();
    const hits = searchKnowledge(ctx.message, { locale: ctx.locale, k: 3 });
    // при близких оценках предпочитаем фрагмент на языке пользователя
    const top =
      hits.find((h) => h.chunk.lang === ctx.locale && isConfidentHit(h) && h.score >= (hits[0]?.score ?? 0) * 0.6) ?? hits[0];
    const confident = isConfidentHit(top);
    trace.push({
      key: "rag",
      status: confident ? "ok" : "fallback",
      ms: ms(t),
      detail: top ? `BM25 top=${top.chunk.id} · score=${top.score.toFixed(2)} · coverage=${Math.round(top.coverage * 100)}%${top.fieldMatch ? " · field" : ""}` : "no matches",
    });
    if (confident && top) {
      reply = faqAnswer(top, ctx.locale);
      sources = toSources([top]);
    } else {
      reply = notFoundText(ctx.locale);
      miss = true;
    }
    trace.push({ key: "template", status: confident ? "ok" : "fallback", ms: 0, detail: confident ? "regulation quote" : "rule not found" });
  }

  return {
    id: crypto.randomUUID(),
    engine: "rules",
    intent: nlu.intent,
    reply,
    cards,
    sources,
    trace,
    model: null,
    miss,
    totalMs: ms(t0),
  };
}
