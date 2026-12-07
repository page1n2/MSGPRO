import { NextResponse } from "next/server";
import { withAuth } from "@/lib/api/with-auth";
import { prisma } from "@/lib/prisma";
import { generateAndLinkQR } from "@/lib/qr/qr-management-service";
import QRCode from "qrcode";

export const GET = withAuth(async (_request, context, session) => {
  const { id } = await context.params;

  const lot = await prisma.materialLot.findUnique({
    where: { id },
    include: {
      part: { select: { partNumber: true, name: true } },
      purchaseOrder: { select: { poNumber: true } },
    },
  });
  if (!lot) {
    return NextResponse.json({ success: false, error: "Material lot not found" }, { status: 404 });
  }

  const qr = await generateAndLinkQR({
    entityType: "MATERIAL_LOT",
    entityId: lot.id,
    metadata: { lotNumber: lot.lotNumber },
    user: session.user,
  });

  const partQrDataUrl = await QRCode.toDataURL(lot.part.partNumber, {
    errorCorrectionLevel: "M",
    margin: 2,
    width: 900,
  });

  const label = {
    partNumber: lot.part.partNumber,
    rawMaterial: lot.part.name,
    lot: lot.lotNumber,
    po: lot.purchaseOrder?.poNumber || "",
    date: lot.receivedDate.toISOString(),
    qty: lot.qtyOnHand,
  };

  return NextResponse.json({
    success: true,
    data: {
      label,
      partQrDataUrl,
      lotQrDataUrl: qr.qrDataUrl,
      qrPayload: qr.payload,
      barcodeValue: qr.linked.barcodeValue,
    },
  });
});
