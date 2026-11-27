export const emptyCourseForm = {
  title: "",
  category: "",
  instructorId: "",
  thumbnailUrl: "",
  description: "",
};

export function getCourseDraftKey(role, userId) {
  return `skillhub_course_draft_${String(role || "user").toLowerCase()}_${String(userId ?? "anon")}`;
}

export function readCourseDraft(key) {
  try {
    const saved = localStorage.getItem(key);
    if (!saved) return null;
    const draft = JSON.parse(saved);
    return {
      courseForm: {
        ...emptyCourseForm,
        ...draft.courseForm,
      },
      modules: Array.isArray(draft.modules) ? draft.modules : [],
      moduleData: draft.moduleData || null,
      quizData: draft.quizData || null,
      step: [1, 2, 3, 4].includes(draft.step) ? draft.step : 1,
    };
  } catch {
    return null;
  }
}

export function hasDraftContent(draft) {
  if (!draft) return false;
  return (
    Object.values(draft.courseForm || {}).some((value) => String(value ?? "").trim() !== "") ||
    (draft.modules || []).length > 0 ||
    draft.moduleData !== null ||
    draft.quizData !== null
  );
}
