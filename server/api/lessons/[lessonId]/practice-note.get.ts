import { handleLessonPracticeNote } from '~~/server/utils/lessons/lessonPracticeNoteBff';

export default defineEventHandler((event) =>
    handleLessonPracticeNote(event, 'GET'),
);
