import axiosClient from "../api/axiosClient";

/**
 * Fetch dashboard statistics for the current user.
 * Returns: { total, sale, rentPersonal, rentBusiness }
 */
export async function getDashboard() {
  const response = await axiosClient.get("/my-properties-stats");
  return response.data;
}