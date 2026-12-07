import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withAuth } from "@/lib/api/with-auth";
import { checkReadEndpointLimit } from "@/lib/rate-limit";

export const GET = withAuth(async (request: NextRequest) => {
  const rateLimitResult = await checkReadEndpointLimit(request);
  if (rateLimitResult) return rateLimitResult;

  try {
    const { searchParams } = new URL(request.url);
    const warehouseId = searchParams.get("warehouseId");

    const where = {
      transactionType: "PUTAWAY_PENDING",
      ...(warehouseId ? { toWarehouseId: warehouseId } : {}),
    } as const;

    const pendingTx = await prisma.lotTransaction.findMany({
      where,
      include: {
        inspection: {
          select: {
            id: true,
            inspectionNumber: true,
            status: true,
            result: true,
            quantityAccepted: true,
            quantityRejected: true,
          },
        },
        part: {
          select: {
            id: true,
            partNumber: true,
            name: true,
          },
        },
        fromWarehouse: { select: { id: true, code: true, name: true } },
        toWarehouse: { select: { id: true, code: true, name: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    const grouped = new Map<string, (typeof pendingTx)[number]>();
    for (const tx of pendingTx) {
      const key = `${tx.inspectionId || "none"}-${tx.toWarehouseId || "none"}-${tx.lotNumber}`;
      if (!grouped.has(key)) grouped.set(key, tx);
    }

    const rows = Array.from(grouped.values()).filter((tx) => tx.inspectionId).filter((tx) => tx.inspection?.status === "completed");

    return NextResponse.json({ data: rows });
  } catch {
    return NextResponse.json({ error: "Failed to load pending putaway tickets" }, { status: 500 });
  }
});
