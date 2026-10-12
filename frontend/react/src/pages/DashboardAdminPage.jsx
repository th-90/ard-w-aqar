import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import PageHeader from "../components/PageHeader";
import {
  getAllUsers,
  impersonateUser,
  updateUserRole,
  deleteUser,
} from "../services/adminService";
import {
  getHostVerifications,
  approveHostVerification,
  rejectHostVerification,
} from "../services/hostVerificationService";
import {
  getReports,
  resolveReport,
  suspendUser,
} from "../services/moderationService";
import { getToken } from "../api/axiosClient";
import { useAuth } from "../contexts/AuthContext";
import "../assets/css/pages/DashboardAdminPage.css";

function DashboardAdminPage() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Current user (from auth context)
  const { user: currentUser, setUser } = useAuth();
  const currentRole = currentUser.role || "user";

  const roleRank = {
    user: 1,
    support: 2,
    admin: 3,
    super_admin: 4,
  };

  const currentRank = roleRank[currentRole] || 0;

  // Only admin/super_admin may approve or reject (mirrors the backend gate).
  const canReviewVerifications = ["admin", "super_admin"].includes(currentRole);

  // Modal states
  const [editingUser, setEditingUser] = useState(null);
  const [newRole, setNewRole] = useState("");
  const [roleError, setRoleError] = useState("");
  const [roleSaving, setRoleSaving] = useState(false);

  const [deletingUser, setDeletingUser] = useState(null);
  const [deleteError, setDeleteError] = useState("");
  const [deleteLoading, setDeleteLoading] = useState(false);

  // Host verification states
  const [verifications, setVerifications] = useState([]);
  const [verificationsLoading, setVerificationsLoading] = useState(true);
  const [verificationsError, setVerificationsError] = useState("");
  // In-flight verifications, by id. A Set (not a single id) so approving row A
  // then row B cannot let A's `finally` clear B's pending state and restart the
  // race the disable was meant to prevent.
  const [verificationActionIds, setVerificationActionIds] = useState(
    () => new Set()
  );
  const [rejectingVerification, setRejectingVerification] = useState(null);
  const [rejectReason, setRejectReason] = useState("");
  const [rejectError, setRejectError] = useState("");

  // Moderation queue states (ROADMAP 12.8)
  const [reports, setReports] = useState([]);
  const [reportsLoading, setReportsLoading] = useState(true);
  const [reportsError, setReportsError] = useState("");
  // In-flight report actions, by id (same Set rationale as verifications).
  const [reportActionIds, setReportActionIds] = useState(() => new Set());
  // The report + action awaiting confirmation in the resolve modal.
  const [resolvingReport, setResolvingReport] = useState(null);
  const [resolveAction, setResolveAction] = useState("");
  const [resolveNote, setResolveNote] = useState("");
  const [resolveError, setResolveError] = useState("");

  const navigate = useNavigate();

  function setVerificationAction(id, active) {
    setVerificationActionIds((prev) => {
      const next = new Set(prev);
      if (active) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function setReportAction(id, active) {
    setReportActionIds((prev) => {
      const next = new Set(prev);
      if (active) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  useEffect(() => {
    loadUsers();
    loadVerifications();
    loadReports();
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

  async function loadVerifications() {
    setVerificationsLoading(true);
    setVerificationsError("");
    try {
      const data = await getHostVerifications();
      setVerifications(data.data || data);
    } catch (err) {
      console.error("Failed to load host verifications:", err);
      setVerificationsError("Failed to load host verification requests.");
    } finally {
      setVerificationsLoading(false);
    }
  }

  async function loadReports() {
    setReportsLoading(true);
    setReportsError("");
    try {
      const data = await getReports();
      setReports(data.data || data);
    } catch (err) {
      console.error("Failed to load reports:", err);
      setReportsError("Failed to load the moderation queue.");
    } finally {
      setReportsLoading(false);
    }
  }

  // =========================================
  // Moderation actions
  // =========================================

  // Only admin/super_admin may act (mirrors the backend gate).
  const canResolveReports = ["admin", "super_admin"].includes(currentRole);

  function handleResolveClick(report, action) {
    setResolvingReport(report);
    setResolveAction(action);
    setResolveNote("");
    setResolveError("");
  }

  async function handleConfirmResolve() {
    if (!resolvingReport) return;

    const id = resolvingReport.id;
    const action = resolveAction;
    const note = resolveNote.trim();

    if (action === "suspend_user" && !note) {
      setResolveError("A reason is required to suspend a user.");
      return;
    }

    setReportAction(id, true);
    setResolveError("");
    try {
      if (action === "suspend_user") {
        const userId = reportedUserId(resolvingReport);
        if (!userId) {
          setResolveError("This report has no single reported user to suspend.");
          return;
        }
        const response = await suspendUser(userId, note);
        setSuccess(response.message || "User suspended.");
      } else {
        const response = await resolveReport(id, action, note || undefined);
        setSuccess(response.message || "Report resolved.");
      }
      setResolvingReport(null);
      setResolveNote("");
      await loadReports();
      setTimeout(() => setSuccess(""), 3000);
    } catch (err) {
      console.error("Failed to resolve report:", err);
      setResolveError(
        err.response?.data?.message || "Failed to resolve the report."
      );
    } finally {
      setReportAction(id, false);
    }
  }

  // The single user a report is about, when there is one. A conversation
  // report has two parties, so it offers no suspend action.
  function reportedUserId(report) {
    const target = report?.target;
    if (!target) return null;
    // A message report is about its sender. Never offer to suspend the reporter
    // (a self-report would otherwise point the action at the reporter).
    if (target.type === "message") {
      if (target.sender_id && target.sender_id === report.reporter?.id) {
        return null;
      }
      return target.sender_id || null;
    }
    if (target.type === "user") return target.id || null;
    return null;
  }

  function targetSummary(report) {
    const target = report?.target;
    if (!target) return "—";
    if (target.type === "message") {
      return `Message: "${(target.body || "").slice(0, 120)}"`;
    }
    if (target.type === "conversation") {
      return `Conversation #${target.id}`;
    }
    return `User: ${target.first_name || ""} ${target.last_name || ""}`.trim();
  }

  async function handleApproveVerification(id) {
    setVerificationAction(id, true);
    setSuccess("");
    setVerificationsError("");
    try {
      const response = await approveHostVerification(id);
      setSuccess(response.message || "Verification approved.");
      await loadVerifications();
    } catch (err) {
      console.error("Failed to approve verification:", err);
      setVerificationsError(
        err.response?.data?.message || "Failed to approve verification."
      );
    } finally {
      setVerificationAction(id, false);
    }
  }

  function handleRejectClick(verification) {
    setRejectingVerification(verification);
    setRejectReason("");
    setRejectError("");
  }

  async function handleConfirmReject() {
    if (!rejectReason.trim()) {
      setRejectError("A reason is required.");
      return;
    }
    // Capture the id before the request: on success we clear
    // `rejectingVerification`, but the new Set update still needs the id.
    const id = rejectingVerification.id;
    setVerificationAction(id, true);
    setRejectError("");
    try {
      const response = await rejectHostVerification(id, rejectReason.trim());
      setSuccess(response.message || "Verification rejected.");
      setRejectingVerification(null);
      setRejectReason("");
      await loadVerifications();
    } catch (err) {
      console.error("Failed to reject verification:", err);
      setRejectError(
        err.response?.data?.message || "Failed to reject verification."
      );
    } finally {
      setVerificationAction(id, false);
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
      setUser(data.user);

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

      {/* ======================== Host Verification Requests ======================== */}
      <div className="mt-5">
        <h3 className="mb-3">Host Verification Requests</h3>

        {verificationsError && (
          <div className="admin-error">{verificationsError}</div>
        )}

        {verificationsLoading ? (
          <div className="admin-loading">
            <div className="spinner-border text-primary" role="status">
              <span className="visually-hidden">Loading...</span>
            </div>
            <p className="mt-3">Loading verification requests...</p>
          </div>
        ) : verifications.length === 0 ? (
          <div className="admin-empty-state">No verification requests.</div>
        ) : (
          <ul className="list-group admin-user-list">
            {verifications.map((v) => (
              <li key={v.id} className="list-group-item">
                <div className="d-flex justify-content-between align-items-start flex-wrap gap-2">
                  <div className="admin-user-info">
                    <div className="admin-user-avatar">
                      {v.user?.first_name?.charAt(0) || "U"}
                    </div>
                    <div className="admin-user-details">
                      <div className="admin-user-name">
                        {v.user?.first_name} {v.user?.last_name}
                      </div>
                      <div className="admin-user-email">{v.user?.email}</div>
                    </div>
                  </div>

                  <div className="d-flex align-items-center gap-2">
                    <span className={`admin-role-badge ${v.status}`}>
                      {v.status.replace(/\b\w/g, (c) => c.toUpperCase())}
                    </span>

                    {v.status === "pending" && canReviewVerifications && (
                      <>
                        <button
                          onClick={() => handleApproveVerification(v.id)}
                          className="btn btn-outline-success btn-sm"
                          disabled={verificationActionIds.has(v.id)}
                        >
                          {verificationActionIds.has(v.id) ? "..." : "Approve"}
                        </button>
                        <button
                          onClick={() => handleRejectClick(v)}
                          className="btn btn-outline-danger btn-sm"
                          disabled={verificationActionIds.has(v.id)}
                        >
                          Reject
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <div className="mt-2 small text-muted">
                  {v.national_id && (
                    <div>
                      <strong>National ID:</strong> {v.national_id}
                    </div>
                  )}
                  <div>
                    <strong>Address:</strong> {v.address}
                  </div>
                  <div>
                    <strong>Statement:</strong> {v.statement}
                  </div>
                  {v.status === "rejected" && v.rejection_reason && (
                    <div className="text-danger">
                      <strong>Rejection reason:</strong> {v.rejection_reason}
                    </div>
                  )}
                  <div>
                    <strong>Submitted:</strong>{" "}
                    {v.created_at
                      ? new Date(v.created_at).toLocaleString()
                      : "—"}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* ======================== Reported Content ======================== */}
      <div className="mt-5">
        <h3 className="mb-3">Reported Content</h3>

        {reportsError && <div className="admin-error">{reportsError}</div>}

        {reportsLoading ? (
          <div className="admin-loading">
            <div className="spinner-border text-primary" role="status">
              <span className="visually-hidden">Loading...</span>
            </div>
            <p className="mt-3">Loading reports...</p>
          </div>
        ) : reports.length === 0 ? (
          <div className="admin-empty-state">No reports.</div>
        ) : (
          <ul className="list-group admin-user-list">
            {reports.map((report) => (
              <li key={report.id} className="list-group-item">
                <div className="d-flex justify-content-between align-items-start flex-wrap gap-2">
                  <div className="admin-user-info">
                    <div className="admin-user-avatar">
                      {report.reporter?.first_name?.charAt(0) || "U"}
                    </div>
                    <div className="admin-user-details">
                      <div className="admin-user-name">
                        {report.reporter?.first_name} {report.reporter?.last_name}
                      </div>
                      <div className="admin-user-email">
                        reported {report.target?.type || "content"}
                      </div>
                    </div>
                  </div>

                  <div className="d-flex align-items-center gap-2">
                    <span className={`admin-role-badge ${report.status}`}>
                      {report.status.replace(/\b\w/g, (c) => c.toUpperCase())}
                    </span>

                    {report.status === "open" && canResolveReports && (
                      <>
                        <button
                          onClick={() => handleResolveClick(report, "dismiss")}
                          className="btn btn-outline-secondary btn-sm"
                          disabled={reportActionIds.has(report.id)}
                        >
                          Dismiss
                        </button>
                        {report.target?.type === "message" && (
                          <button
                            onClick={() =>
                              handleResolveClick(report, "hide_message")
                            }
                            className="btn btn-outline-warning btn-sm"
                            disabled={reportActionIds.has(report.id)}
                          >
                            Hide message
                          </button>
                        )}
                        {(report.target?.type === "message" ||
                          report.target?.type === "conversation") && (
                          <button
                            onClick={() =>
                              handleResolveClick(report, "close_conversation")
                            }
                            className="btn btn-outline-danger btn-sm"
                            disabled={reportActionIds.has(report.id)}
                          >
                            Close thread
                          </button>
                        )}
                        {reportedUserId(report) && (
                          <button
                            onClick={() =>
                              handleResolveClick(report, "suspend_user")
                            }
                            className="btn btn-outline-danger btn-sm"
                            disabled={reportActionIds.has(report.id)}
                          >
                            Suspend user
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>

                <div className="mt-2 small text-muted">
                  <div>
                    <strong>Reason:</strong>{" "}
                    {report.reason.replace(/_/g, " ")}
                  </div>
                  <div>
                    <strong>Target:</strong> {targetSummary(report)}
                  </div>
                  {report.details && (
                    <div>
                      <strong>Details:</strong> {report.details}
                    </div>
                  )}
                  {report.status !== "open" && report.reviewer && (
                    <div>
                      <strong>Reviewed by:</strong> {report.reviewer.first_name}{" "}
                      {report.reviewer.last_name}
                    </div>
                  )}
                  {report.resolution_note && (
                    <div>
                      <strong>Note:</strong> {report.resolution_note}
                    </div>
                  )}
                  <div>
                    <strong>Reported:</strong>{" "}
                    {report.created_at
                      ? new Date(report.created_at).toLocaleString()
                      : "—"}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* ======================== Resolve Report Modal ======================== */}
      {resolvingReport && (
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
              width: "440px",
              maxWidth: "90%",
              boxShadow: "0 4px 16px rgba(0, 0, 0, 0.2)",
            }}
          >
            <h3 style={{ marginBottom: "16px", color: "#212529" }}>
              {resolveAction === "dismiss" && "Dismiss Report"}
              {resolveAction === "hide_message" && "Hide Message"}
              {resolveAction === "close_conversation" && "Close Conversation"}
              {resolveAction === "suspend_user" && "Suspend User"}
            </h3>
            <p style={{ color: "#6c757d", marginBottom: "20px" }}>
              {targetSummary(resolvingReport)}
            </p>

            <div className="mb-3">
              <label className="form-label" style={{ fontWeight: "600" }}>
                Note {resolveAction === "suspend_user" ? "(required)" : "(optional)"}
              </label>
              <textarea
                className="form-control"
                rows={3}
                value={resolveNote}
                onChange={(e) => setResolveNote(e.target.value)}
                placeholder={
                  resolveAction === "suspend_user"
                    ? "Reason for the suspension (shown to the user)."
                    : "Internal note for the audit trail."
                }
              />
            </div>

            {resolveError && (
              <div className="alert alert-danger py-2">{resolveError}</div>
            )}

            <div className="d-flex justify-content-end gap-2">
              <button
                className="btn btn-outline-secondary"
                onClick={() => setResolvingReport(null)}
                disabled={reportActionIds.has(resolvingReport.id)}
              >
                Cancel
              </button>
              <button
                className="btn btn-danger"
                onClick={handleConfirmResolve}
                disabled={reportActionIds.has(resolvingReport.id)}
              >
                {reportActionIds.has(resolvingReport.id)
                  ? "Working..."
                  : "Confirm"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================== Reject Verification Modal ======================== */}
      {rejectingVerification && (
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
              Reject Verification
            </h3>
            <p style={{ color: "#6c757d", marginBottom: "20px" }}>
              {rejectingVerification.user?.first_name}{" "}
              {rejectingVerification.user?.last_name} (
              {rejectingVerification.user?.email})
            </p>

            <div className="mb-3">
              <label className="form-label" style={{ fontWeight: "600" }}>
                Reason
              </label>
              <textarea
                className="form-control"
                rows={3}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Explain why this verification is being rejected."
              />
            </div>

            {rejectError && (
              <div className="alert alert-danger py-2">{rejectError}</div>
            )}

            <div className="d-flex justify-content-end gap-2">
              <button
                className="btn btn-outline-secondary"
                onClick={() => setRejectingVerification(null)}
                disabled={verificationActionIds.has(rejectingVerification.id)}
              >
                Cancel
              </button>
              <button
                className="btn btn-danger"
                onClick={handleConfirmReject}
                disabled={verificationActionIds.has(rejectingVerification.id)}
              >
                {verificationActionIds.has(rejectingVerification.id)
                  ? "Rejecting..."
                  : "Reject"}
              </button>
            </div>
          </div>
        </div>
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