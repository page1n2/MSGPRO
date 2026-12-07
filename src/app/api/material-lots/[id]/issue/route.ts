import { NextResponse } from "next/server";
import { z } from "zod";
import { withAuth } from "@/lib/api/with-auth";
import { prisma } from "@/lib/prisma";
import { ensureWarehouseByCode } from "@/lib/material-lots/service";

const issueSchema = z.object({
  qty: z.number().int().positive(),
  workOrderId: z.string().optional(),
  productionLine: z.string().optional(),
  station: z.string().optional(),
  notes: z.string().max(500).optional(),
});

export const POST = withAuth(async (request, context, session) => {
  const { id } = await context.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: "Invalid JSON body" }, { status: 400 });
  }
  const parsed = issueSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: "Validation failed", details: parsed.error.issues }, { status: 400 });
  }

  const lot = await prisma.materialLot.findUnique({
    where: { id },
    include: { warehouse: { select: { code: true } } },
  });
  if (!lot) return NextResponse.json({ success: false, error: "Material lot not found" }, { status: 404 });
  const isOkInMain = lot.warehouse?.code === "WH-MAIN" && lot.status === "OK";
  if (!isOkInMain) {
    return NextResponse.json({ success: false, error: "Only OK lot in WH-MAIN can be issued to line" }, { status: 400 });
  }
  if (parsed.data.qty > lot.qtyOnHand) {
    return NextResponse.json({ success: false, error: "Issue quantity exceeds lot on-hand" }, { status: 400 });
  }

  const rmWarehouse = await ensureWarehouseByCode("WH-MAIN", { name: "Main Warehouse", type: "MAIN" });

  const updated = await prisma.$transaction(async (tx) => {
    const inv = await tx.inventory.findUnique({
      where: {
        partId_warehouseId_lotNumber: {
          partId: lot.partId,
          warehouseId: rmWarehouse.id,
          lotNumber: lot.lotNumber,
        },
      },
    });
    const prevQty = inv?.quantity ?? 0;
    if (prevQty < parsed.data.qty) {
      throw new Error("Insufficient inventory for issue");
    }
    const nextQty = prevQty - parsed.data.qty;
    if (nextQty === 0 && inv) {
      await tx.inventory.delete({ where: { id: inv.id } });
    } else if (inv) {
      await tx.inventory.update({ where: { id: inv.id }, data: { quantity: nextQty } });
    }

    const lotNextQty = lot.qtyOnHand - parsed.data.qty;
    const nextLot = await tx.materialLot.update({
      where: { id: lot.id },
      data: {
        qtyOnHand: lotNextQty,
        updatedBy: session.user.id,
      },
    });

    await tx.lotTransaction.create({
      data: {
        lotNumber: lot.lotNumber,
        transactionType: "ISSUED",
        partId: lot.partId,
        quantity: parsed.data.qty,
        previousQty: prevQty,
        newQty: nextQty,
        workOrderId: parsed.data.workOrderId || null,
        fromWarehouseId: rmWarehouse.id,
        fromLocation: "WH-MAIN",
        toLocation: parsed.data.station || parsed.data.productionLine || "LINE",
        userId: session.user.id,
        notes: parsed.data.notes || "Issue lot to line",
      },
    });

    await tx.auditLog.create({
      data: {
        userId: session.user.id,
        action: "UPDATE",
        entityType: "MaterialLot",
        entityId: lot.id,
        entityName: lot.lotNumber,
        oldValues: { qtyOnHand: lot.qtyOnHand },
        newValues: { qtyOnHand: lotNextQty, issuedQty: parsed.data.qty },
      },
    });

    return nextLot;
  });

  return NextResponse.json({ success: true, data: updated });
});
