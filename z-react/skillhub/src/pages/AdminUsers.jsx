import { useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useUsers } from "../context/useUsers";
import { notify } from "../components/ui/notify";
import { confirmDialog } from "../components/ui/confirm";
import { useModalAccessibility } from "../components/ui/useModalAccessibility";
import { EmptyState, ErrorState, LoadingState } from "../components/ui/DataState";
import PaginationBar from "../components/ui/PaginationBar";
import "./AdminUsers.css";

const PAGE_SIZE = 10;

const initialForm = {
  name: "",
  email: "",
  role: "student",
  permissions: [],
};

const permissionsList = [
  { label: "Create Course", value: "create_course" },
  { label: "Edit Course", value: "edit_course" },
  { label: "Publish Course", value: "publish_course" },
  { label: "Manage Modules & Quizzes", value: "manage_modules" },
  { label: "View Students", value: "view_students" },
  { label: "Add Student", value: "add_student" },
  { label: "Assign Course", value: "assign_course" },
  { label: "Unassign Course", value: "unassign_course" },
  { label: "View Student Progress", value: "view_progress" },
];

function AdminUsers() {
  const {
    users,
    loading,
    error,
    refreshUsers,
    inviteUser,
    resendInvite,
    updateUser,
    deactivateUser,
    activateUser,
    revokeInvite,
  } = useUsers();

  const [searchParams, setSearchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState("Active");
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("All");
  const [page, setPage] = useState(1);
  const [selectedModal, setModal] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(initialForm);
  const [submitting, setSubmitting] = useState(false);

  const modalRef = useRef(null);
  const inviteRequested = searchParams.get("add") === "true";
  const modal = inviteRequested ? "invite" : selectedModal;

  function closeModal() {
    if (inviteRequested) {
      const next = new URLSearchParams(searchParams);
      next.delete("add");
      setSearchParams(next, { replace: true });
    }
    setModal("");
    setEditingId(null);
    setForm({ ...initialForm, permissions: [] });
  }

  useModalAccessibility(Boolean(modal), closeModal, modalRef);

  const filteredUsers = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    const shouldSearch = keyword.length >= 3;

    return users.filter((user) => {
      const role = (user.role || "").toLowerCase();
      const status = user.status || "Active";

      if (role !== "staff" && role !== "student") {
        return false;
      }

      const matchesTab = status.toLowerCase() === activeTab.toLowerCase();
      const matchesRole = roleFilter === "All" || role === roleFilter;
      const matchesSearch =
        !shouldSearch ||
        (user.name || "").toLowerCase().includes(keyword) ||
        (user.email || "").toLowerCase().includes(keyword);

      return matchesTab && matchesRole && matchesSearch;
    });
  }, [users, activeTab, roleFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pagedUsers = filteredUsers.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );

  function openInviteModal() {
    setForm({ ...initialForm, permissions: [] });
    setEditingId(null);
    setModal("invite");
  }

  function openEditModal(user) {
    setForm({
      name: user.name || "",
      email: user.email || "",
      role: (user.role || "student").toLowerCase(),
      permissions: [...(user.permissions || [])],
    });
    setEditingId(user.id);
    setModal("edit");
  }

  function handleChange(event) {
    const { name, value } = event.target;
    setForm((previous) => ({
      ...previous,
      [name]: value,
      ...(name === "role" && value !== "staff" ? { permissions: [] } : {}),
    }));
  }

  function togglePermission(permissionValue) {
    setForm((previous) => ({
      ...previous,
      permissions: previous.permissions.includes(permissionValue)
        ? previous.permissions.filter((p) => p !== permissionValue)
        : [...previous.permissions, permissionValue],
    }));
  }

  async function handleInvite(event) {
    event.preventDefault();
    const email = form.email.trim().toLowerCase();
    if (!email) {
      notify.error("Email is required.");
      return;
    }

    setSubmitting(true);
    try {
      const result = await inviteUser({
        email,
        role: form.role,
        permissions: form.role === "staff" ? form.permissions : [],
      });

      if (!result.ok) {
        notify.error(result.message);
        return;
      }

      closeModal();
      setActiveTab("Pending");
      setPage(1);
      notify.success("Invitation email sent.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResend(user) {
    try {
      const updated = await resendInvite(user.id);
      if (updated) {
        notify.success("Invitation email resent.");
      } else {
        notify.error("Unable to resend invitation.");
      }
    } catch (err) {
      notify.error(err.message);
    }
  }

  async function handleEdit(event) {
    event.preventDefault();
    const name = form.name.trim();
    const email = form.email.trim().toLowerCase();

    if (!name || !email) {
      notify.error("Name and Email are required.");
      return;
    }

    const duplicate = users.some(
      (user) =>
        user.email.toLowerCase() === email &&
        String(user.id) !== String(editingId),
    );
    if (duplicate) {
      notify.error("Email already exists.");
      return;
    }

    setSubmitting(true);
    try {
      await updateUser(editingId, {
        name,
        email,
        role: form.role,
        permissions: form.role === "staff" ? form.permissions : [],
      });
      closeModal();
      notify.success("User updated successfully.");
    } catch (err) {
      notify.error(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeactivate(user) {
    const confirmed = await confirmDialog({
      title: "Deactivate User",
      message: `Deactivate ${user.name}? They will no longer be able to log in.`,
      confirmLabel: "Deactivate",
      tone: "danger",
    });
    if (!confirmed) return;

    try {
      await deactivateUser(user.id);
      notify.success(`${user.name} deactivated.`);
    } catch (err) {
      notify.error(err?.message || "Failed to deactivate user.");
    }
  }

  async function handleActivate(user) {
    const confirmed = await confirmDialog({
      title: "Activate User",
      message: `Reactivate ${user.name}?`,
      confirmLabel: "Activate",
    });
    if (!confirmed) return;

    try {
      await activateUser(user.id);
      notify.success(`${user.name} activated.`);
    } catch (err) {
      notify.error(err?.message || "Failed to activate user.");
    }
  }

  async function handleRevoke(user) {
    const confirmed = await confirmDialog({
      title: "Revoke Invitation",
      message: `Cancel invitation for ${user.email}?`,
      confirmLabel: "Revoke",
      tone: "danger",
    });
    if (!confirmed) return;

    try {
      await revokeInvite(user.id);
      notify.success(`Invitation for ${user.email} cancelled.`);
    } catch (err) {
      notify.error(err?.message || "Failed to revoke invitation.");
    }
  }

  return (
    <div className="admin-users">
      <div className="users-top-row">
        <div className="users-status-tabs" role="tablist" aria-label="User status">
          {[
            ["Active", "Active Users"],
            ["Pending", "Pending Invites"],
            ["Deactivated", "Deactivated Users"],
          ].map(([status, label]) => (
            <button
              key={status}
              type="button"
              role="tab"
              aria-selected={activeTab === status}
              className={activeTab === status ? "selected" : ""}
              onClick={() => {
                setActiveTab(status);
                setPage(1);
              }}
            >
              {label}
            </button>
          ))}
        </div>

        <button
          type="button"
          className="users-invite-btn"
          onClick={openInviteModal}
        >
          + Invite User
        </button>
      </div>

      <section className="users-list-panel">
        <h2>
          {activeTab === "Active"
            ? "Active User List"
            : activeTab === "Pending"
              ? "Pending Invite List"
              : "Deactivated User List"}
        </h2>

        <div className="users-list-controls">
          <input
            type="search"
            aria-label="Search users"
            placeholder="Search users..."
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
          />

          <select
            aria-label="Filter by role"
            value={roleFilter}
            onChange={(event) => {
              setRoleFilter(event.target.value);
              setPage(1);
            }}
          >
            <option value="All">All Roles</option>
            <option value="staff">Staff</option>
            <option value="student">Student</option>
          </select>
        </div>

        {loading && users.length === 0 ? (
          <LoadingState label="Loading users..." variant="spinner" />
        ) : error && users.length === 0 ? (
          <ErrorState message={error} onRetry={refreshUsers} />
        ) : (
          <>
            <div className="users-table-scroll">
              <table className="users-screenshot-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Email ID</th>
                    <th>Status / Created</th>
                    <th>Role</th>
                    <th>Action</th>
                  </tr>
                </thead>

                <tbody>
                  {pagedUsers.map((user) => (
                    <tr key={user.id}>
                      <td>{user.name}</td>
                      <td>{user.email}</td>
                      <td>
                        {user.createdAt
                          ? new Date(user.createdAt).toLocaleDateString("en-IN")
                          : "—"}
                      </td>
                      <td>{user.role}</td>

                      <td>
                        <div className="users-table-actions">
                          {activeTab === "Active" && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditModal(user)}
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeactivate(user)}
                              >
                                Deactivate
                              </button>
                            </>
                          )}

                          {activeTab === "Pending" && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleResend(user)}
                              >
                                Resend
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRevoke(user)}
                              >
                                Cancel
                              </button>
                            </>
                          )}

                          {activeTab === "Deactivated" && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditModal(user)}
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => handleActivate(user)}
                              >
                                Activate
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}

                  {pagedUsers.length === 0 && (
                    <tr>
                      <td colSpan={5} className="users-no-results">
                        <EmptyState
                          title="No users found"
                          description="No accounts match the selected tab and filters."
                        />
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <PaginationBar
              page={currentPage}
              totalPages={totalPages}
              totalItems={filteredUsers.length}
              onPageChange={setPage}
              label="Users table pagination"
            />
          </>
        )}
      </section>

      {modal && (
        <div
          className="users-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeModal();
            }
          }}
        >
          <div
            ref={modalRef}
            className="users-form-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="user-form-title"
            tabIndex={-1}
          >
            <div className="users-form-heading">
              <h2 id="user-form-title">
                {modal === "invite" ? "Invite User" : "Edit User"}
              </h2>

              <button
                type="button"
                onClick={closeModal}
                aria-label="Close user modal"
              >
                ×
              </button>
            </div>

            <form onSubmit={modal === "invite" ? handleInvite : handleEdit}>
              {modal === "edit" && (
                <label htmlFor="adminUserName">
                  Full Name *
                  <input
                    id="adminUserName"
                    name="name"
                    value={form.name}
                    onChange={handleChange}
                    required
                  />
                </label>
              )}

              <label htmlFor="adminUserEmail">
                Email Address *
                <input
                  id="adminUserEmail"
                  type="email"
                  name="email"
                  value={form.email}
                  onChange={handleChange}
                  required
                />
              </label>

              <label htmlFor="adminUserRole">
                Role *
                <select
                  id="adminUserRole"
                  name="role"
                  value={form.role}
                  onChange={handleChange}
                >
                  <option value="student">Student</option>
                  <option value="staff">Staff</option>
                </select>
              </label>

              {form.role === "staff" && (
                <fieldset className="users-staff-permissions">
                  <legend>Staff Permissions</legend>

                  {permissionsList.map((permission) => {
                    const permId = `staff-perm-${permission.value}`;
                    return (
                      <label key={permission.value} htmlFor={permId}>
                        <input
                          id={permId}
                          type="checkbox"
                          checked={form.permissions.includes(permission.value)}
                          onChange={() => togglePermission(permission.value)}
                        />
                        {permission.label}
                      </label>
                    );
                  })}
                </fieldset>
              )}

              {modal === "invite" && (
                <p className="users-invite-note">
                  An email with a one-time 24-hour registration link will be sent
                  directly by the server.
                </p>
              )}

              <div className="users-form-buttons">
                <button
                  type="button"
                  className="users-cancel"
                  onClick={closeModal}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="users-save"
                  disabled={submitting}
                >
                  {submitting
                    ? "Saving..."
                    : modal === "invite"
                      ? "Send Invitation"
                      : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default AdminUsers;
