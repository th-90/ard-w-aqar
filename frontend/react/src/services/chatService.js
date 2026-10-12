import axiosClient from "../api/axiosClient";

/**
 * Chat service (renter ↔ host).
 *
 * All endpoints are auth-protected (auth:api) and rate-limited server-side
 * (chat-start / chat-send / chat-poll). The client never sends identity
 * fields — the server derives host_id/initiator_id/sender_id from the token.
 *
 * See audits/2026-10-12-api-designer-in-app-chat-contract.md.
 */

/**
 * Threads the current user opened (as the non-owner participant).
 *
 * @param {{ page?: number, per_page?: number }} params
 * @returns {Promise<{ data: Array, meta: Object }>}
 */
export async function getConversations(params = {}) {
  const response = await axiosClient.get("/conversations", { params });
  return response.data;
}

/**
 * Threads received on the current user's listings (as host).
 *
 * @param {{ page?: number, per_page?: number }} params
 * @returns {Promise<{ data: Array, meta: Object }>}
 */
export async function getHostConversations(params = {}) {
  const response = await axiosClient.get("/host-conversations", { params });
  return response.data;
}

/**
 * Unread message count across all the user's threads (badge poll).
 *
 * @returns {Promise<{ data: { unread_count: number } }>}
 */
export async function getUnreadCount() {
  const response = await axiosClient.get("/conversations/unread-count");
  return response.data;
}

/**
 * Start (or find) a thread about a listing. Idempotent: a repeat call returns
 * the existing thread with 200 instead of 201.
 *
 * @param {"sale"|"rent_personal"|"rent_business"} listableType
 * @param {number} listableId
 * @returns {Promise<{ message: string, data: Object }>}
 */
export async function startConversation(listableType, listableId) {
  const response = await axiosClient.post("/conversations", {
    listable_type: listableType,
    listable_id: listableId,
  });
  return response.data;
}

/**
 * A single thread header.
 *
 * @param {number} id
 * @returns {Promise<{ data: Object }>}
 */
export async function getConversation(id) {
  const response = await axiosClient.get(`/conversations/${id}`);
  return response.data;
}

/**
 * Cursor poll for a thread's messages.
 *
 * @param {number} id
 * @param {{ after?: number, limit?: number }} params
 * @returns {Promise<{ data: Array, meta: Object }>}
 */
export async function getMessages(id, params = {}) {
  const response = await axiosClient.get(`/conversations/${id}/messages`, {
    params,
  });
  return response.data;
}

/**
 * Send a message. Only `body` is sent — sender_id is server-derived.
 *
 * @param {number} id
 * @param {string} body
 * @returns {Promise<{ message: string, data: Object }>}
 */
export async function sendMessage(id, body) {
  const response = await axiosClient.post(`/conversations/${id}/messages`, {
    body,
  });
  return response.data;
}

/**
 * Mark a thread read. Omit lastReadMessageId to mark the whole thread read.
 *
 * @param {number} id
 * @param {number} [lastReadMessageId]
 * @returns {Promise<{ message: string, data: { unread_count: number } }>}
 */
export async function markConversationRead(id, lastReadMessageId) {
  const payload = lastReadMessageId
    ? { last_read_message_id: lastReadMessageId }
    : {};
  const response = await axiosClient.post(`/conversations/${id}/read`, payload);
  return response.data;
}

// =========================================
// Report & block (ROADMAP 12.8)
// =========================================

/**
 * Users the current account has blocked.
 *
 * @returns {Promise<{ data: Array }>}
 */
export async function getBlocks() {
  const response = await axiosClient.get("/blocks");
  return response.data;
}

/**
 * Block a user. Only available against someone you already share a thread
 * with; the server returns 404 otherwise (no user-existence oracle).
 *
 * @param {number} userId
 * @returns {Promise<{ message: string, data: { user_id: number } }>}
 */
export async function blockUser(userId) {
  const response = await axiosClient.post("/blocks", { user_id: userId });
  return response.data;
}

/**
 * Unblock a user. Idempotent.
 *
 * @param {number} userId
 * @returns {Promise<{ message: string }>}
 */
export async function unblockUser(userId) {
  const response = await axiosClient.delete(`/blocks/${userId}`);
  return response.data;
}

/**
 * Report a conversation, message, or user.
 *
 * @param {"conversation"|"message"|"user"} reportableType
 * @param {number} reportableId
 * @param {string} reason  spam | harassment | fraud_or_scam | inappropriate_content | other
 * @param {string} [details]  required when reason is "other"
 * @returns {Promise<{ message: string, data: { id: number, status: string } }>}
 */
export async function reportContent(reportableType, reportableId, reason, details) {
  const response = await axiosClient.post("/reports", {
    reportable_type: reportableType,
    reportable_id: reportableId,
    reason,
    ...(details ? { details } : {}),
  });
  return response.data;
}
