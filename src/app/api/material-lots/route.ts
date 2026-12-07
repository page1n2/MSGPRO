import { NextResponse } from "next/server";
import { z } from "zod";
import { withAuth } from "@/lib/api/with-auth";
import { prisma } from "@/lib/prisma";
import { generateInspectionNumber } from "@/lib/quality/inspection-engine";
import {
  ensureWarehouseByCode,
  inferFlowStatusFromWarehouseCode,
  legacyLocationCodeForWarehouse,
} from "@/lib/material-lots/service";
import { generateAndLinkQR } from "@/lib/qr/qr-management-service";

const receiveSchema = z.object({
  partId: z.string().min(1),
  poId: z.string().min(1),
  poLineId: z.string().optional(),
  lotNumber: z.string().min(1).optional(),
  qty: z.number().int().positive(),
  receivedDate: z.string().optional(),
  notes: z.string().max(500).optional(),
});

export const POST = withAuth(async (request, _context, session) => {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = receiveSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: "Validation failed", details: parsed.error.issues }, { status: 400 });
  }

  const data = parsed.data;

  const [part, po] = await Promise.all([
    prisma.part.findUnique({ where: { id: data.partId }, select: { id: true, partNumber: true, name: true } }),
    prisma.purchaseOrder.findUnique({ where: { id: data.poId }, select: { id: true, poNumber: true, status: true } }),
  ]);

  if (!part) return NextResponse.json({ success: false, error: "Part not found" }, { status: 404 });
  if (!po) return NextResponse.json({ success: false, error: "PO not found" }, { status: 404 });

  const lotNumber = data.lotNumber || `LOT-${po.poNumber}-${Date.now()}`;
  const mainWh = await ensureWarehouseByCode("WH-MAIN", { name: "Main Warehouse", type: "MAIN" });
  const receivingWh = await ensureWarehouseByCode("WH-RECEIVING", { name: "Receiving Area", type: "RECEIVING" });
  const receiveAt = data.receivedDate ? new Date(data.receivedDate) : new Date();

  const result = await prisma.$transaction(async (tx) => {
    const lot = await tx.materialLot.create({
      data: {
        lotNumber,
        partId: data.partId,
        poId: data.poId,
        poLineId: data.poLineId || null,
        qtyReceived: data.qty,
        qtyOnHand: data.qty,
        locationCode: legacyLocationCodeForWarehouse(receivingWh.code),
        status: "PENDING",
        warehouseId: receivingWh.id,
        receivedDate: receiveAt,
        notes: data.notes || null,
        createdBy: session.user.id,
        updatedBy: session.user.id,
      },
    });

    // Step 1: Receive from PO into WH-MAIN
    const mainInv = await tx.inventory.findUnique({
      where: {
        partId_warehouseId_lotNumber: {
          partId: data.partId,
          warehouseId: mainWh.id,
          lotNumber,
        },
      },
    });
    const mainPrevQty = mainInv?.quantity ?? 0;
    let mainInvId: string;
    if (mainInv) {
      await tx.inventory.update({
        where: { id: mainInv.id },
        data: { quantity: mainPrevQty + data.qty, locationCode: legacyLocationCodeForWarehouse(mainWh.code) },
      });
      mainInvId = mainInv.id;
    } else {
      const createdMainInv = await tx.inventory.create({
        data: {
          partId: data.partId,
          warehouseId: mainWh.id,
          lotNumber,
          locationCode: legacyLocationCodeForWarehouse(mainWh.code),
          quantity: data.qty,
          reservedQty: 0,
        },
      });
      mainInvId = createdMainInv.id;
    }

    // Step 2: Transfer lot from WH-MAIN -> WH-RECEIVING for IQC
    const receivingInv = await tx.inventory.findUnique({
      where: {
        partId_warehouseId_lotNumber: {
          partId: data.partId,
          warehouseId: receivingWh.id,
          lotNumber,
        },
      },
    });
    const receivingPrevQty = receivingInv?.quantity ?? 0;
    if (receivingInv) {
      await tx.inventory.update({
        where: { id: receivingInv.id },
        data: { quantity: receivingPrevQty + data.qty, locationCode: legacyLocationCodeForWarehouse(receivingWh.code) },
      });
    } else {
      await tx.inventory.create({
        data: {
          partId: data.partId,
          warehouseId: receivingWh.id,
          lotNumber,
          locationCode: legacyLocationCodeForWarehouse(receivingWh.code),
          quantity: data.qty,
          reservedQty: 0,
        },
      });
    }
    await tx.inventory.update({ where: { id: mainInvId }, data: { quantity: mainPrevQty } });

    await tx.lotTransaction.create({
      data: {
        lotNumber,
        transactionType: "RECEIVED",
        partId: data.partId,
        quantity: data.qty,
        previousQty: mainPrevQty,
        newQty: mainPrevQty + data.qty,
        poId: data.poId,
        toWarehouseId: mainWh.id,
        toLocation: "WH-MAIN",
        userId: session.user.id,
        notes: "Receive from supplier into WH-MAIN",
      },
    });

    await tx.lotTransaction.create({
      data: {
        lotNumber,
        transactionType: "INSPECTED",
        partId: data.partId,
        quantity: data.qty,
        previousQty: receivingPrevQty,
        newQty: receivingPrevQty + data.qty,
        fromWarehouseId: mainWh.id,
        toWarehouseId: receivingWh.id,
        fromLocation: "WH-MAIN",
        toLocation: "WH-RECEIVING",
        userId: session.user.id,
        notes: "Move lot to WH-RECEIVING for IQC",
      },
    });

    const inspectionNumber = await generateInspectionNumber("RECEIVING");
    const inspection = await tx.inspection.create({
      data: {
        inspectionNumber,
        type: "RECEIVING",
        sourceType: "PO",
        status: "pending",
        partId: data.partId,
        poLineId: data.poLineId || null,
        lotNumber,
        quantityReceived: data.qty,
        quantityInspected: 0,
        quantityAccepted: 0,
        quantityRejected: 0,
        inspectedBy: session.user.id,
        warehouseId: receivingWh.id,
        notes: "Auto-created from material lot receiving",
      },
    });

    await tx.auditLog.create({
      data: {
        userId: session.user.id,
        action: "CREATE",
        entityType: "MaterialLot",
        entityId: lot.id,
        entityName: lot.lotNumber,
        newValues: {
          partId: lot.partId,
          poId: lot.poId,
          qtyReceived: lot.qtyReceived,
          locationCode: lot.locationCode,
          status: lot.status,
        },
      },
    });

    return { lot, inspection };
  });

  const qr = await generateAndLinkQR({
    entityType: "MATERIAL_LOT",
    entityId: result.lot.id,
    metadata: { lotNumber: result.lot.lotNumber },
    user: session.user,
  });

  return NextResponse.json({
    success: true,
    data: {
      ...result,
      qr: {
        qrDataUrl: qr.qrDataUrl,
        qrPayload: qr.payload,
        barcodeValue: qr.linked.barcodeValue,
      },
    },
  }, { status: 201 });
});

