import { useEffect, useState, useCallback } from "react";
import { useAuth } from "./useAuth";
import { api, postJson } from "../api/client";
import { useAppSelector } from "../store/hooks";
import { CourseMappingContext } from "./useCourseMappings";

export function CourseMappingProvider({ children }) {
  const { currentUser } = useAuth();
  return (
    <MappingState key={currentUser?.id} currentUser={currentUser}>
      {children}
    </MappingState>
  );
}

function MappingState({ currentUser, children }) {
  const courses = useAppSelector((state) => state.courses.items);
  const [mappings, setMappings] = useState([]);
  const [loading, setLoading] = useState(Boolean(currentUser));
  const [error, setError] = useState(null);

  const loadMappings = useCallback(async () => {
    if (!currentUser) return [];
    if (currentUser.role === "student") {
      const result = await api("/api/students/me/courses");
      return (result.courses || []).map((course) => ({
        id: `student-${course.id}`,
        studentId: String(currentUser.id),
        courseId: String(course.id),
      }));
    }
    if (currentUser.role === "staff" && !currentUser.permissions?.includes("view_students")) {
      return [];
    }
    const responses = await Promise.all(
      courses
        .filter((c) => Number.isInteger(Number(c.id)))
        .map(async (course) => {
          const result = await api(`/api/courses/${course.id}/enrollments`);
          return (result.students || []).map((student) => ({
            id: student.enrollmentId,
            studentId: String(student.id),
            courseId: String(course.id),
            assignedAt: student.enrolledAt || null,
            progress: student.progressPercentage,
          }));
        }),
    );
    return responses.flat();
  }, [currentUser, courses]);

  const refreshMappings = useCallback(async () => {
    if (!currentUser) {
      setMappings([]);
      setLoading(false);
      setError(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const rows = await loadMappings();
      setMappings(rows);
    } catch (err) {
      setError(err?.message || "Unable to load course mappings");
    } finally {
      setLoading(false);
    }
  }, [currentUser, loadMappings]);

  useEffect(() => {
    if (!currentUser) return undefined;
    let active = true;
    Promise.resolve()
      .then(() => {
        if (!active) return null;
        setLoading(true);
        setError(null);
        return loadMappings();
      })
      .then((rows) => {
        if (active && rows) setMappings(rows);
      })
      .catch((err) => {
        if (active) setError(err?.message || "Unable to load course mappings");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [currentUser, loadMappings]);

  async function assignCourse(studentId, courseId) {
    try {
      await api(`/api/courses/${courseId}/enrollments`, postJson({ studentId: Number(studentId) }));
      await refreshMappings();
      return { ok: true, message: "Course assigned successfully." };
    } catch (err) {
      return { ok: false, message: err.message };
    }
  }

  async function unassignCourse(mappingId) {
    const mapping = mappings.find((item) => String(item.id) === String(mappingId));
    if (!mapping) return { ok: false, message: "Assignment not found." };
    try {
      await api(`/api/courses/${mapping.courseId}/enrollments/${mapping.studentId}`, {
        method: "DELETE",
      });
      await refreshMappings();
      return { ok: true, message: "Course unassigned successfully." };
    } catch (err) {
      return { ok: false, message: err.message };
    }
  }

  return (
    <CourseMappingContext.Provider
      value={{ mappings, loading, error, assignCourse, unassignCourse, refreshMappings }}
    >
      {children}
    </CourseMappingContext.Provider>
  );
}
