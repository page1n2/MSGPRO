import { NextResponse } from "next/server";
import { z } from "zod";
import { withAuth } from "@/lib/api/with-auth";
import { prisma } from "@/lib/prisma";
import { ensureWarehouseByCode, legacyLocationCodeForWarehouse } from "@/lib/material-lots/service";

const returnSchema = z.object({
  qty: z.number().int().positive(),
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

  const parsed = returnSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: "Validation failed", details: parsed.error.issues }, { status: 400 });
  }

  const lot = await prisma.materialLot.findUnique({ where: { id } });
  if (!lot) return NextResponse.json({ success: false, error: "Material lot not found" }, { status: 404 });

  const rmWarehouse = await ensureWarehouseByCode("WH-MAIN", { name: "Main Warehouse", type: "MAIN" });
  const mainLegacyLocationCode = legacyLocationCodeForWarehouse(rmWarehouse.code);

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
    const nextQty = prevQty + parsed.data.qty;
    if (inv) {
      await tx.inventory.update({
        where: { id: inv.id },
        data: { quantity: nextQty, locationCode: mainLegacyLocationCode },
      });
    } else {
      await tx.inventory.create({
        data: {
          partId: lot.partId,
          warehouseId: rmWarehouse.id,
          lotNumber: lot.lotNumber,
          locationCode: mainLegacyLocationCode,
          quantity: parsed.data.qty,
          reservedQty: 0,
        },
      });
    }

    const nextLot = await tx.materialLot.update({
      where: { id: lot.id },
      data: {
        qtyOnHand: lot.qtyOnHand + parsed.data.qty,
        warehouseId: rmWarehouse.id,
        locationCode: mainLegacyLocationCode,
        status: "OK",
        updatedBy: session.user.id,
      },
    });

    await tx.lotTransaction.create({
      data: {
        lotNumber: lot.lotNumber,
        transactionType: "RETURNED",
        partId: lot.partId,
        quantity: parsed.data.qty,
        previousQty: prevQty,
        newQty: nextQty,
        toWarehouseId: rmWarehouse.id,
        fromLocation: parsed.data.station || parsed.data.productionLine || "LINE",
        toLocation: "WH-MAIN",
        userId: session.user.id,
        notes: parsed.data.notes || "Return unused material to raw material warehouse",
      },
    });

    return nextLot;
  });

  return NextResponse.json({ success: true, data: updated });
});
