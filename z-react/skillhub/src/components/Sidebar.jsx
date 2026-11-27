import "./sidebar.css";
import { useNavigate, NavLink } from "react-router-dom";
import { useAuth } from "../context/useAuth";

function Sidebar({ open, togglemenu }) {
  const navigate = useNavigate();
  const { logout } = useAuth();

  function handleLogout() {
    logout();
    navigate("/login", { replace: true });
  }

  return (
    <div>
      <button
        type="button"
        className={open ? "hamburger open" : "hamburger"}
        onClick={togglemenu}
        aria-label={open ? "Close navigation menu" : "Open navigation menu"}
        aria-expanded={open}
      >
        ☰
      </button>

      <aside className={open ? "sidebar open" : "sidebar"} aria-label="Admin sidebar">
        <h2>SkillHub</h2>

        <nav aria-label="Admin navigation">
          <ul>
            <li>
              <NavLink
                to="/admin/dashboard"
                onClick={() => open && togglemenu()}
                className={({ isActive }) => (isActive ? "active" : "")}
              >
                🏠 Dashboard
              </NavLink>
            </li>
            <li>
              <NavLink
                to="/admin/users"
                onClick={() => open && togglemenu()}
                className={({ isActive }) => (isActive ? "active" : "")}
              >
                👥 Users
              </NavLink>
            </li>
            <li>
              <NavLink
                to="/admin/courses"
                onClick={() => open && togglemenu()}
                className={({ isActive }) => (isActive ? "active" : "")}
              >
                🛡️ Courses
              </NavLink>
            </li>
            <li>
              <NavLink
                to="/admin/course-mapping"
                onClick={() => open && togglemenu()}
                className={({ isActive }) => (isActive ? "active" : "")}
              >
                🔗 Course Mapping
              </NavLink>
            </li>
            <li>
              <NavLink
                to="/admin/profile"
                onClick={() => open && togglemenu()}
                className={({ isActive }) => (isActive ? "active" : "")}
              >
                👤 My Profile
              </NavLink>
            </li>
            <li>
              <NavLink
                to="/admin/settings"
                onClick={() => open && togglemenu()}
                className={({ isActive }) => (isActive ? "active" : "")}
              >
                ⚙️ Settings
              </NavLink>
            </li>
          </ul>
        </nav>

        <button type="button" className="logout" onClick={handleLogout}>
          🚪 Logout
        </button>
      </aside>
    </div>
  );
}

export default Sidebar;
