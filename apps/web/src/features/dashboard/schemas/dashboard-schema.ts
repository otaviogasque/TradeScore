import { z } from 'zod';

export const DashboardFilterSchema = z.object({
  startDate: z.string().optional(),
  endDate: z.string().optional(),
});

export type DashboardFilter = z.infer<typeof DashboardFilterSchema>;
