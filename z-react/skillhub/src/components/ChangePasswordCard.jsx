import { useState } from "react";
import { api, postJson } from "../api/client";
import { notify } from "./ui/notify";

export default function ChangePasswordCard({ idPrefix = "profile" }) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState(null);

  async function handleSubmit(event) {
    event.preventDefault();
    setStatus(null);

    if (newPassword.length < 8) {
      setStatus({ type: "error", text: "New password must be at least 8 characters." });
      return;
    }

    if (newPassword !== confirmPassword) {
      setStatus({ type: "error", text: "New passwords do not match." });
      return;
    }

    setSaving(true);
    try {
      const result = await api(
        "/api/users/me/change-password",
        postJson({ currentPassword, newPassword }),
      );
      if (result?.access_token) {
        sessionStorage.setItem("skillhub_access_token", result.access_token);
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setStatus({ type: "success", text: "Password updated successfully." });
      notify.success("Password updated successfully.");
    } catch (error) {
      setStatus({ type: "error", text: error.message || "Unable to change password." });
      notify.error(error.message || "Unable to change password.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="admin-preferences-card">
      <h3>Change Password</h3>
      <form onSubmit={handleSubmit}>
        <div className="admin-pref-field">
          <label htmlFor={`${idPrefix}CurrentPassword`}>Current Password</label>
          <input
            id={`${idPrefix}CurrentPassword`}
            type="password"
            autoComplete="current-password"
            value={currentPassword}
            onChange={(event) => setCurrentPassword(event.target.value)}
            required
          />
        </div>

        <div className="admin-pref-field">
          <label htmlFor={`${idPrefix}NewPassword`}>New Password</label>
          <input
            id={`${idPrefix}NewPassword`}
            type="password"
            autoComplete="new-password"
            minLength={8}
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
            required
          />
        </div>

        <div className="admin-pref-field">
          <label htmlFor={`${idPrefix}ConfirmPassword`}>Confirm New Password</label>
          <input
            id={`${idPrefix}ConfirmPassword`}
            type="password"
            autoComplete="new-password"
            minLength={8}
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            required
          />
        </div>

        {status && (
          <p
            className={status.type === "error" ? "admin-pref-error" : "admin-pref-message"}
            role={status.type === "error" ? "alert" : "status"}
          >
            {status.text}
          </p>
        )}

        <div className="admin-pref-actions">
          <button type="submit" disabled={saving}>
            {saving ? "Updating..." : "Update Password"}
          </button>
        </div>
      </form>
    </div>
  );
}
