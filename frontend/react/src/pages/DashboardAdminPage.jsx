import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import PageHeader from "../components/PageHeader";
import {
  getAllUsers,
  impersonateUser,
  updateUserRole,
  deleteUser,
} from "../services/adminService";
import { getToken } from "../api/axiosClient";
import "../assets/css/pages/DashboardAdminPage.css";

function DashboardAdminPage() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Current user (from localStorage)
  const currentUser = JSON.parse(localStorage.getItem("auth_user") || "{}");
  const currentRole = currentUser.role || "user";

  const roleRank = {
    user: 1,
    support: 2,
    admin: 3,
    super_admin: 4,
  };

  const currentRank = roleRank[currentRole] || 0;

  // Modal states
  const [editingUser, setEditingUser] = useState(null);
  const [newRole, setNewRole] = useState("");
  const [roleError, setRoleError] = useState("");
  const [roleSaving, setRoleSaving] = useState(false);

  const [deletingUser, setDeletingUser] = useState(null);
  const [deleteError, setDeleteError] = useState("");
  const [deleteLoading, setDeleteLoading] = useState(false);

  const navigate = useNavigate();

  useEffect(() => {
    loadUsers();
  }, []);

  async function loadUsers() {
    setLoading(true);
    setError("");
    try {
      const data = await getAllUsers();
      setUsers(data.data || data);
    } catch (err) {
      console.error("Failed to load users:", err);
      setError("Unauthorized: You are not an admin.");
    } finally {
      setLoading(false);
    }
  }

  // =========================================
  // Permission helpers
  // =========================================

  function canImpersonate(targetUser) {
    if (currentUser.id === targetUser.id) return false;
    const targetRank = roleRank[targetUser.role] || 0;
    return currentRank > targetRank;
  }

  function canEditRole(targetUser) {
    if (!["admin", "super_admin"].includes(currentRole)) return false;
    if (currentUser.id === targetUser.id) return false;

    const targetRole = targetUser.role;
    const currentRank = roleRank[currentRole];
    const targetRank = roleRank[targetRole];

    // Cannot edit equal or higher rank
    if (targetRank >= currentRank) return false;

    return true;
  }

  function canDelete(targetUser) {
    if (!["admin", "super_admin"].includes(currentRole)) return false;
    if (currentUser.id === targetUser.id) return false;

    const targetRole = targetUser.role;
    const currentRank = roleRank[currentRole];
    const targetRank = roleRank[targetRole];

    // Cannot delete equal or higher rank
    if (targetRank >= currentRank) return false;

    return true;
  }

  // =========================================
  // Impersonation
  // =========================================

  async function handleImpersonate(userId) {
    try {
      const adminToken = getToken();
      const adminUser = localStorage.getItem("auth_user");

      sessionStorage.setItem("admin_token", adminToken);
      sessionStorage.setItem("admin_user", adminUser);

      const data = await impersonateUser(userId);

      localStorage.setItem("auth_token", data.token);
      localStorage.setItem("auth_user", JSON.stringify(data.user));

      navigate("/dashboard");
    } catch (err) {
      console.error("Failed to impersonate:", err);
      alert(err.response?.data?.message || "Failed to impersonate user.");
    }
  }

  // =========================================
  // Edit Role
  // =========================================

  function handleEditRoleClick(user) {
    setEditingUser(user);
    setNewRole(user.role);
    setRoleError("");
  }

  async function handleSaveRole() {
    if (!editingUser) return;
    if (newRole === editingUser.role) {
      setEditingUser(null);
      return;
    }

    setRoleSaving(true);
    setRoleError("");

    try {
      await updateUserRole(editingUser.id, newRole);
      setSuccess(`Role updated for ${editingUser.email}.`);
      setEditingUser(null);
      await loadUsers();
      setTimeout(() => setSuccess(""), 3000);
    } catch (err) {
      console.error("Failed to update role:", err);
      setRoleError(err.response?.data?.message || "Failed to update role.");
    } finally {
      setRoleSaving(false);
    }
  }

  // =========================================
  // Delete User
  // =========================================

  function handleDeleteClick(user) {
    setDeletingUser(user);
    setDeleteError("");
  }

  async function handleConfirmDelete() {
    if (!deletingUser) return;

    setDeleteLoading(true);
    setDeleteError("");

    try {
      await deleteUser(deletingUser.id);
      setSuccess(`User ${deletingUser.email} deleted.`);
      setDeletingUser(null);
      await loadUsers();
      setTimeout(() => setSuccess(""), 3000);
    } catch (err) {
      console.error("Failed to delete user:", err);
      setDeleteError(err.response?.data?.message || "Failed to delete user.");
    } finally {
      setDeleteLoading(false);
    }
  }

  // =========================================
  // Render
  // =========================================

  return (
    <section className="admin-panel">
      <PageHeader
        badge={currentRole.replace("_", " ").replace(/\b\w/g, c => c.toUpperCase())}
        title="Manage Users"
        description="View users, edit roles, impersonate, and manage accounts."
      />

      {success && <div className="alert alert-success">{success}</div>}
      {error && <div className="admin-error">{error}</div>}

      {loading ? (
        <div className="admin-loading">
          <div className="spinner-border text-primary" role="status">
            <span className="visually-hidden">Loading...</span>
          </div>
          <p className="mt-3">Loading users...</p>
        </div>
      ) : users.length === 0 ? (
        <div className="admin-empty-state">No users found.</div>
      ) : (
        <ul className="list-group admin-user-list">
          {users.map((user) => (
            <li
              key={user.id}
              className="list-group-item d-flex justify-content-between align-items-center flex-wrap gap-2"
            >
              <div className="admin-user-info">
                <div className="admin-user-avatar">
                  {user.first_name?.charAt(0) || "U"}
                </div>
                <div className="admin-user-details">
                  <div className="admin-user-name">
                    {user.first_name} {user.last_name}
                  </div>
                  <div className="admin-user-email">{user.email}</div>
                </div>
              </div>

              <div className="d-flex align-items-center gap-2">
                <span className={`admin-role-badge ${user.role}`}>
                  {user.role.replace("_", " ").replace(/\b\w/g, c => c.toUpperCase())}
                </span>

                {canImpersonate(user) && (
                  <button
                    onClick={() => handleImpersonate(user.id)}
                    className="admin-impersonate-btn"
                  >
                    Access
                  </button>
                )}

                {canEditRole(user) && (
                  <button
                    onClick={() => handleEditRoleClick(user)}
                    className="btn btn-outline-primary btn-sm"
                  >
                    Edit Role
                  </button>
                )}

                {canDelete(user) && (
                  <button
                    onClick={() => handleDeleteClick(user)}
                    className="btn btn-outline-danger btn-sm"
                  >
                    Delete
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {/* ======================== Edit Role Modal ======================== */}
      {editingUser && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: "rgba(0, 0, 0, 0.5)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1000,
          }}
        >
          <div
            style={{
              backgroundColor: "white",
              borderRadius: "12px",
              padding: "24px",
              width: "400px",
              maxWidth: "90%",
              boxShadow: "0 4px 16px rgba(0, 0, 0, 0.2)",
            }}
          >
            <h3 style={{ marginBottom: "16px", color: "#212529" }}>
              Edit User Role
            </h3>
            <p style={{ color: "#6c757d", marginBottom: "20px" }}>
              {editingUser.first_name} {editingUser.last_name} (
              {editingUser.email})
            </p>

            <div className="mb-3">
              <label className="form-label" style={{ fontWeight: "600" }}>
                New Role
              </label>
              <select
                className="form-select"
                value={newRole}
                onChange={(e) => setNewRole(e.target.value)}
              >
                <option value="user">User</option>
                <option value="support">Support</option>
                <option value="admin">Admin</option>
                {currentRole === "super_admin" && (
                  <option value="super_admin">Super Admin</option>
                )}
              </select>
            </div>

            {roleError && (
              <div
                className="alert alert-danger py-2"
                style={{ fontSize: "14px" }}
              >
                {roleError}
              </div>
            )}

            <div className="d-flex gap-2 justify-content-end">
              <button
                onClick={() => setEditingUser(null)}
                className="btn btn-secondary"
                disabled={roleSaving}
              >
                Cancel
              </button>
              <button
                onClick={handleSaveRole}
                className="btn btn-primary"
                disabled={roleSaving}
              >
                {roleSaving ? "Saving..." : "Save Role"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================== Delete Confirmation Modal ======================== */}
      {deletingUser && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: "rgba(0, 0, 0, 0.5)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1000,
          }}
        >
          <div
            style={{
              backgroundColor: "white",
              borderRadius: "12px",
              padding: "24px",
              width: "400px",
              maxWidth: "90%",
              boxShadow: "0 4px 16px rgba(0, 0, 0, 0.2)",
            }}
          >
            <h3 style={{ marginBottom: "16px", color: "#dc3545" }}>
              Delete User?
            </h3>
            <p style={{ color: "#6c757d", marginBottom: "20px" }}>
              Are you sure you want to delete{" "}
              <strong>
                {deletingUser.first_name} {deletingUser.last_name}
              </strong>{" "}
              ({deletingUser.email})? This action cannot be undone.
            </p>

            {deleteError && (
              <div
                className="alert alert-danger py-2"
                style={{ fontSize: "14px" }}
              >
                {deleteError}
              </div>
            )}

            <div className="d-flex gap-2 justify-content-end">
              <button
                onClick={() => setDeletingUser(null)}
                className="btn btn-secondary"
                disabled={deleteLoading}
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmDelete}
                className="btn btn-danger"
                disabled={deleteLoading}
              >
                {deleteLoading ? "Deleting..." : "Yes, Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

export default DashboardAdminPage;