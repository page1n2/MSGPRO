import { NextResponse } from "next/server";
import { z } from "zod";
import { withAuth } from "@/lib/api/with-auth";
import { prisma } from "@/lib/prisma";
import { ensureWarehouseByCode, legacyLocationCodeForWarehouse } from "@/lib/material-lots/service";

const iqcSchema = z.object({
  decision: z.enum(["PASS", "NG", "REJECT"]),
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

  const parsed = iqcSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: "Validation failed", details: parsed.error.issues }, { status: 400 });
  }

  const lot = await prisma.materialLot.findUnique({
    where: { id },
    include: { warehouse: { select: { code: true } } },
  });
  if (!lot) return NextResponse.json({ success: false, error: "Material lot not found" }, { status: 404 });
  if (lot.qtyOnHand <= 0) return NextResponse.json({ success: false, error: "Material lot is empty" }, { status: 400 });
  const isPendingInReceiving = lot.warehouse?.code === "WH-RECEIVING" && lot.status === "PENDING";
  if (!isPendingInReceiving) {
    return NextResponse.json(
      { success: false, error: "IQC decision is only allowed for lot in WH-RECEIVING with status PENDING" },
      { status: 400 }
    );
  }

  const receivingWh = await ensureWarehouseByCode("WH-RECEIVING", { name: "Receiving Area", type: "RECEIVING" });
  const okWh = await ensureWarehouseByCode("WH-MAIN", { name: "Main Warehouse", type: "RAW_MATERIAL" });
  const ngWh = await ensureWarehouseByCode("WH-QUARANTINE", { name: "Quarantine", type: "QUARANTINE" });
  const target = parsed.data.decision === "PASS" ? okWh : ngWh;
  const targetStatus = parsed.data.decision === "PASS" ? "OK" : parsed.data.decision;

  const qty = lot.qtyOnHand;

  const updated = await prisma.$transaction(async (tx) => {
    const srcInv = await tx.inventory.findUnique({
      where: {
        partId_warehouseId_lotNumber: {
          partId: lot.partId,
          warehouseId: receivingWh.id,
          lotNumber: lot.lotNumber,
        },
      },
    });
    const srcPrev = srcInv?.quantity ?? 0;
    if (srcPrev < qty) {
      throw new Error("Insufficient source inventory in pending IQC location");
    }

    if (srcInv && srcPrev === qty) {
      await tx.inventory.delete({ where: { id: srcInv.id } });
    } else if (srcInv) {
      await tx.inventory.update({ where: { id: srcInv.id }, data: { quantity: srcPrev - qty } });
    }

    const dstInv = await tx.inventory.findUnique({
      where: {
        partId_warehouseId_lotNumber: {
          partId: lot.partId,
          warehouseId: target.id,
          lotNumber: lot.lotNumber,
        },
      },
    });
    const dstPrev = dstInv?.quantity ?? 0;
    if (dstInv) {
      await tx.inventory.update({
        where: { id: dstInv.id },
        data: { quantity: dstPrev + qty, locationCode: legacyLocationCodeForWarehouse(target.code) },
      });
    } else {
      await tx.inventory.create({
        data: {
          partId: lot.partId,
          warehouseId: target.id,
          lotNumber: lot.lotNumber,
          locationCode: legacyLocationCodeForWarehouse(target.code),
          quantity: qty,
          reservedQty: 0,
        },
      });
    }

    await tx.lotTransaction.create({
      data: {
        lotNumber: lot.lotNumber,
        transactionType: "INSPECTED",
        partId: lot.partId,
        quantity: qty,
        previousQty: dstPrev,
        newQty: dstPrev + qty,
        fromWarehouseId: receivingWh.id,
        toWarehouseId: target.id,
        fromLocation: "WH-RECEIVING",
        toLocation: target.code,
        userId: session.user.id,
        notes: `IQC ${parsed.data.decision}`,
      },
    });

    const nextLot = await tx.materialLot.update({
      where: { id: lot.id },
      data: {
        warehouseId: target.id,
        locationCode: legacyLocationCodeForWarehouse(target.code),
        status: targetStatus,
        updatedBy: session.user.id,
        notes: parsed.data.notes ?? lot.notes,
      },
    });

    await tx.inspection.updateMany({
      where: {
        lotNumber: lot.lotNumber,
        partId: lot.partId,
        type: "RECEIVING",
        status: { not: "completed" },
      },
      data: {
        status: "completed",
        result: parsed.data.decision === "PASS" ? "PASS" : "FAIL",
        quantityInspected: qty,
        quantityAccepted: parsed.data.decision === "PASS" ? qty : 0,
        quantityRejected: parsed.data.decision === "PASS" ? 0 : qty,
        inspectedAt: new Date(),
      },
    });

    await tx.auditLog.create({
      data: {
        userId: session.user.id,
        action: "UPDATE",
        entityType: "MaterialLot",
        entityId: lot.id,
        entityName: lot.lotNumber,
        oldValues: { status: lot.status, locationCode: lot.locationCode },
        newValues: { status: targetStatus, warehouseCode: target.code, decision: parsed.data.decision },
      },
    });

    return nextLot;
  });

  return NextResponse.json({ success: true, data: updated });
});
