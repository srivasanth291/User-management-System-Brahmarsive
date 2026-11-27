import { useAuth } from "../context/useAuth";
import { useUsers } from "../context/useUsers";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import { fetchCourses } from "../store/slices/coursesSlice";
import { useNavigate } from "react-router-dom";
import { EmptyState, ErrorState, LoadingState } from "../components/ui/DataState";
import "./AdminDashoard.css";
import createCourseImage from "../images/create-course.jpg";
import viewCoursesImage from "../images/view-course.jpg";

function AdminDashboard() {
  const { currentUser } = useAuth();
  const { users, loading: usersLoading, error: usersError, refreshUsers } = useUsers();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();

  const { items: courses, loading: coursesLoading, error: coursesError } = useAppSelector(
    (state) => state.courses,
  );

  const registeredUsers = users.filter((user) => {
    const role = (user.role || "").toLowerCase();
    const status = (user.status || "Active").toLowerCase();
    return (role === "staff" || role === "student") && status !== "pending";
  });

  const totalCourses = courses.length;
  const totalAuthors = registeredUsers.filter(
    (user) => user.role.toLowerCase() === "staff",
  ).length;
  const totalStudents = registeredUsers.filter(
    (user) => user.role.toLowerCase() === "student",
  ).length;

  const recentCourses = courses.slice(0, 4);
  const isLoading = (coursesLoading && courses.length === 0) || (usersLoading && users.length === 0);
  const loadError = coursesError || usersError;

  return (
    <div className="admin-dashboard">
      <div className="welcome-section">
        <h2>Welcome, {currentUser?.name}</h2>
        <p>Manage your SkillHub learning platform</p>
      </div>

      {isLoading ? (
        <LoadingState label="Loading dashboard metrics..." />
      ) : loadError && courses.length === 0 && users.length === 0 ? (
        <ErrorState
          message={loadError}
          onRetry={() => {
            refreshUsers();
            dispatch(fetchCourses());
          }}
        />
      ) : (
        <>
          <div className="stats-container">
            <div className="stat-card course-card">
              <h3>Total Courses</h3>
              <h2>{totalCourses}</h2>
            </div>

            <div className="stat-card author-card">
              <h3>Total Authors</h3>
              <h2>{totalAuthors}</h2>
            </div>
            <div className="stat-card student-card">
              <h3>Total Students</h3>
              <h2>{totalStudents}</h2>
            </div>
          </div>

          <div className="dashboard-quick-actions">
            <button
              type="button"
              className="quick-image-card"
              onClick={() => navigate("/admin/courses?create=true")}
              aria-label="Create Course"
            >
              <img src={createCourseImage} alt="Create Course" />
            </button>

            <button
              type="button"
              className="quick-image-card"
              onClick={() => navigate("/admin/courses")}
              aria-label="View Courses"
            >
              <img src={viewCoursesImage} alt="View Courses" />
            </button>
          </div>

          <section className="recent-courses">
            <div className="recent-courses-header">
              <h2>Recent Courses</h2>
            </div>

            {recentCourses.length > 0 ? (
              <div className="recent-course-grid">
                {recentCourses.map((course) => (
                  <div className="recent-course-card" key={course.id}>
                    {course.thumbnailUrl ? (
                      <img src={course.thumbnailUrl} alt={course.title} />
                    ) : (
                      <div className="course-placeholder">📚</div>
                    )}

                    <div className="recent-course-info">
                      <h3>{course.title}</h3>
                      <p>{course.category}</p>
                      <span>
                        Instructor:{" "}
                        {users.find((u) => String(u.id) === String(course.instructorId))
                          ?.name ||
                          course.instructor ||
                          "Not assigned"}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState
                title="No courses available yet"
                description="Create your first course to get started."
              />
            )}
          </section>
        </>
      )}
    </div>
  );
}

export default AdminDashboard;
