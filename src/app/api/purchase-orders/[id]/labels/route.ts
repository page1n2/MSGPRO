import { NextResponse } from "next/server";
import { withAuth } from "@/lib/api/with-auth";
import { prisma } from "@/lib/prisma";
import { generateAndLinkQR } from "@/lib/qr/qr-management-service";
import { ensureWarehouseByCode, legacyLocationCodeForWarehouse } from "@/lib/material-lots/service";
import QRCode from "qrcode";

export const POST = withAuth(async (_request, context, session) => {
  const { id } = await context.params;

  const po = await prisma.purchaseOrder.findUnique({
    where: { id },
    include: {
      lines: {
        include: {
          part: { select: { id: true, partNumber: true, name: true, unit: true } },
        },
        orderBy: { lineNumber: "asc" },
      },
    },
  });

  if (!po) {
    return NextResponse.json({ success: false, error: "Purchase order not found" }, { status: 404 });
  }

  if (po.status !== "received") {
    return NextResponse.json({ success: false, error: "Only received PO can generate QR labels" }, { status: 400 });
  }

  const receivingWh = await ensureWarehouseByCode("WH-RECEIVING", { name: "Receiving Area", type: "RECEIVING" });
  const labels: Array<{
    lineId: string;
    lineNumber: number;
    partNumber: string;
    partName: string;
    lot: string;
    po: string;
    date: string;
    qty: number;
    qrDataUrl: string;
    barcodeValue: string;
    iqcCode: string;
    inspector: string;
    approver: string;
  }> = [];

  for (const line of po.lines) {
    if ((line.receivedQty || 0) <= 0) continue;

    const lotNumber = `LOT-${po.poNumber}-L${line.lineNumber}`;
    const existingLot = await prisma.materialLot.findFirst({
      where: {
        poId: po.id,
        poLineId: line.id,
      },
    });

    const lot = existingLot || await prisma.materialLot.create({
      data: {
        lotNumber,
        partId: line.partId,
        poId: po.id,
        poLineId: line.id,
        qtyReceived: line.receivedQty,
        qtyOnHand: line.receivedQty,
        warehouseId: receivingWh.id,
        locationCode: legacyLocationCodeForWarehouse(receivingWh.code),
        status: "PENDING",
        receivedDate: new Date(),
        createdBy: session.user.id,
        updatedBy: session.user.id,
        notes: `Auto-created from PO ${po.poNumber} line ${line.lineNumber} for QR label`,
      },
    });

    const qr = await generateAndLinkQR({
      entityType: "MATERIAL_LOT",
      entityId: lot.id,
      metadata: {
        source: "purchase-order-label",
        poNumber: po.poNumber,
        lineNumber: line.lineNumber,
      },
      user: session.user,
    });

    const inspection = await prisma.inspection.findFirst({
      where: {
        poLineId: line.id,
        type: "RECEIVING",
      },
      orderBy: [
        { reviewedAt: "desc" },
        { updatedAt: "desc" },
      ],
    });

    const userIds = [inspection?.inspectedBy, inspection?.reviewedBy].filter(Boolean) as string[];
    const users = userIds.length > 0
      ? await prisma.user.findMany({
          where: { id: { in: [...new Set(userIds)] } },
          select: { id: true, name: true },
        })
      : [];
    const userNameById = new Map(users.map((u) => [u.id, u.name || u.id]));

    const date = lot.receivedDate;
    const formattedDate = `${date.getMonth() + 1}/${date.getDate()}/${date.getFullYear()}`;
    const qrText = [
      `Part number: ${line.part.partNumber}`,
      `Part name: ${line.part.name}`,
      `LOT: ${lot.lotNumber}`,
      `PO: ${po.poNumber}`,
      `DATE: ${formattedDate}`,
      `QTY: ${lot.qtyOnHand}`,
      `IQC: ${inspection?.inspectionNumber || "N/A"}`,
    ].join("\n");
    const labelQrDataUrl = await QRCode.toDataURL(qrText, {
      errorCorrectionLevel: "M",
      margin: 1,
      width: 300,
    });

    labels.push({
      lineId: line.id,
      lineNumber: line.lineNumber,
      partNumber: line.part.partNumber,
      partName: line.part.name,
      lot: lot.lotNumber,
      po: po.poNumber,
      date: lot.receivedDate.toISOString(),
      qty: lot.qtyOnHand,
      qrDataUrl: labelQrDataUrl,
      barcodeValue: qr.linked.barcodeValue,
      iqcCode: inspection?.inspectionNumber || "",
      inspector: (inspection?.inspectedBy && userNameById.get(inspection.inspectedBy)) || "",
      approver: (inspection?.reviewedBy && userNameById.get(inspection.reviewedBy)) || "",
    });
  }

  return NextResponse.json({
    success: true,
    data: {
      poId: po.id,
      poNumber: po.poNumber,
      labels,
    },
  });
});
