import axiosClient from "../api/axiosClient";
import { validateImageFiles } from "./imageValidation";

/**
 * Get a user's public profile (requires auth).
 */
export async function getUserProfile(userId) {
  const response = await axiosClient.get(`/users/${userId}/profile`);
  return response.data.data;
}

/**
 * Get a user's public listings (no auth required).
 */
export async function getUserListings(userId, params = {}) {
  const response = await axiosClient.get(`/users/${userId}/listings`, { params });
  return response.data;
}

/**
 * Update the current user's own profile.
 */
export async function updateMyProfile(data) {
  const response = await axiosClient.put("/auth/profile", data);
  return response.data;
}

/**
 * Upload the current user's profile picture.
 */
export async function uploadProfilePicture(file) {
  const { errors } = await validateImageFiles([file], "profile");

  if (errors.length > 0) {
    throw new Error(errors.join(" "));
  }

  const formData = new FormData();
  formData.append("picture", file);

  const response = await axiosClient.post("/profile-picture", formData, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return response.data;
}

/**
 * Delete the current user's profile picture.
 */
export async function deleteProfilePicture() {
  const response = await axiosClient.delete("/profile-picture");
  return response.data;
}