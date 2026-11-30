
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
    typeof window === "undefined" ? true : window.innerWidth > 1024,
  );

  const menuItems = [
    { path: "/student/dashboard", icon: "🏠", label: "Dashboard" },
    { path: "/student/courses", icon: "📚", label: "My Courses" },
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
      {sidebarOpen && (
        <div
          className="student-sidebar-backdrop"
          aria-hidden="true"
          onClick={() => setSidebarOpen(false)}
        />
      )}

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
                if (window.innerWidth <= 1024) setSidebarOpen(false);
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
              className={sidebarOpen ? "student-menu-toggle open" : "student-menu-toggle"}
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

            <button
              type="button"
              className="student-logout-icon-btn"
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

        <main className="student-page-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

export default StudentLayout;
