import { BookOpen, CalendarDays, ClipboardCheck, Landmark, MapPin } from "lucide-react";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import type { Role } from "@/lib/university/types";

export type ModuleKey = "attendance" | "schedule" | "homework" | "admin" | "navigation";

export const MODULE_ICONS: Record<ModuleKey, React.ElementType> = {
  attendance: ClipboardCheck,
  schedule: CalendarDays,
  homework: BookOpen,
  admin: Landmark,
  navigation: MapPin,
};

/** Посещаемость — только для студентов; у преподавателя вместо неё навигация. */
export function modulesFor(role: Role): ModuleKey[] {
  return role === "student" ? ["attendance", "schedule", "homework", "admin"] : ["schedule", "homework", "admin", "navigation"];
}

export function moduleText(t: Dictionary, key: ModuleKey) {
  return t.modules[key];
}
