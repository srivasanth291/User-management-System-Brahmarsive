import { useState } from "react";
import { useAuth } from "../context/useAuth";
import { useUsers } from "../context/useUsers";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import { fetchCourses } from "../store/slices/coursesSlice";
import { useCourseMappings } from "../context/useCourseMappings";
import { hasPermission } from "../utils/permissions";
import { notify } from "../components/ui/notify";
import { confirmDialog } from "../components/ui/confirm";
import { EmptyState, ErrorState, LoadingState } from "../components/ui/DataState";
import PaginationBar from "../components/ui/PaginationBar";
import "./AdminCourseMapping.css";
import "./StaffCourseMapping.css";

const PAGE_SIZE = 10;

function StaffCourseMapping() {
  const { currentUser } = useAuth();
  const dispatch = useAppDispatch();
  const { users, loading: usersLoading, error: usersError, refreshUsers } = useUsers();
  const { items: courses, loading: coursesLoading, error: coursesError } = useAppSelector(
    (state) => state.courses,
  );
  const {
    mappings,
    loading: mappingsLoading,
    error: mappingsError,
    assignCourse,
    unassignCourse,
    refreshMappings,
  } = useCourseMappings();

  const [studentId, setStudentId] = useState("");
  const [courseId, setCourseId] = useState("");
  const [search, setSearch] = useState("");
  const [courseFilter, setCourseFilter] = useState("All");
  const [page, setPage] = useState(1);
  const [message, setMessage] = useState(null);

  const canAssign = hasPermission(currentUser, "assign_course");
  const canUnassign = hasPermission(currentUser, "unassign_course");

  if (!canAssign && !canUnassign) {
    return (
      <div className="admin-course-mapping staff-course-mapping">
        <div className="mapping-header">
          <h2>Access Denied</h2>
          <p>You do not have course mapping permissions. Please contact your Admin.</p>
        </div>
      </div>
    );
  }

  const staffId = String(currentUser?.id ?? "");
  const myCourses = courses.filter(
    (course) =>
      String(course.createdBy ?? "") === staffId ||
      String(course.instructorId ?? "") === staffId,
  );

  const assignableCourses = myCourses.filter(
    (course) => String(course.status || "").toLowerCase() === "published",
  );

  const myCourseIds = new Set(myCourses.map((course) => String(course.id)));

  const students = users.filter((user) => {
    const role = (user.role || "").toLowerCase();
    const status = (user.status || "Active").toLowerCase();
    return role === "student" && status === "active";
  });

  const myMappings = mappings
    .filter((mapping) => myCourseIds.has(String(mapping.courseId)))
    .map((mapping) => {
      const student = users.find((user) => String(user.id) === String(mapping.studentId));
      const course = myCourses.find((item) => String(item.id) === String(mapping.courseId));
      if (!student || !course) return null;
      return { ...mapping, student, course };
    })
    .filter(Boolean);

  const filteredMappings = myMappings.filter((mapping) => {
    const keyword = search.trim().toLowerCase();
    const matchesSearch =
      keyword.length < 3 ||
      (mapping.student.name || "").toLowerCase().includes(keyword) ||
      (mapping.student.email || "").toLowerCase().includes(keyword) ||
      (mapping.course.title || "").toLowerCase().includes(keyword);
    const matchesCourse =
      courseFilter === "All" || String(mapping.courseId) === String(courseFilter);
    return matchesSearch && matchesCourse;
  });

  const totalPages = Math.max(1, Math.ceil(filteredMappings.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pagedMappings = filteredMappings.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );

  async function handleAssign(event) {
    event.preventDefault();
    if (!studentId || !courseId) {
      setMessage({ type: "error", text: "Please select a student and course." });
      return;
    }

    if (!myCourseIds.has(String(courseId))) {
      setMessage({ type: "error", text: "You cannot assign this course." });
      return;
    }

    const result = await assignCourse(studentId, courseId);
    setMessage({ type: result.ok ? "success" : "error", text: result.message });
    if (result.ok) {
      notify.success(result.message);
      setStudentId("");
      setCourseId("");
    } else {
      notify.error(result.message);
    }
  }

  async function handleUnassign(mapping) {
    if (!myCourseIds.has(String(mapping.courseId))) return;

    const confirmed = await confirmDialog({
      title: "Unassign Course",
      message: `Unassign "${mapping.course.title}" from "${mapping.student.name}"?`,
      confirmLabel: "Unassign",
      tone: "danger",
    });
    if (!confirmed) return;

    const result = await unassignCourse(mapping.id);
    setMessage({
      type: result?.ok === false ? "error" : "success",
      text: result?.message || "Course unassigned successfully.",
    });
    if (result?.ok === false) notify.error(result.message);
    else notify.success(result?.message || "Course unassigned successfully.");
  }

  function formatDate(value) {
    if (!value) return "—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "—";
    return date.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  }

  const isLoading = (usersLoading || coursesLoading || mappingsLoading) && myMappings.length === 0;
  const loadError = usersError || coursesError || mappingsError;

  return (
    <div className="admin-course-mapping staff-course-mapping">
      {canAssign && (
        <div className="mapping-form-card">
          <h3>Assign Student to Course</h3>

          <form className="mapping-form" onSubmit={handleAssign}>
            <div className="mapping-field">
              <label htmlFor="staffMappingStudent">Select Student</label>
              <select
                id="staffMappingStudent"
                value={studentId}
                onChange={(event) => {
                  setStudentId(event.target.value);
                  setMessage(null);
                }}
                required
              >
                <option value="">Choose Student</option>
                {students.map((student) => (
                  <option key={student.id} value={student.id}>
                    {student.name} ({student.email})
                  </option>
                ))}
              </select>
            </div>

            <div className="mapping-field">
              <label htmlFor="staffMappingCourse">Select Course</label>
              <select
                id="staffMappingCourse"
                value={courseId}
                onChange={(event) => {
                  setCourseId(event.target.value);
                  setMessage(null);
                }}
                required
              >
                <option value="">Choose Course</option>
                {assignableCourses.map((course) => (
                  <option key={course.id} value={course.id}>
                    {course.title}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="submit"
              className="mapping-assign-btn"
              disabled={students.length === 0 || assignableCourses.length === 0}
            >
              Assign Course
            </button>
          </form>

          {message && (
            <p className={`mapping-message ${message.type}`} role="status">
              {message.text}
            </p>
          )}
        </div>
      )}

      <div className="mapping-list-card">
        <div className="mapping-list-header">
          <h3>My Course Assignments ({myMappings.length})</h3>
        </div>

        <div className="mapping-filters">
          <input
            type="search"
            aria-label="Search course assignments"
            placeholder="Search student or course..."
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
          />

          <select
            aria-label="Filter assignments by course"
            value={courseFilter}
            onChange={(event) => {
              setCourseFilter(event.target.value);
              setPage(1);
            }}
          >
            <option value="All">All My Courses</option>
            {myCourses.map((course) => (
              <option key={course.id} value={String(course.id)}>
                {course.title}
              </option>
            ))}
          </select>
        </div>

        {search.trim().length > 0 && search.trim().length < 3 && (
          <p className="mapping-search-hint">Enter at least 3 characters to search.</p>
        )}

        {isLoading ? (
          <LoadingState label="Loading course assignments..." variant="spinner" />
        ) : loadError && myMappings.length === 0 ? (
          <ErrorState
            message={loadError}
            onRetry={() => {
              refreshUsers();
              dispatch(fetchCourses());
              refreshMappings();
            }}
          />
        ) : (
          <>
            <div className="mapping-table-wrapper">
              <table className="mapping-table">
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>Email</th>
                    <th>Course</th>
                    <th>Assigned Date</th>
                    {canUnassign && <th>Action</th>}
                  </tr>
                </thead>

                <tbody>
                  {pagedMappings.length > 0 ? (
                    pagedMappings.map((mapping) => (
                      <tr key={mapping.id}>
                        <td>{mapping.student.name}</td>
                        <td>{mapping.student.email}</td>
                        <td>{mapping.course.title}</td>
                        <td>{formatDate(mapping.assignedAt)}</td>
                        {canUnassign && (
                          <td>
                            <button
                              type="button"
                              className="mapping-unassign-btn"
                              onClick={() => handleUnassign(mapping)}
                            >
                              Unassign
                            </button>
                          </td>
                        )}
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={canUnassign ? 5 : 4} className="mapping-empty">
                        <EmptyState
                          title="No course assignments found"
                          description="Assigned students for your courses will appear here."
                        />
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <PaginationBar
              page={currentPage}
              totalPages={totalPages}
              totalItems={filteredMappings.length}
              onPageChange={setPage}
              label="Staff course mappings pagination"
            />
          </>
        )}
      </div>
    </div>
  );
}

export default StaffCourseMapping;
