import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/useAuth";
import "./Header.css";

function Header({ title, actions = [] }) {
  const navigate = useNavigate();
  const { logout } = useAuth();

  function handleLogout() {
    logout();
    navigate("/login", { replace: true });
  }

  return (
    <header className="top-header">
      <h1>{title}</h1>

      <div className="header-actions">
        {actions.map((action) => (
          <button
            type="button"
            key={action.label}
            className={action.className || "header-btn"}
            onClick={() => navigate(action.path)}
          >
            {action.label}
          </button>
        ))}

        <button
          type="button"
          className="notification-btn"
          title="Notification settings"
          aria-label="Notification settings"
          onClick={() => navigate("/admin/settings")}
        >
          🔔
        </button>

        <button
          type="button"
          className="profile-btn"
          onClick={() => navigate("/admin/profile")}
        >
          My Profile
        </button>

        <button
          type="button"
          className="logout-icon-btn"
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
  );
}

export default Header;
