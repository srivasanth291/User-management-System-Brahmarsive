import "./sidebar.css";
import { NavLink } from "react-router-dom";

function Sidebar({ open, togglemenu }) {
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
                to="/admin/settings"
                onClick={() => open && togglemenu()}
                className={({ isActive }) => (isActive ? "active" : "")}
              >
                ⚙️ Settings
              </NavLink>
            </li>
          </ul>
        </nav>
      </aside>
    </div>
  );
}

export default Sidebar;
