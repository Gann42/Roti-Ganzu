import type { Request, Response } from "express";

import { sendSuccess } from "../../utils/api-response.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { requireUser } from "../../utils/require-user.js";
import type {
  CreateUserInput,
  ResetUserPasswordInput,
  UpdateUserInput,
  UpdateUserStatusInput,
} from "./user.schema.js";
import { listUsersQuerySchema } from "./user.schema.js";
import {
  createUser,
  deleteUser,
  getUserById,
  listUsers,
  resetUserPassword,
  updateUser,
  updateUserStatus,
} from "./user.service.js";

function getIdParam(req: Request): string {
  const id = req.params.id;
  return Array.isArray(id) ? (id[0] ?? "") : (id ?? "");
}

export const listUsersHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const query = listUsersQuerySchema.parse(req.query);
    const result = await listUsers(query);

    return sendSuccess(res, {
      message: "Daftar pengguna berhasil diambil",
      data: result.users,
      meta: result.meta,
    });
  },
);

export const getUserByIdHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const user = await getUserById(getIdParam(req));

    return sendSuccess(res, {
      message: "Detail pengguna berhasil diambil",
      data: user,
    });
  },
);

export const createUserHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const actor = requireUser(req);
    const input = req.body as CreateUserInput;
    const created = await createUser(input, actor.id);

    return sendSuccess(res, {
      status: 201,
      message: "Pengguna baru berhasil ditambahkan",
      data: created,
    });
  },
);

export const updateUserHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const actor = requireUser(req);
    const input = req.body as UpdateUserInput;
    const updated = await updateUser(getIdParam(req), input, actor.id);

    return sendSuccess(res, {
      message: "Data pengguna berhasil diperbarui",
      data: updated,
    });
  },
);

export const updateUserStatusHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const actor = requireUser(req);
    const input = req.body as UpdateUserStatusInput;
    const updated = await updateUserStatus(
      getIdParam(req),
      input.isActive,
      actor.id,
    );

    return sendSuccess(res, {
      message: input.isActive
        ? "Akun pengguna berhasil diaktifkan"
        : "Akun pengguna berhasil dinonaktifkan",
      data: updated,
    });
  },
);

export const resetUserPasswordHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const actor = requireUser(req);
    const input = req.body as ResetUserPasswordInput;
    const updated = await resetUserPassword(
      getIdParam(req),
      input.password,
      actor.id,
    );

    return sendSuccess(res, {
      message: "Password pengguna berhasil diatur ulang",
      data: updated,
    });
  },
);

export const deleteUserHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const actor = requireUser(req);
    const deleted = await deleteUser(getIdParam(req), actor.id);

    return sendSuccess(res, {
      message: "Pengguna berhasil dihapus",
      data: deleted,
    });
  },
);
