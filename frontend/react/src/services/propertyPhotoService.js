import axiosClient from "../api/axiosClient";
import { validateImageFiles } from "./imageValidation";

/**
 * Upload photos for a listing.
 *
 * @param {string} type - 'sale' | 'rent-personal' | 'rent-business'
 * @param {number} id - The listing ID
 * @param {File[]} photos - Array of File objects
 * @param {number} primaryIndex - Index of the photo to mark as primary
 */
export async function uploadPhotos(type, id, photos, primaryIndex = null) {
  const { errors } = await validateImageFiles(photos, "property");

  if (errors.length > 0) {
    throw new Error(errors.join(" "));
  }

  const formData = new FormData();
  formData.append("type", type);
  formData.append("id", id);

  photos.forEach((file, index) => {
    formData.append(`photos[${index}]`, file);
  });

  if (primaryIndex !== null && primaryIndex !== undefined) {
    formData.append("primary_index", primaryIndex);
  }

  const response = await axiosClient.post("/photos/upload", formData, {
    headers: {
      "Content-Type": "multipart/form-data",
    },
  });

  return response.data;
}

/**
 * Delete a single photo.
 */
export async function deletePhoto(photoId) {
  const response = await axiosClient.delete(`/photos/${photoId}`);
  return response.data;
}

/**
 * Set a photo as the primary/display photo.
 */
export async function setPrimaryPhoto(photoId) {
  const response = await axiosClient.post(`/photos/${photoId}/primary`);
  return response.data;
}
