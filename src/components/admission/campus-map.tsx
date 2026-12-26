"use client";

import { MapPin, Navigation } from "lucide-react";
import { useState } from "react";
import { ADMISSION_DICT } from "@/lib/i18n/admission";
import { fmt } from "@/lib/i18n/dictionaries";
import { useI18n } from "@/lib/i18n/provider";
import { BUILDINGS, type Building } from "@/lib/university/sku-data";

/**
 * Корпуса на карте. Координат в данных нет, а бесплатные геокодеры адреса Петропавловска
 * не знают — поэтому карту и маршрут строят по адресу сами сервисы (Google Maps, 2ГИС).
 */
const query = (b: Building) => `Петропавловск, ${b.address!.replace(/\s*\(.*?\)\s*/g, "").trim()}`;
const embedUrl = (b: Building) => `https://maps.google.com/maps?q=${encodeURIComponent(query(b))}&z=16&output=embed`;
const routeUrl = (b: Building) => `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(query(b))}`;
const gisUrl = (b: Building) => `https://2gis.kz/petropavlovsk/search/${encodeURIComponent(query(b))}`;

export function CampusMap() {
  const { locale } = useI18n();
  const d = ADMISSION_DICT[locale];
  const withAddress = BUILDINGS.filter((b) => b.address);
  const [sel, setSel] = useState<string>(withAddress[0]?.id ?? "");
  const current = withAddress.find((b) => b.id === sel) ?? withAddress[0];
  const nameOf = (b: Building) => d.buildings?.[b.id]?.name ?? b.name;

  return (
    <section className="mt-4 rounded-2xl border border-slate-200/80 bg-white/80 p-5 dark:border-white/10 dark:bg-slate-900/60">
      <h2 className="flex items-center gap-2 text-lg font-bold">
        <MapPin className="h-5 w-5 text-indigo-500" /> {d.buildingsTitle}
      </h2>
      <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{d.map.hint}</p>

      <div className="mt-3 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <ul className="grid content-start gap-2 sm:grid-cols-2 lg:max-h-[420px] lg:grid-cols-1 lg:overflow-y-auto lg:pr-1">
          {BUILDINGS.map((b) => {
            const tr = d.buildings?.[b.id];
            const address = tr?.address ?? (tr ? undefined : b.address);
            const active = b.address && current?.id === b.id;
            return (
              <li key={b.id}>
                <div
                  role={b.address ? "button" : undefined}
                  tabIndex={b.address ? 0 : undefined}
                  aria-pressed={b.address ? Boolean(active) : undefined}
                  onClick={() => b.address && setSel(b.id)}
                  onKeyDown={(e) => b.address && (e.key === "Enter" || e.key === " ") && (e.preventDefault(), setSel(b.id))}
                  className={`rounded-xl p-3 text-xs transition ${
                    active ? "bg-indigo-50 ring-2 ring-indigo-500 dark:bg-indigo-500/10" : b.address ? "cursor-pointer bg-slate-50 hover:bg-slate-100 dark:bg-white/5 dark:hover:bg-white/10" : "bg-slate-50 dark:bg-white/5"
                  }`}
                >
                  <p className="flex items-center gap-1.5 font-semibold">
                    {b.address ? <MapPin className={`h-3.5 w-3.5 shrink-0 ${active ? "text-indigo-500" : "text-slate-400"}`} /> : null}
                    {nameOf(b)}
                  </p>
                  <p className="text-slate-600 dark:text-slate-400">{address ?? <span className="italic">{d.map.noAddress}</span>}</p>
                  <p className="mt-0.5 text-slate-600 dark:text-slate-300">{tr?.notes ?? b.notes}</p>
                  {b.address ? (
                    <div className="mt-2 flex gap-1.5">
                      <a
                        href={routeUrl(b)}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex h-8 items-center gap-1 rounded-lg bg-indigo-600 px-2.5 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700"
                      >
                        <Navigation className="h-3.5 w-3.5" /> {d.map.route}
                      </a>
                      <a
                        href={gisUrl(b)}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex h-8 items-center rounded-lg border border-slate-200 px-2.5 text-xs font-semibold text-slate-600 hover:bg-white dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/5"
                      >
                        {d.map.open2gis}
                      </a>
                    </div>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>

        {current ? (
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 dark:border-white/10 dark:bg-slate-800">
            <iframe
              key={current.id}
              title={fmt(d.map.frame, { name: nameOf(current) })}
              src={embedUrl(current)}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              className="h-[320px] w-full border-0 lg:h-full lg:min-h-[420px]"
            />
          </div>
        ) : null}
      </div>
    </section>
  );
}
