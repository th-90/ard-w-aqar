import axiosClient from "../api/axiosClient";

/**
 * Admin moderation service (ROADMAP 12.8).
 *
 * The queue is readable by staff (admin/support/super_admin); resolving a
 * report and suspending a user are admin/super_admin only. The server enforces
 * both — these wrappers do not gate anything.
 */

/**
 * The moderation queue, open reports first.
 *
 * @param {{ status?: "open"|"dismissed"|"actioned", page?: number }} params
 * @returns {Promise<{ data: Array, meta: Object }>}
 */
export async function getReports(params = {}) {
  const response = await axiosClient.get("/admin/reports", { params });
  return response.data;
}

/**
 * Resolve a report.
 *
 * @param {number} id
 * @param {"dismiss"|"hide_message"|"close_conversation"} action
 * @param {string} [note]
 * @returns {Promise<{ message: string, data: Object }>}
 */
export async function resolveReport(id, action, note) {
  const response = await axiosClient.post(`/admin/reports/${id}/resolve`, {
    action,
    ...(note ? { note } : {}),
  });
  return response.data;
}

/**
 * Suspend a user. Revokes their tokens server-side.
 *
 * @param {number} userId
 * @param {string} reason
 * @returns {Promise<{ message: string }>}
 */
export async function suspendUser(userId, reason) {
  const response = await axiosClient.post(`/admin/users/${userId}/suspend`, {
    reason,
  });
  return response.data;
}

/**
 * Lift a suspension.
 *
 * @param {number} userId
 * @returns {Promise<{ message: string }>}
 */
export async function unsuspendUser(userId) {
  const response = await axiosClient.delete(`/admin/users/${userId}/suspend`);
  return response.data;
}
