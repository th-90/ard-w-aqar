import axiosClient from "../api/axiosClient";
import { getToken } from "../api/axiosClient";

/*
|--------------------------------------------------------------------------
| READ (GET ALL)
|--------------------------------------------------------------------------
*/

export async function getSales(params = {}) {
    const response = await axiosClient.get("/sales", { params });
    return response.data;
}

/*
|--------------------------------------------------------------------------
| READ (GET LATEST)
|--------------------------------------------------------------------------
*/

export async function getLatestSales(limit = 6) {
    const response = await axiosClient.get("/sales", {
        params: { limit }
    });
    return response.data;
}

/*
|--------------------------------------------------------------------------
| READ (GET MY SALES)
|--------------------------------------------------------------------------
*/

export async function getMySales(params = {}) {
    const response = await axiosClient.get("/my-sales", { params });
    return response.data;
}

/*
|--------------------------------------------------------------------------
| CREATE
|--------------------------------------------------------------------------
*/

export async function createSale(saleData) {
    const response = await axiosClient.post("/sales", saleData);
    return response.data;
}

/*
|--------------------------------------------------------------------------
| UPDATE
|--------------------------------------------------------------------------
*/

export async function updateSale(saleId, saleData) {
    const response = await axiosClient.put(`/sales/${saleId}`, saleData);
    return response.data;
}

/*
|--------------------------------------------------------------------------
| DELETE
|--------------------------------------------------------------------------
*/

export async function deleteSale(saleId) {
    await axiosClient.delete(`/sales/${saleId}`);
}

/*
|--------------------------------------------------------------------------
| STATS
|--------------------------------------------------------------------------
*/

export async function getMyPropertiesStats() {
    const response = await axiosClient.get("/my-properties-stats");
    return response.data;
}

/*
|--------------------------------------------------------------------------
| AUTH STATE
|--------------------------------------------------------------------------
*/

export function isLoggedIn() {
    return getToken() !== null;
}