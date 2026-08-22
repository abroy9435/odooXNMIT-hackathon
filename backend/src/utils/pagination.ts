import { z } from 'zod';

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  // Capped so a client cannot ask for an unbounded page and stall the database.
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type Pagination = z.infer<typeof paginationSchema>;

export const toSkipTake = ({ page, limit }: Pagination) => ({
  skip: (page - 1) * limit,
  take: limit,
});

export interface PageMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export const buildMeta = ({ page, limit }: Pagination, total: number): PageMeta => ({
  page,
  limit,
  total,
  totalPages: Math.max(1, Math.ceil(total / limit)),
});

export const paginated = <T>(data: T[], pagination: Pagination, total: number) => ({
  data,
  meta: buildMeta(pagination, total),
});
