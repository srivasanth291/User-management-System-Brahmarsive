import { useCallback, useEffect, useState } from "react";
import { api } from "../api/client";
import { notify } from "./ui/notify";
import { ErrorState, LoadingState } from "./ui/DataState";
import "../pages/AdminPreferences.css";

const defaultPreferences = {
  emailNotifications: true,
  courseNotifications: true,
  studentNotifications: true,
};

export default function PreferencesSettings({
  roleLabel = "account",
  showStudentActivity = false,
}) {
  const [theme, setTheme] = useState(() =>
    localStorage.getItem("skillhub_theme") === "dark" ? "dark" : "light",
  );
  const [preferences, setPreferences] = useState(defaultPreferences);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [savingKey, setSavingKey] = useState(null);

  useEffect(() => {
    document.documentElement.dataset.skillhubTheme = theme;
    localStorage.setItem("skillhub_theme", theme);
  }, [theme]);

  const loadPreferences = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await api("/api/users/me/preferences");
      setPreferences({ ...defaultPreferences, ...(result.preferences || {}) });
    } catch (err) {
      setError(err?.message || "Unable to load notification preferences.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    api("/api/users/me/preferences")
      .then((result) => {
        if (active) {
          setPreferences({ ...defaultPreferences, ...(result.preferences || {}) });
          setError(null);
        }
      })
      .catch((err) => {
        if (active) setError(err?.message || "Unable to load notification preferences.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function togglePreference(key) {
    const nextValue = !preferences[key];
    const previous = preferences;
    setPreferences((prev) => ({ ...prev, [key]: nextValue }));
    setSavingKey(key);
    try {
      const result = await api("/api/users/me/preferences", {
        method: "PUT",
        body: JSON.stringify({ [key]: nextValue }),
      });
      setPreferences({ ...defaultPreferences, ...(result.preferences || {}) });
      notify.success("Notification preferences saved.");
    } catch (err) {
      setPreferences(previous);
      notify.error(err?.message || "Unable to save preferences.");
    } finally {
      setSavingKey(null);
    }
  }

  return (
    <div className="admin-settings-page">
      <div className="admin-preferences-card">
        <h2>Appearance</h2>
        <p>Choose your preferred theme.</p>

        <div className="admin-setting-row">
          <div>
            <h3>Theme</h3>
            <p>Change the SkillHub {roleLabel} appearance.</p>
          </div>

          <select
            value={theme}
            onChange={(event) => setTheme(event.target.value)}
            aria-label="Choose theme"
          >
            <option value="light">Light Mode</option>
            <option value="dark">Dark Mode</option>
          </select>
        </div>
      </div>

      <div className="admin-preferences-card">
        <h2>Notifications</h2>
        <p>Manage server-saved notification preferences.</p>

        {loading ? (
          <LoadingState label="Loading preferences..." variant="spinner" />
        ) : error ? (
          <ErrorState message={error} onRetry={loadPreferences} />
        ) : (
          <>
            <div className="admin-setting-row">
              <div>
                <h3>Email Notifications</h3>
                <p>Receive important updates by email (such as course assignments).</p>
              </div>

              <label className="admin-switch" htmlFor="prefEmailNotifications">
                <input
                  id="prefEmailNotifications"
                  type="checkbox"
                  checked={preferences.emailNotifications}
                  disabled={savingKey === "emailNotifications"}
                  onChange={() => togglePreference("emailNotifications")}
                  aria-label="Email Notifications"
                />
                <span className="admin-switch-slider" />
              </label>
            </div>

            <div className="admin-setting-row">
              <div>
                <h3>Course Notifications</h3>
                <p>Receive course assignment and update alerts.</p>
              </div>

              <label className="admin-switch" htmlFor="prefCourseNotifications">
                <input
                  id="prefCourseNotifications"
                  type="checkbox"
                  checked={preferences.courseNotifications}
                  disabled={savingKey === "courseNotifications"}
                  onChange={() => togglePreference("courseNotifications")}
                  aria-label="Course Notifications"
                />
                <span className="admin-switch-slider" />
              </label>
            </div>

            {showStudentActivity && (
              <div className="admin-setting-row">
                <div>
                  <h3>Student Activity</h3>
                  <p>Receive notifications about student activity.</p>
                </div>

                <label className="admin-switch" htmlFor="prefStudentNotifications">
                  <input
                    id="prefStudentNotifications"
                    type="checkbox"
                    checked={preferences.studentNotifications}
                    disabled={savingKey === "studentNotifications"}
                    onChange={() => togglePreference("studentNotifications")}
                    aria-label="Student Activity"
                  />
                  <span className="admin-switch-slider" />
                </label>
              </div>
            )}
          </>
        )}
      </div>

      <p className="admin-settings-note">
        Notification preferences are saved to your SkillHub account.
      </p>
    </div>
  );
}
