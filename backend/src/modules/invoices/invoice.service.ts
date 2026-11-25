import { randomBytes } from "node:crypto";

import { Prisma } from "../../generated/prisma/client.js";
import { recordActivity } from "../../lib/activity-log.js";
import { prisma } from "../../lib/prisma.js";
import { ApiError } from "../../utils/api-error.js";
import type {
  CreateInvoiceInput,
  ListInvoicesQuery,
} from "./invoice.schema.js";

const invoiceSummaryInclude = {
  reservation: {
    select: {
      id: true,
      reservationCode: true,
      checkInDate: true,
      checkOutDate: true,
      status: true,
      paidAmount: true,
      remainingAmount: true,
      guest: {
        select: {
          id: true,
          fullName: true,
          phone: true,
          email: true,
        },
      },
      room: {
        select: {
          id: true,
          roomNumber: true,
          roomType: {
            select: {
              name: true,
            },
          },
        },
      },
    },
  },
} satisfies Prisma.InvoiceInclude;

const invoiceDetailInclude = {
  reservation: {
    include: {
      guest: true,
      room: {
        include: {
          roomType: true,
        },
      },
      creator: {
        select: {
          id: true,
          name: true,
          role: true,
        },
      },
      payments: {
        orderBy: { paymentDate: "desc" },
        include: {
          creator: {
            select: { id: true, name: true, role: true },
          },
        },
      },
      additionalCharges: {
        orderBy: { createdAt: "asc" },
      },
    },
  },
} satisfies Prisma.InvoiceInclude;

function createInvoiceNumber() {
  const datePart = new Date().toISOString().slice(0, 10).replaceAll("-", "");
  const randomPart = randomBytes(3).toString("hex").toUpperCase();

  return `INV-${datePart}-${randomPart}`;
}

export async function listInvoices(query: ListInvoicesQuery) {
  const whereConditions: Prisma.InvoiceWhereInput[] = [];

  if (query.q) {
    const rawSearch = query.q;
    const phoneSearch = rawSearch.replace(/[\s().-]/g, "");

    whereConditions.push({
      OR: [
        { invoiceNumber: { contains: rawSearch, mode: "insensitive" } },
        {
          reservation: {
            reservationCode: { contains: rawSearch, mode: "insensitive" },
          },
        },
        {
          reservation: {
            guest: { fullName: { contains: rawSearch, mode: "insensitive" } },
          },
        },
        ...(phoneSearch
          ? [
              {
                reservation: {
                  guest: { phone: { contains: phoneSearch } },
                },
              },
            ]
          : []),
      ],
    });
  }

  if (query.reservationId) {
    whereConditions.push({ reservationId: query.reservationId });
  }

  if (query.startDate && query.endDate) {
    whereConditions.push({
      invoiceDate: {
        gte: new Date(query.startDate),
        lte: new Date(query.endDate),
      },
    });
  } else if (query.startDate) {
    whereConditions.push({
      invoiceDate: { gte: new Date(query.startDate) },
    });
  } else if (query.endDate) {
    whereConditions.push({
      invoiceDate: { lte: new Date(query.endDate) },
    });
  }

  const where: Prisma.InvoiceWhereInput =
    whereConditions.length > 0 ? { AND: whereConditions } : {};

  const [invoices, total] = await Promise.all([
    prisma.invoice.findMany({
      where,
      include: invoiceSummaryInclude,
      orderBy: [{ invoiceDate: "desc" }, { createdAt: "desc" }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    prisma.invoice.count({ where }),
  ]);

  return {
    invoices,
    meta: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    },
  };
}

export async function getInvoice(id: string) {
  const invoice = await prisma.invoice.findUnique({
    where: { id },
    include: invoiceDetailInclude,
  });

  if (!invoice) {
    throw ApiError.notFound("Invoice tidak ditemukan.");
  }

  return invoice;
}

export async function createInvoice(
  input: CreateInvoiceInput,
  actorId: string,
) {
  return prisma.$transaction(
    async (tx) => {
      const reservation = await tx.reservation.findUnique({
        where: { id: input.reservationId },
        include: {
          additionalCharges: true,
          invoice: true,
          guest: true,
        },
      });

      if (!reservation) {
        throw ApiError.notFound("Reservasi tidak ditemukan.");
      }

      if (reservation.status === "CANCELLED") {
        throw ApiError.badRequest(
          "Invoice tidak dapat diterbitkan untuk reservasi yang sudah dibatalkan.",
        );
      }

      if (reservation.invoice) {
        throw ApiError.conflict(
          `Reservasi ini sudah memiliki invoice (${reservation.invoice.invoiceNumber}).`,
        );
      }

      // Hitung total biaya tambahan (additional charges)
      let additionalChargesTotal = new Prisma.Decimal(0);
      for (const charge of reservation.additionalCharges) {
        additionalChargesTotal = additionalChargesTotal.add(charge.totalPrice);
      }

      const subtotal = reservation.subtotal;
      const discount = reservation.discount;
      const tax = reservation.tax;
      const totalAmount = subtotal
        .sub(discount)
        .add(tax)
        .add(additionalChargesTotal);

      const invoice = await tx.invoice.create({
        data: {
          invoiceNumber: createInvoiceNumber(),
          reservationId: reservation.id,
          invoiceDate: new Date(),
          subtotal,
          discount,
          tax,
          additionalCharges: additionalChargesTotal,
          totalAmount,
        },
        include: invoiceDetailInclude,
      });

      await recordActivity(tx, {
        userId: actorId,
        action: "CREATE_INVOICE",
        description: `Invoice ${invoice.invoiceNumber} diterbitkan untuk reservasi ${reservation.reservationCode} (${reservation.guest.fullName}).`,
        entity: "invoice",
        entityId: invoice.id,
      });

      return invoice;
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      maxWait: 5_000,
      timeout: 15_000,
    },
  );
}

