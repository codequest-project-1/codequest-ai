import { lessons } from "../data/lessons";
export const STORAGE_KEY = "codequest.progress.v2";
export interface LessonProgress {
  read: boolean;
  passed: number[];
}
export type Progress = Record<string, LessonProgress>;
export function readProgress(): Progress {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    const clean: Progress = {};
    for (const lesson of lessons) {
      const item = raw?.[lesson.id];
      if (
        item &&
        typeof item.read === "boolean" &&
        Array.isArray(item.passed)
      ) {
        clean[lesson.id] = {
          read: item.read,
          passed: [
            ...new Set<number>(
              item.passed.filter(
                (n: unknown) =>
                  Number.isInteger(n) &&
                  (n as number) >= 0 &&
                  (n as number) < lesson.questions.length,
              ),
            ),
          ],
        };
      }
    }
    return clean;
  } catch {
    return {};
  }
}
export function isComplete(id: string, progress: Progress) {
  const lesson = lessons.find((l) => l.id === id);
  return (
    !!lesson &&
    progress[id]?.read === true &&
    lesson.questions.every((_, i) => progress[id]?.passed.includes(i))
  );
}

export function isUnlocked(id: string, progress: Progress) {
  const index = lessons.findIndex((item) => item.id === id);
  return (
    index >= 0 &&
    (index === 0 ||
      !!progress[id] ||
      isComplete(lessons[index - 1].id, progress))
  );
}

export function getRewards(progress: Progress) {
  const completed = lessons.filter((item) =>
    isComplete(item.id, progress),
  ).length;
  const xp = completed * 40;
  return {
    xp,
    level: 1 + Math.floor(xp / 80),
    levelXp: xp % 80,
    badges: [
      {
        id: "first",
        title: "First Quest",
        detail: "Complete your first mission",
        earned: completed >= 1,
      },
      {
        id: "three",
        title: "Building Momentum",
        detail: "Complete three missions",
        earned: completed >= 3,
      },
      {
        id: "five",
        title: "Python Pathfinder",
        detail: "Complete five missions",
        earned: completed >= 5,
      },
      { id: "graduate", title: "Foundations Graduate", detail: "Complete the full introductory path", earned: completed === lessons.length },
    ],
  };
}
