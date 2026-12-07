import { NextResponse } from "next/server";
import { withAuth } from "@/lib/api/with-auth";
import { prisma } from "@/lib/prisma";
import { ensureWarehouseByCode, legacyLocationCodeForWarehouse } from "@/lib/material-lots/service";

export const POST = withAuth(async (_request, context, session) => {
  const { id } = await context.params;

  const inspection = await prisma.inspection.findUnique({ where: { id } });
  if (!inspection) {
    return NextResponse.json({ success: false, error: "Inspection not found" }, { status: 404 });
  }
  if (inspection.type !== "RECEIVING" || inspection.status !== "completed") {
    return NextResponse.json({ success: false, error: "Inspection must be completed RECEIVING" }, { status: 400 });
  }
  if (!inspection.partId) {
    return NextResponse.json({ success: false, error: "Inspection has no partId" }, { status: 400 });
  }

  const acceptedQty = inspection.quantityAccepted ?? 0;
  const rejectedQty = inspection.quantityRejected ?? 0;
  const lotNumber = inspection.lotNumber || `INS-${inspection.inspectionNumber}`;

  const confirmedTx = await prisma.lotTransaction.count({
    where: { inspectionId: inspection.id, transactionType: "PUTAWAY_CONFIRMED" },
  });
  if (confirmedTx > 0) {
    return NextResponse.json({ success: false, error: "Putaway already confirmed" }, { status: 409 });
  }

  const waitingIqcWh = await ensureWarehouseByCode("WH-RECEIVING", { name: "Receiving Area", type: "RECEIVING" });
  const mainWh = await ensureWarehouseByCode("WH-MAIN", { name: "Main Warehouse", type: "MAIN" });
  const scrapWh = await ensureWarehouseByCode("WH-SCRAP", { name: "Scrap Warehouse", type: "SCRAP" });

  const result = await prisma.$transaction(async (tx) => {
    const sourceInv = await tx.inventory.findUnique({
      where: {
        partId_warehouseId_lotNumber: {
          partId: inspection.partId!,
          warehouseId: waitingIqcWh.id,
          lotNumber,
        },
      },
    });

    const totalMove = Math.max(0, acceptedQty) + Math.max(0, rejectedQty);
    if (!sourceInv || sourceInv.quantity < totalMove) {
      throw new Error("Insufficient inventory in Cho IQC");
    }

    if (acceptedQty > 0) {
      const mainInv = await tx.inventory.findUnique({
        where: {
          partId_warehouseId_lotNumber: {
            partId: inspection.partId!,
            warehouseId: mainWh.id,
            lotNumber,
          },
        },
      });
      const prev = mainInv?.quantity ?? 0;
      if (mainInv) {
        await tx.inventory.update({
          where: { id: mainInv.id },
          data: { quantity: prev + acceptedQty, locationCode: legacyLocationCodeForWarehouse(mainWh.code) },
        });
      } else {
        await tx.inventory.create({
          data: {
            partId: inspection.partId!,
            warehouseId: mainWh.id,
            lotNumber,
            locationCode: legacyLocationCodeForWarehouse(mainWh.code),
            quantity: acceptedQty,
            reservedQty: 0,
          },
        });
      }
      await tx.lotTransaction.create({
        data: {
          lotNumber,
          transactionType: "PUTAWAY_CONFIRMED",
          partId: inspection.partId!,
          quantity: acceptedQty,
          previousQty: prev,
          newQty: prev + acceptedQty,
          inspectionId: inspection.id,
          fromWarehouseId: waitingIqcWh.id,
          toWarehouseId: mainWh.id,
          fromLocation: waitingIqcWh.code,
          toLocation: mainWh.code,
          userId: session.user?.id || "system",
          notes: `Confirm putaway accepted for ${inspection.inspectionNumber}`,
        },
      });
    }

    if (rejectedQty > 0) {
      const scrapInv = await tx.inventory.findUnique({
        where: {
          partId_warehouseId_lotNumber: {
            partId: inspection.partId!,
            warehouseId: scrapWh.id,
            lotNumber,
          },
        },
      });
      const prev = scrapInv?.quantity ?? 0;
      if (scrapInv) {
        await tx.inventory.update({
          where: { id: scrapInv.id },
          data: { quantity: prev + rejectedQty, locationCode: legacyLocationCodeForWarehouse(scrapWh.code) },
        });
      } else {
        await tx.inventory.create({
          data: {
            partId: inspection.partId!,
            warehouseId: scrapWh.id,
            lotNumber,
            locationCode: legacyLocationCodeForWarehouse(scrapWh.code),
            quantity: rejectedQty,
            reservedQty: 0,
          },
        });
      }
      await tx.lotTransaction.create({
        data: {
          lotNumber,
          transactionType: "PUTAWAY_CONFIRMED",
          partId: inspection.partId!,
          quantity: rejectedQty,
          previousQty: prev,
          newQty: prev + rejectedQty,
          inspectionId: inspection.id,
          fromWarehouseId: waitingIqcWh.id,
          toWarehouseId: scrapWh.id,
          fromLocation: waitingIqcWh.code,
          toLocation: scrapWh.code,
          userId: session.user?.id || "system",
          notes: `Confirm putaway rejected for ${inspection.inspectionNumber}`,
        },
      });
    }

    const nextQty = sourceInv.quantity - totalMove;
    if (nextQty <= 0) {
      await tx.inventory.delete({ where: { id: sourceInv.id } });
    } else {
      await tx.inventory.update({
        where: { id: sourceInv.id },
        data: { quantity: nextQty, locationCode: legacyLocationCodeForWarehouse(waitingIqcWh.code) },
      });
    }

    return { moved: totalMove, acceptedQty, rejectedQty, lotNumber };
  });

  return NextResponse.json({ success: true, data: result });
});
