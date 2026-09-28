import axiosClient from "../api/axiosClient";
import { getToken } from "../api/axiosClient";

/*
|--------------------------------------------------------------------------
| RENT PERSONAL
|--------------------------------------------------------------------------
|
| Similar to Airbnb/Booking - individuals or groups
| Can be short-term or long-term
|
*/

export async function getPersonalRentals(params = {}) {
  const response = await axiosClient.get("/rent-personal", { params });
  return response.data;
}

export async function getLatestPersonalRentals(limit = 6) {
  const response = await axiosClient.get("/rent-personal", {
    params: { limit },
  });
  return response.data;
}

export async function getMyPersonalRentals(params = {}) {
  const response = await axiosClient.get("/my-rent-personal", { params });
  return response.data;
}

export async function createPersonalRental(rentalData) {
  const response = await axiosClient.post("/rent-personal", rentalData);
  return response.data;
}

export async function updatePersonalRental(rentalId, rentalData) {
  const response = await axiosClient.put(
    `/rent-personal/${rentalId}`,
    rentalData,
  );
  return response.data;
}

export async function deletePersonalRental(rentalId) {
  await axiosClient.delete(`/rent-personal/${rentalId}`);
}

/*
|--------------------------------------------------------------------------
| RENT BUSINESS
|--------------------------------------------------------------------------
|
| Business rentals:
| - Short-term: pop-up businesses
| - Long-term: office space
|
*/

export async function getBusinessRentals(params = {}) {
  const response = await axiosClient.get("/rent-business", { params });
  return response.data;
}

export async function getLatestBusinessRentals(limit = 6) {
  const response = await axiosClient.get("/rent-business", {
    params: { limit },
  });
  return response.data;
}

export async function getMyBusinessRentals(params = {}) {
  const response = await axiosClient.get("/my-rent-business", { params });
  return response.data;
}

export async function createBusinessRental(rentalData) {
  const response = await axiosClient.post("/rent-business", rentalData);
  return response.data;
}

export async function updateBusinessRental(rentalId, rentalData) {
  const response = await axiosClient.put(
    `/rent-business/${rentalId}`,
    rentalData,
  );
  return response.data;
}

export async function deleteBusinessRental(rentalId) {
  await axiosClient.delete(`/rent-business/${rentalId}`);
}

/*
|--------------------------------------------------------------------------
| COMBINED RENTALS (for dashboard "My Properties" combined view)
|--------------------------------------------------------------------------
|
| Fetch both personal and business rentals for the current user
| combined into a single list — used by the dashboard.
|
*/

export async function getMyAllRentals(params = {}) {
  try {
    const personalPromise = axiosClient.get("/my-rent-personal", { params });
    const businessPromise = axiosClient.get("/my-rent-business", { params });

    const results = await Promise.allSettled([
      personalPromise,
      businessPromise,
    ]);

    const personalData =
      results[0].status === "fulfilled" ? results[0].value.data.data || [] : [];
    const businessData =
      results[1].status === "fulfilled" ? results[1].value.data.data || [] : [];

    // Add unique keys to prevent React key collisions
    const personalWithKey = personalData.map((item) => ({
      ...item,
      _key: `personal-${item.id}`,
    }));
    const businessWithKey = businessData.map((item) => ({
      ...item,
      _key: `business-${item.id}`,
    }));

    // Combine and merge
    const combined = [...personalWithKey, ...businessWithKey];

    // Sort by created_at descending
    combined.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

    return {
      data: combined,
      meta: {
        total: combined.length,
        last_page: 1,
      },
    };
  } catch (error) {
    console.error("Failed to fetch my rentals:", error);
    return { data: [], meta: { total: 0, last_page: 1 } };
  }
}

/*
|--------------------------------------------------------------------------
| AUTH STATE
|--------------------------------------------------------------------------
*/

export function isLoggedIn() {
  return getToken() !== null;
}