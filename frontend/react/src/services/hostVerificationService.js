import axiosClient from "../api/axiosClient";

/**
 * The current user's host verification status (or null if never submitted).
 */
export async function getHostVerification() {
  const response = await axiosClient.get("/host-verification");
  return response.data;
}

/**
 * Submit (or resubmit) a host verification request.
 */
export async function submitHostVerification(payload) {
  const response = await axiosClient.post("/host-verification", payload);
  return response.data;
}

/**
 * Admin: list all host verification requests (pending first).
 */
export async function getHostVerifications() {
  const response = await axiosClient.get("/admin/host-verifications");
  return response.data;
}

/**
 * Admin: approve a verification request.
 */
export async function approveHostVerification(id) {
  const response = await axiosClient.post(`/admin/host-verifications/${id}/approve`);
  return response.data;
}

/**
 * Admin: reject a verification request with a reason.
 */
export async function rejectHostVerification(id, reason) {
  const response = await axiosClient.post(`/admin/host-verifications/${id}/reject`, {
    reason,
  });
  return response.data;
}