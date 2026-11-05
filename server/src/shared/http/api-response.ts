export interface Pagination {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface ListResponse<T> {
  data: T[];
  pagination: Pagination;
}

export interface SingleResponse<T> {
  data: T;
}

export interface MutationResponse<T> {
  data: T;
  message?: string;
}

export function createListResponse<T>(data: T[], pagination: Pagination): ListResponse<T> {
  return { data, pagination };
}

export function createSingleResponse<T>(data: T): SingleResponse<T> {
  return { data };
}

export function createMutationResponse<T>(data: T, message?: string): MutationResponse<T> {
  return { data, message };
}