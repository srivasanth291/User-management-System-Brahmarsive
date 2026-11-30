import { useState } from "react";
import {
  NavLink,
  Navigate,
  Outlet,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { useAuth } from "../context/useAuth";
import { hasPermission } from "../utils/permissions";
import "./StaffLayout.css";
import "./StaffHeader.css";

function StaffLayout() {
  const { currentUser, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  if (!currentUser) {
    return <Navigate to="/login" replace />;
  }

  if ((currentUser.role || "").toLowerCase() !== "staff") {
    return <Navigate to="/login" replace />;
  }

  const canViewStudents = hasPermission(currentUser, "view_students");
  const canCreateCourse = hasPermission(currentUser, "create_course");
  const canMapCourses =
    hasPermission(currentUser, "assign_course") ||
    hasPermission(currentUser, "unassign_course");

  const menuItems = [
    { path: "/staff/dashboard", icon: "🏠", label: "Dashboard" },
    { path: "/staff/courses", icon: "📚", label: "My Courses" },
    ...(canViewStudents
      ? [{ path: "/staff/students", icon: "👥", label: "My Students" }]
      : []),
    ...(canMapCourses
      ? [{ path: "/staff/course-mapping", icon: "🔗", label: "Course Mapping" }]
      : []),
    { path: "/staff/settings", icon: "⚙️", label: "Settings" },
  ];

  const pageTitles = {
    "/staff/dashboard": "Dashboard",
    "/staff/courses": "My Courses",
    "/staff/courses/create": "Create Course",
    "/staff/students": "My Students",
    "/staff/course-mapping": "Course Mapping",
    "/staff/profile": "My Profile",
    "/staff/settings": "Settings",
  };

  const currentTitle = pageTitles[location.pathname] || "SkillHub";

  function handleLogout() {
    logout();
    navigate("/login", { replace: true });
  }

  function toggleSidebar() {
    setSidebarOpen((previous) => !previous);
  }

  return (
    <div className="staff-layout">
      {sidebarOpen && (
        <div
          className="staff-sidebar-backdrop"
          aria-hidden="true"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside className={sidebarOpen ? "staff-sidebar" : "staff-sidebar collapsed"}>
        <h2>SkillHub</h2>

        <nav aria-label="Staff navigation">
          {menuItems.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                isActive ? "staff-nav-link active" : "staff-nav-link"
              }
            >
              <span className="staff-nav-icon">{item.icon}</span>
              <span className="staff-nav-label">{item.label}</span>
            </NavLink>
          ))}
        </nav>
      </aside>

      <div className={sidebarOpen ? "staff-main" : "staff-main expanded"}>
        <header className="staff-header">
          <div className="staff-header-left">
            <button
              type="button"
              className={sidebarOpen ? "staff-menu-toggle open" : "staff-menu-toggle"}
              onClick={toggleSidebar}
              aria-label={sidebarOpen ? "Close sidebar" : "Open sidebar"}
              aria-expanded={sidebarOpen}
            >
              ☰
            </button>

            <h1 className="staff-header-title">{currentTitle}</h1>
          </div>

          <div className="staff-header-actions">
            {location.pathname === "/staff/dashboard" && canCreateCourse && (
              <button
                type="button"
                className="staff-create-btn"
                onClick={() => navigate("/staff/courses/create")}
              >
                Create Course
              </button>
            )}

            <button
              type="button"
              className="staff-notification-btn"
              title="Notification settings"
              aria-label="Notification settings"
              onClick={() => navigate("/staff/settings")}
            >
              🔔
            </button>

            <button
              type="button"
              className="staff-profile-btn"
              onClick={() => navigate("/staff/profile")}
            >
              My Profile
            </button>

            <button
              type="button"
              className="staff-logout-icon-btn"
              title="Logout"
              aria-label="Logout"
              onClick={handleLogout}
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <polyline points="16 17 21 12 16 7" />
                <line x1="21" y1="12" x2="9" y2="12" />
              </svg>
            </button>
          </div>
        </header>

        <main className="staff-page-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

export default StaffLayout;
