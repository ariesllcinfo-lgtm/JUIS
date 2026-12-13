import { loadAcademics } from './notion-academics.mjs';
export const notionAcademicsEnabled = import.meta.env.JOHOKU_ACADEMICS_SOURCE === 'notion';
let promise;
export function getNotionAcademics() {
  return promise ??= loadAcademics({
    token: import.meta.env.NOTION_API_KEY,
    facultySource: import.meta.env.NOTION_FACULTY_SOURCE_ID,
    courseSource: import.meta.env.NOTION_COURSE_SOURCE_ID,
  });
}
