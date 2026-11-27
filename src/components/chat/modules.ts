import { BookOpen, CalendarDays, ClipboardCheck, Landmark, MapPin, UsersRound } from "lucide-react";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import type { Role } from "@/lib/university/types";

export type ModuleKey = "attendance" | "schedule" | "homework" | "admin" | "navigation" | "students";

export const MODULE_ICONS: Record<ModuleKey, React.ElementType> = {
  attendance: ClipboardCheck,
  schedule: CalendarDays,
  homework: BookOpen,
  admin: Landmark,
  navigation: MapPin,
  students: UsersRound,
};

/** Цвет каждого раздела: иконка, свечение при наведении, рамка. */
export const MODULE_TONES: Record<ModuleKey, { icon: string; glow: string; ring: string; text: string }> = {
  attendance: {
    icon: "bg-gradient-to-br from-orange-400 to-amber-500 text-white shadow-orange-500/30",
    glow: "bg-orange-400/20",
    ring: "hover:border-orange-300 dark:hover:border-orange-400/40",
    text: "text-orange-600 dark:text-orange-300",
  },
  schedule: {
    icon: "bg-gradient-to-br from-indigo-500 to-indigo-700 text-white shadow-indigo-500/30",
    glow: "bg-indigo-400/20",
    ring: "hover:border-indigo-300 dark:hover:border-indigo-400/40",
    text: "text-indigo-600 dark:text-indigo-300",
  },
  homework: {
    icon: "bg-gradient-to-br from-emerald-400 to-teal-600 text-white shadow-emerald-500/30",
    glow: "bg-emerald-400/20",
    ring: "hover:border-emerald-300 dark:hover:border-emerald-400/40",
    text: "text-emerald-600 dark:text-emerald-300",
  },
  admin: {
    icon: "bg-gradient-to-br from-mint-300 to-mint-500 text-navy shadow-mint-400/40",
    glow: "bg-mint-300/25",
    ring: "hover:border-mint-300 dark:hover:border-mint-400/40",
    text: "text-mint-600 dark:text-mint-300",
  },
  students: {
    icon: "bg-gradient-to-br from-rose-400 to-red-500 text-white shadow-rose-500/30",
    glow: "bg-rose-400/20",
    ring: "hover:border-rose-300 dark:hover:border-rose-400/40",
    text: "text-rose-600 dark:text-rose-300",
  },
  navigation: {
    icon: "bg-gradient-to-br from-fuchsia-400 to-violet-600 text-white shadow-violet-500/30",
    glow: "bg-violet-400/20",
    ring: "hover:border-violet-300 dark:hover:border-violet-400/40",
    text: "text-violet-600 dark:text-violet-300",
  },
};

/** Посещаемость — только для студентов; у преподавателя вместо неё «студенты в зоне риска». */
export function modulesFor(role: Role): ModuleKey[] {
  return role === "student" ? ["attendance", "schedule", "homework", "admin"] : ["schedule", "students", "homework", "navigation"];
}

export function moduleText(t: Dictionary, key: ModuleKey) {
  return t.modules[key];
}
