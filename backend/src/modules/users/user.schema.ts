import { z } from "zod";

export const userRoleSchema = z.enum(["ADMIN", "CASHIER"], {
  message: "Role harus ADMIN atau CASHIER",
});

export const listUsersQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  role: userRoleSchema.optional(),
  isActive: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(10),
});

export const createUserSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Nama pengguna minimal 2 karakter")
    .max(100, "Nama pengguna maksimal 100 karakter"),
  email: z
    .string()
    .trim()
    .min(1, "Email wajib diisi")
    .email("Format email tidak valid")
    .max(255, "Email terlalu panjang")
    .transform((val) => val.toLowerCase()),
  password: z
    .string()
    .min(8, "Password minimal 8 karakter")
    .max(100, "Password maksimal 100 karakter"),
  role: userRoleSchema.default("CASHIER"),
  isActive: z.boolean().default(true),
});

export const updateUserSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Nama pengguna minimal 2 karakter")
    .max(100, "Nama pengguna maksimal 100 karakter"),
  email: z
    .string()
    .trim()
    .min(1, "Email wajib diisi")
    .email("Format email tidak valid")
    .max(255, "Email terlalu panjang")
    .transform((val) => val.toLowerCase()),
  role: userRoleSchema,
  isActive: z.boolean().optional(),
});

export const updateUserStatusSchema = z.object({
  isActive: z.boolean({
    message: "Status aktif harus berupa boolean",
  }),
});

export const resetUserPasswordSchema = z.object({
  password: z
    .string()
    .min(8, "Password baru minimal 8 karakter")
    .max(100, "Password maksimal 100 karakter"),
});

export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;
export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
export type UpdateUserStatusInput = z.infer<typeof updateUserStatusSchema>;
export type ResetUserPasswordInput = z.infer<typeof resetUserPasswordSchema>;
