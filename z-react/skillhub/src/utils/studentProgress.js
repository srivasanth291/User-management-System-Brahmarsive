import { api } from "../api/client";

const progressCache = new Map();

export async function refreshStudentProgress(studentId, courses) {
  await Promise.all(
    (courses || []).map(async (course) => {
      try {
        progressCache.set(`${studentId}:${course.id}`, await api(`/api/courses/${course.id}/progress`));
      } catch {
        progressCache.delete(`${studentId}:${course.id}`);
      }
    }),
  );
}

export function getStudentProgress(studentId, course) {
  const server = progressCache.get(`${studentId}:${course.id}`);
  const totalModules = server?.totalModules ?? (course.modules?.length || 0);

  const completedModules = [
    ...new Set(
      (server?.modules || []).flatMap((m, index) => (m.completed ? [index] : [])),
    ),
  ].filter(
    (index) => Number.isInteger(index) && index >= 0 && index < totalModules,
  );

  const completedCount = server?.completedModules ?? completedModules.length;
  const percentage =
    typeof server?.progressPercentage === "number"
      ? Math.round(server.progressPercentage)
      : totalModules > 0
        ? Math.round((completedCount / totalModules) * 100)
        : 0;

  return {
    totalModules,
    completedCount,
    percentage,
    started: completedCount > 0,
    completed: totalModules > 0 && completedCount === totalModules,
    selectedModule: 0,
    modules: server?.modules || [],
  };
}

export function getOverallProgress(studentId, courses) {
  if (courses.length === 0) return 0;

  const total = courses.reduce(
    (sum, course) => sum + getStudentProgress(studentId, course).percentage,
    0,
  );

  return Math.round(total / courses.length);
}