export const GET = withAuth(async (request) => {
  const { searchParams } = new URL(request.url);
  const partId = searchParams.get("partId");
  const partNumber = searchParams.get("partNumber");
  const lotNumber = searchParams.get("lot");
  const locationCode = searchParams.get("location");
  const warehouseId = searchParams.get("warehouseId");
  const status = searchParams.get("status");

  if (warehouseId || locationCode) {
    const inventoryWhere: Record<string, unknown> = {
      lotNumber: { not: null },
      quantity: { gt: 0 },
    };

    if (warehouseId) inventoryWhere.warehouseId = warehouseId;
    if (partId) inventoryWhere.partId = partId;
    if (lotNumber) inventoryWhere.lotNumber = { contains: lotNumber, mode: "insensitive" };
    if (locationCode) {
      if (locationCode.startsWith("WH-")) {
        inventoryWhere.warehouse = { code: locationCode };
      } else {
        inventoryWhere.locationCode = locationCode;
      }
    }
    if (partNumber) {
      inventoryWhere.part = {
        partNumber: { contains: partNumber, mode: "insensitive" },
      };
    }

    const inventoryLots = await prisma.inventory.findMany({
      where: inventoryWhere,
      include: {
        part: { select: { id: true, partNumber: true, name: true, unit: true } },
        warehouse: { select: { id: true, code: true, name: true } },
      },
      orderBy: { updatedAt: "desc" },
    });

    const lotNumbers = inventoryLots
      .map((item) => item.lotNumber)
      .filter((value): value is string => Boolean(value));

    const materialLots = lotNumbers.length
      ? await prisma.materialLot.findMany({
          where: { lotNumber: { in: lotNumbers } },
          include: {
            purchaseOrder: { select: { id: true, poNumber: true } },
          },
        })
      : [];
    const materialLotByNumber = new Map(materialLots.map((item) => [item.lotNumber, item]));

    let lots = inventoryLots.map((item) => {
      const materialLot = item.lotNumber ? materialLotByNumber.get(item.lotNumber) : null;
      const flowStatus = inferFlowStatusFromWarehouseCode(item.warehouse.code, materialLot?.status);

      return {
        id: materialLot?.id || item.id,
        lotNumber: item.lotNumber,
        partId: item.partId,
        poId: materialLot?.poId || null,
        poLineId: materialLot?.poLineId || null,
        qtyReceived: materialLot?.qtyReceived || item.quantity,
        qtyOnHand: item.quantity,
        locationCode: item.locationCode,
        status: flowStatus,
        warehouseId: item.warehouseId,
        receivedDate: materialLot?.receivedDate || item.createdAt,
        expiryDate: item.expiryDate || materialLot?.expiryDate || null,
        notes: materialLot?.notes || null,
        createdBy: materialLot?.createdBy || null,
        updatedBy: materialLot?.updatedBy || null,
        createdAt: materialLot?.createdAt || item.createdAt,
        updatedAt: item.updatedAt,
        part: item.part,
        purchaseOrder: materialLot?.purchaseOrder || null,
        warehouse: item.warehouse,
      };
    });

    if (status) {
      const normalizedStatus = status.toUpperCase();
      lots = lots.filter((item) => item.status === normalizedStatus);
    }

    return NextResponse.json({ success: true, data: lots });
  }

  const where: Record<string, unknown> = {};
  if (lotNumber) where.lotNumber = { contains: lotNumber, mode: "insensitive" };
  if (status) where.status = status.toUpperCase();

  const lots = await prisma.materialLot.findMany({
    where: {
      ...where,
      ...(partId ? { partId } : {}),
      ...(partNumber
        ? {
            part: {
              partNumber: { contains: partNumber, mode: "insensitive" },
            },
          }
        : {}),
    },
    include: {
      part: { select: { id: true, partNumber: true, name: true, unit: true } },
      purchaseOrder: { select: { id: true, poNumber: true } },
      warehouse: { select: { id: true, code: true, name: true } },
    },
    orderBy: { receivedDate: "desc" },
  });

  return NextResponse.json({
    success: true,
    data: lots.map((lot) => ({
      ...lot,
      status: inferFlowStatusFromWarehouseCode(lot.warehouse?.code || "", lot.status),
    })),
  });
});
