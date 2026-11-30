
import { useState } from "react";
import {
  NavLink,
  Outlet,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { useAuth } from "../context/useAuth";
import "./StudentLayout.css";

function StudentLayout() {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(() =>
    typeof window === "undefined" ? true : window.innerWidth > 768,
  );

  const menuItems = [
    { path: "/student/dashboard", icon: "🏠", label: "Dashboard" },
    { path: "/student/courses", icon: "📚", label: "My Courses" },
    { path: "/student/profile", icon: "👤", label: "My Profile" },
    { path: "/student/settings", icon: "⚙️", label: "Settings" },
  ];

  const pageTitles = {
    "/student/dashboard": "Dashboard",
    "/student/courses": "My Courses",
    "/student/profile": "My Profile",
    "/student/settings": "Settings",
  };

  const pageTitle = location.pathname.startsWith("/student/courses/")
    ? "Course Player"
    : pageTitles[location.pathname] || "SkillHub";

  function handleLogout() {
    logout();
    navigate("/login", { replace: true });
  }

  return (
    <div className="student-layout">
      <aside
        className={
          sidebarOpen
            ? "student-sidebar"
            : "student-sidebar collapsed"
        }
      >
        <h2>SkillHub</h2>

        <nav aria-label="Student navigation">
          {menuItems.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.path === "/student/courses" ? false : true}
              onClick={() => {
                if (window.innerWidth <= 768) setSidebarOpen(false);
              }}
              className={({ isActive }) =>
                isActive
                  ? "student-nav-link active"
                  : "student-nav-link"
              }
            >
              <span>{item.icon}</span>
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <button
          type="button"
          className="student-logout"
          onClick={handleLogout}
        >
          🚪 Logout
        </button>
      </aside>

      <div
        className={
          sidebarOpen
            ? "student-main"
            : "student-main expanded"
        }
      >
        <header className="student-header">
          <div className="student-header-left">
            <button
              type="button"
              className="student-menu-toggle"
              onClick={() => setSidebarOpen((previous) => !previous)}
              aria-label="Toggle sidebar"
              aria-expanded={sidebarOpen}
            >
              ☰
            </button>

            <h1>{pageTitle}</h1>
          </div>

          <div className="student-header-actions">
            {location.pathname === "/student/dashboard" && (
              <button
                type="button"
                className="student-courses-btn"
                onClick={() => navigate("/student/courses")}
              >
                My Courses
              </button>
            )}

            <button
              type="button"
              className="student-notification-btn"
              title="Notification settings"
              aria-label="Notification settings"
              onClick={() => navigate("/student/settings")}
            >
              🔔
            </button>

            <button
              type="button"
              className="student-profile-btn"
              onClick={() => navigate("/student/profile")}
            >
              My Profile
            </button>
          </div>
        </header>

        <main className="student-page-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

export default StudentLayout;
