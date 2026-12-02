/**
 * RAG по регламентам СКУ. Документы — Markdown-файлы в папке /knowledge.
 * Каждый раздел «## …» становится фрагментом (chunk). Поиск — BM25 с мультиязычной
 * нормализацией; в LLM-режиме запрос дополнительно переводится NLU на русский язык.
 * Для большого корпуса документов замените на векторную БД (pgvector / ChromaDB) — интерфейс тот же.
 */
import "server-only";
import fs from "node:fs";
import path from "node:path";
import type { Locale } from "@/lib/i18n/locales";
import { admissionProgramsMarkdown } from "@/lib/university/sku-knowledge";
import { tokenize } from "./text";

export interface KnowledgeChunk {
  id: string;
  docTitle: string;
  heading: string;
  text: string;
  source: string;
  lang: Locale;
  category: string;
  tokens: string[];
  /** Номер раздела в документе (1, 2, …); null — вводный текст до первого раздела. */
  section: number | null;
  /** Токены заголовка и ключевых слов раздела — «сильные» поля. */
  fieldTokens: Set<string>;
}

export interface SearchHit {
  chunk: KnowledgeChunk;
  score: number;
  /** Доля слов запроса, найденных во фрагменте, взвешенная по IDF (0…1). */
  coverage: number;
  /** Слово запроса встречается в заголовке или ключевых словах раздела. */
  fieldMatch: boolean;
}

interface Index {
  chunks: KnowledgeChunk[];
  df: Map<string, number>;
  avgLen: number;
}

let index: Index | null = null;

function parseDoc(file: string, raw: string): KnowledgeChunk[] {
  raw = raw.replace(/\r\n?/g, "\n"); // файлы с Windows-переводами строк (CRLF)
  const meta: Record<string, string> = {};
  let body = raw;
  const fm = raw.match(/^---\n([\s\S]*?)\n---\n?/);
  if (fm) {
    for (const line of fm[1].split("\n")) {
      const i = line.indexOf(":");
      if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim();
    }
    body = raw.slice(fm[0].length);
  }
  const docTitle = meta.title ?? path.basename(file, ".md");
  const lang = (["kk", "ru", "en"].includes(meta.lang) ? meta.lang : "ru") as Locale;
  const keywords = meta.keywords ?? "";
  // если текст начинается не с «## », первый фрагмент — вводный, без номера
  const offset = /^\s*##\s/.test(body) ? 1 : 0;
  const sections = body.split(/^##\s+/m).map((s) => s.trim()).filter(Boolean);
  return sections.map((section, i) => {
    const [headingLine, ...rest] = section.split("\n");
    const heading = headingLine.replace(/^#\s+/, "").trim();
    // Ключевые слова раздела: строка <!-- kw: слово, слово --> (в тексте ответа не показывается)
    let sectionKw = "";
    const body = rest
      .join("\n")
      .replace(/<!--\s*kw:([\s\S]*?)-->/g, (_, kw: string) => {
        sectionKw += ` ${kw}`;
        return "";
      })
      .trim();
    const text = body || heading;
    const fieldTokens = new Set(tokenize(`${heading} ${sectionKw}`));
    return {
      id: `${path.basename(file, ".md")}#${i}`,
      docTitle,
      heading,
      section: i + offset > 0 ? i + offset : null,
      text,
      source: meta.source ?? docTitle,
      lang,
      category: meta.category ?? "general",
      // заголовок и ключевые слова раздела весят больше, ключевые слова документа — как обычный текст
      tokens: [
        ...tokenize(`${docTitle} ${heading} ${heading} ${heading}`),
        ...tokenize(`${sectionKw} ${sectionKw}`),
        ...tokenize(keywords),
        ...tokenize(text),
      ],
      fieldTokens,
    };
  });
}

function loadIndex(): Index {
  if (index) return index;
  const dir = path.join(process.cwd(), "knowledge");
  const chunks: KnowledgeChunk[] = [];
  if (fs.existsSync(dir)) {
    for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".md")).sort()) {
      chunks.push(...parseDoc(file, fs.readFileSync(path.join(dir, file), "utf8")));
    }
  }
  // специальности и баллы для абитуриентов — из структурированных данных СКУ
  chunks.push(...parseDoc("sku-admission-programs.md", admissionProgramsMarkdown()));
  const df = new Map<string, number>();
  for (const c of chunks) for (const t of new Set(c.tokens)) df.set(t, (df.get(t) ?? 0) + 1);
  const avgLen = chunks.reduce((a, c) => a + c.tokens.length, 0) / Math.max(1, chunks.length);
  index = { chunks, df, avgLen };
  return index;
}

export function knowledgeStats() {
  const idx = loadIndex();
  return { chunks: idx.chunks.length, documents: new Set(idx.chunks.map((c) => c.docTitle)).size };
}

export function searchKnowledge(query: string, opts: { locale: Locale; k?: number }): SearchHit[] {
  const idx = loadIndex();
  const q = [...new Set(tokenize(query))];
  if (!q.length || !idx.chunks.length) return [];
  const N = idx.chunks.length;
  const k1 = 1.4;
  const b = 0.75;

  const idfOf = (term: string) => {
    const n = idx.df.get(term) ?? 0;
    return Math.log(1 + (N - n + 0.5) / (n + 0.5));
  };
  const totalIdf = q.reduce((a, t) => a + idfOf(t), 0);

  const hits: SearchHit[] = idx.chunks.map((chunk) => {
    const tf = new Map<string, number>();
    for (const t of chunk.tokens) tf.set(t, (tf.get(t) ?? 0) + 1);
    let score = 0;
    let matchedIdf = 0;
    let fieldMatch = false;
    for (const term of q) {
      const f = tf.get(term) ?? 0;
      if (!f) continue;
      const idf = idfOf(term);
      matchedIdf += idf;
      if (chunk.fieldTokens.has(term)) fieldMatch = true;
      score += idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * chunk.tokens.length) / idx.avgLen)));
    }
    if (chunk.lang === opts.locale) score *= 1.2;
    return { chunk, score, coverage: totalIdf > 0 ? matchedIdf / totalIdf : 0, fieldMatch };
  });

  return hits
    .filter((h) => h.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, opts.k ?? 4);
}

/** Порог уверенности для экспертной системы (ответ дословно из регламента). */
export function isConfidentHit(hit: SearchHit | undefined): boolean {
  if (!hit) return false;
  // Уверенный ответ — только если раздел действительно «про это» (совпадение в заголовке /
  // ключевых словах раздела) и запрос покрыт хотя бы наполовину (по весу слов).
  return hit.fieldMatch && hit.coverage >= 0.45 && hit.score >= 1.5;
}
