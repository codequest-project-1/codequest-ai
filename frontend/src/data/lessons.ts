export interface Question {
  prompt: string; code?: string; options: string[]; correct: number; hint: string; explanation: string;
}
export interface Lesson {
  id: string; title: string; subtitle: string; minutes: number; objective: string;
  paragraphs: string[]; code: string; output: string; walkthrough: string[]; tip: string;
  questions: Question[]; visualizable: boolean;
  sections: { title: string; paragraphs: string[]; code: string; output: string; explanation: string }[];
}
import course from "./course.json" with { type: "json" };
export const lessons: Lesson[] = course;
