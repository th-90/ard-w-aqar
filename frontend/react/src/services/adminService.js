import axiosClient from "../api/axiosClient";

/**
 * Get all users (admin/support only).
 */
export async function getAllUsers() {
  const response = await axiosClient.get("/admin/all-users");
  return response.data;
}

/**
 * Impersonate a user (admin/support only).
 * Returns a token for the target user.
 */
export async function impersonateUser(userId) {
  const response = await axiosClient.post(`/admin/impersonate/${userId}`);
  return response.data;
}

/**
 * Update a user's role (admin/super_admin only).
 */
export async function updateUserRole(userId, role) {
  const response = await axiosClient.put(`/admin/users/${userId}/role`, {
    role,
  });
  return response.data;
}

/**
 * Delete a user (super_admin only).
 */
export async function deleteUser(userId) {
  const response = await axiosClient.delete(`/admin/users/${userId}`);
  return response.data;
}
