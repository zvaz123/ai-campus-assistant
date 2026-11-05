/**
 * Безопасный мини-рендерер ответа (без dangerouslySetInnerHTML):
 * абзацы, списки «- » / «1. », **жирный**, _курсив_, ссылки-цитаты [n], http(s)-ссылки.
 */
import { Fragment } from "react";

function inline(text: string, keyPrefix: string): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  // Цитаты: группа «[1] [2, 4]» + знак препинания после неё склеиваются с предыдущим словом,
  // чтобы значки и точка не переносились на новую строку отдельно.
  const re = /(\*\*[^*]+\*\*|_[^_\s][^_]*_|(?:\s*\[\d+(?:\s*,\s*\d+)*\])+[.,;:!?]?|https?:\/\/[^\s)]+)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text))) {
    const tok = m[0];
    const key = `${keyPrefix}-${i++}`;
    const before = m.index > last ? text.slice(last, m.index) : "";
    if (/^\s*\[/.test(tok)) {
      const wm = /(\S*)$/.exec(before);
      const word = wm ? wm[1] : "";
      const rest = before.slice(0, before.length - word.length);
      if (rest) out.push(rest);
      const punct = /[.,;:!?]$/.test(tok) ? tok.slice(-1) : "";
      const nums = tok.match(/\d+/g) ?? [];
      out.push(
        <span key={key} className="whitespace-nowrap">
          {word}
          {nums.map((n, j) => (
            <sup key={j} className="mx-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded bg-indigo-100 px-1 align-[2px] font-mono text-[10px] font-semibold text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-200">
              {n}
            </sup>
          ))}
          {punct}
        </span>,
      );
      last = m.index + tok.length;
      continue;
    }
    if (before) out.push(before);
    if (tok.startsWith("**")) out.push(<strong key={key} className="font-semibold text-slate-900 dark:text-white">{tok.slice(2, -2)}</strong>);
    else if (tok.startsWith("_")) out.push(<em key={key} className="text-slate-500 dark:text-slate-400">{tok.slice(1, -1)}</em>);
    else {
      const url = tok.replace(/[.,;:]+$/, "");
      out.push(
        <a key={key} href={url} target="_blank" rel="noopener noreferrer" className="font-medium text-indigo-600 underline underline-offset-2 dark:text-indigo-400">
          {url.replace(/^https?:\/\//, "")}
        </a>,
      );
      if (url.length < tok.length) out.push(tok.slice(url.length));
    }
    last = m.index + tok.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function RichText({ text }: { text: string }) {
  const blocks: React.ReactNode[] = [];
  const lines = text.replace(/\r/g, "").split("\n");
  let list: { ordered: boolean; items: string[] } | null = null;
  let para: string[] = [];

  const flushPara = () => {
    if (para.length) {
      const k = `p${blocks.length}`;
      blocks.push(
        <p key={k} className="leading-relaxed">
          {para.map((l, i) => (
            <Fragment key={i}>
              {i > 0 ? <br /> : null}
              {inline(l, `${k}-${i}`)}
            </Fragment>
          ))}
        </p>,
      );
      para = [];
    }
  };
  const flushList = () => {
    if (list) {
      const k = `l${blocks.length}`;
      const Tag = list.ordered ? "ol" : "ul";
      blocks.push(
        <Tag key={k} className={`space-y-1.5 pl-5 ${list.ordered ? "list-decimal" : "list-disc"} marker:text-slate-400`}>
          {list.items.map((it, i) => (
            <li key={i} className="pl-1 leading-relaxed">
              {inline(it, `${k}-${i}`)}
            </li>
          ))}
        </Tag>,
      );
      list = null;
    }
  };

  for (const raw of lines) {
    const line = raw.trimEnd();
    const bullet = line.match(/^\s*[-•*]\s+(.*)$/);
    const ordered = line.match(/^\s*\d+[.)]\s+(.*)$/);
    if (bullet || ordered) {
      flushPara();
      const isOrdered = Boolean(ordered);
      if (!list || list.ordered !== isOrdered) {
        flushList();
        list = { ordered: isOrdered, items: [] };
      }
      list.items.push((bullet ?? ordered)![1]);
    } else if (!line.trim()) {
      flushPara();
      flushList();
    } else {
      flushList();
      para.push(line.replace(/^#{1,4}\s+/, ""));
    }
  }
  flushPara();
  flushList();
  return <div className="space-y-3 text-[15px] text-slate-700 dark:text-slate-200">{blocks}</div>;
}
