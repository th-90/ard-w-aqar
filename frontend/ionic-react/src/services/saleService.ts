import axiosClient from '../api/axiosClient'
import type { PaginatedData, Property } from '../types'

export async function getSales(params: Record<string, unknown> = {}): Promise<PaginatedData<Property>> {
  const response = await axiosClient.get('/sales', { params })
  return response.data
}

export async function getLatestSales(limit = 6): Promise<PaginatedData<Property>> {
  const response = await axiosClient.get('/sales', { params: { limit } })
  return response.data
}

export async function getSale(id: number): Promise<Property> {
  const response = await axiosClient.get(`/sales/${id}`)
  return response.data.data
}

export async function getMySales(params: Record<string, unknown> = {}): Promise<PaginatedData<Property>> {
  const response = await axiosClient.get('/my-sales', { params })
  return response.data
}

export async function createSale(saleData: Record<string, unknown>): Promise<Property> {
  const response = await axiosClient.post('/sales', saleData)
  return response.data.data
}

export async function updateSale(saleId: number, saleData: Record<string, unknown>): Promise<Property> {
  const response = await axiosClient.put(`/sales/${saleId}`, saleData)
  return response.data.data
}

export async function deleteSale(saleId: number): Promise<void> {
  await axiosClient.delete(`/sales/${saleId}`)
}

export async function getMyPropertiesStats(): Promise<{
  total: number
  sale: number
  rentPersonal: number
  rentBusiness: number
}> {
  const response = await axiosClient.get('/my-properties-stats')
  return response.data
}