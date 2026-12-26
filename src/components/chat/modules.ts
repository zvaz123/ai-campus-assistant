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

/** Посещаемость — только для студентов; у преподавателя вместо неё «студенты в зоне риска». */
export function modulesFor(role: Role): ModuleKey[] {
  return role === "student" ? ["attendance", "schedule", "homework", "admin"] : ["schedule", "students", "homework", "navigation"];
}

export function moduleText(t: Dictionary, key: ModuleKey) {
  return t.modules[key];
}
