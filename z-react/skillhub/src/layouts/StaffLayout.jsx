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
    { path: "/staff/profile", icon: "👤", label: "My Profile" },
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

        <button type="button" className="staff-logout" onClick={handleLogout}>
          <span>🚪</span>
          <span className="staff-nav-label">Logout</span>
        </button>
      </aside>

      <div className={sidebarOpen ? "staff-main" : "staff-main expanded"}>
        <header className="staff-header">
          <div className="staff-header-left">
            <button
              type="button"
              className="staff-menu-toggle"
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
