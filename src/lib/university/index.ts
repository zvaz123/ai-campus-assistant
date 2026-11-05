import "server-only";
import { config } from "@/lib/config";
import { DemoProvider } from "./demo";
import { PostgresProvider } from "./postgres";
import { RestProvider } from "./rest";
import { getMoodleAssignments, isMoodleConfigured } from "./moodle";
import type { Assignment, CampusUser, UniversityProvider } from "./types";

/** Оборачивает провайдер: если подключён Moodle — задания объединяются с заданиями из Moodle. */
function withMoodle(base: UniversityProvider): UniversityProvider {
  if (!isMoodleConfigured()) return base;
  return new Proxy(base, {
    get(target, prop, receiver) {
      if (prop === "getAssignments") {
        return async (user: CampusUser): Promise<Assignment[]> => {
          const [own, fromMoodle] = await Promise.all([
            target.getAssignments(user).catch(() => [] as Assignment[]),
            getMoodleAssignments(user).catch((e) => {
              console.error("[moodle]", (e as Error).message);
              return [] as Assignment[];
            }),
          ]);
          const merged = [...own.filter((a) => a.source !== "moodle"), ...fromMoodle];
          return merged.sort((a, b) => (a.dueAt ?? "9999").localeCompare(b.dueAt ?? "9999"));
        };
      }
      return Reflect.get(target, prop, receiver);
    },
  });
}

let instance: UniversityProvider | null = null;

export function getProvider(): UniversityProvider {
  if (instance) return instance;
  const base =
    config.dataProvider === "postgres"
      ? new PostgresProvider()
      : config.dataProvider === "rest"
        ? new RestProvider()
        : new DemoProvider();
  instance = withMoodle(base);
  return instance;
}

export type { UniversityProvider } from "./types";
