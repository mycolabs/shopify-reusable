export type PaginationParams = {
  page: number;
  pageSize: number;
};

export type PaginationMeta = {
  total: number;
  totalPages: number;
  page: number;
  pageSize: number;
};

export function computePaginationMeta(
  total: number,
  page: number,
  pageSize: number
): PaginationMeta {
  return {
    total,
    totalPages: Math.ceil(total / pageSize) || 1,
    page,
    pageSize,
  };
}

export function getOffset(page: number, pageSize: number): number {
  return (page - 1) * pageSize;
}

