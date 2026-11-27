import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/useAuth";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import { fetchCourses } from "../store/slices/coursesSlice";
import { useCourseMappings } from "../context/useCourseMappings";
import { getStudentProgress, refreshStudentProgress } from "../utils/studentProgress";
import { EmptyState, ErrorState, LoadingState } from "../components/ui/DataState";
import PaginationBar from "../components/ui/PaginationBar";
import "./AdminCourses.css";
import "./StudentCourses.css";

const PAGE_SIZE = 12;

function StudentCourses() {
  const { currentUser } = useAuth();
  const dispatch = useAppDispatch();
  const { items: courses, loading: coursesLoading, error: coursesError } = useAppSelector(
    (state) => state.courses,
  );
  const { mappings, loading: mappingsLoading, error: mappingsError, refreshMappings } =
    useCourseMappings();
  const navigate = useNavigate();

  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const studentId = String(currentUser?.id ?? "");

  const myCourses = useMemo(() => {
    const ids = new Set(
      mappings
        .filter((mapping) => String(mapping.studentId) === studentId)
        .map((mapping) => String(mapping.courseId)),
    );
    return courses.filter((course) => ids.has(String(course.id)));
  }, [courses, mappings, studentId]);

  const [, refresh] = useState(0);
  useEffect(() => {
    let active = true;
    refreshStudentProgress(studentId, myCourses).then(() => {
      if (active) refresh((v) => v + 1);
    });
    return () => {
      active = false;
    };
  }, [studentId, myCourses]);

  const filteredCourses = myCourses.filter((course) =>
    course.title.toLowerCase().includes(search.trim().toLowerCase()),
  );

  const totalPages = Math.max(1, Math.ceil(filteredCourses.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pagedCourses = filteredCourses.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );

  const isLoading = (coursesLoading || mappingsLoading) && myCourses.length === 0;
  const loadError = coursesError || mappingsError;

  function openCourse(courseId) {
    navigate(`/student/courses/${courseId}`);
  }

  return (
    <div className="admin-courses student-courses">
      <div className="courses-filters">
        <input
          type="search"
          aria-label="Search assigned courses"
          placeholder="Search courses"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(1);
          }}
        />
      </div>

      {isLoading ? (
        <LoadingState label="Loading your assigned courses..." />
      ) : loadError && myCourses.length === 0 ? (
        <ErrorState
          message={loadError}
          onRetry={() => {
            dispatch(fetchCourses());
            refreshMappings();
          }}
        />
      ) : pagedCourses.length > 0 ? (
        <>
          <div className="courses-grid">
            {pagedCourses.map((course) => {
              const progress = getStudentProgress(studentId, course);

              return (
                <div
                  className="course-item student-course-item"
                  key={course.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => openCourse(course.id)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      openCourse(course.id);
                    }
                  }}
                >
                  {course.thumbnailUrl ? (
                    <img src={course.thumbnailUrl} alt={course.title} />
                  ) : (
                    <div className="course-image-placeholder">📚</div>
                  )}

                  <div className="course-details">
                    <h3>{course.title}</h3>
                    <p>{course.category}</p>
                    <span>Instructor: {course.instructor || "Not assigned"}</span>
                    <span>Modules: {course.modules?.length || 0}</span>

                    <div className="student-course-progress">
                      <div className="student-progress-info">
                        <span>Course Progress</span>
                        <span>{progress.percentage}%</span>
                      </div>

                      <div className="student-progress-bar">
                        <div style={{ width: `${progress.percentage}%` }} />
                      </div>

                      <span className="student-module-count">
                        {progress.completedCount} of {progress.totalModules} modules completed
                      </span>
                    </div>

                    <div className="student-course-footer">
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          openCourse(course.id);
                        }}
                      >
                        {progress.completed
                          ? "Review Course →"
                          : progress.started
                            ? "Continue Learning →"
                            : "Start Learning →"}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <PaginationBar
            page={currentPage}
            totalPages={totalPages}
            totalItems={filteredCourses.length}
            onPageChange={setPage}
            label="Student courses pagination"
          />
        </>
      ) : (
        <EmptyState
          title={search ? "No matching courses" : "No courses assigned yet"}
          description={
            search
              ? "Try searching with another course name."
              : "Courses assigned by your Admin or Staff will appear here."
          }
        />
      )}
    </div>
  );
}

export default StudentCourses;
