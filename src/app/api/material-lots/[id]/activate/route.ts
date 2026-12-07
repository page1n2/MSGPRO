import { NextResponse } from "next/server";
import { z } from "zod";
import { withAuth } from "@/lib/api/with-auth";
import { prisma } from "@/lib/prisma";

const activateSchema = z.object({
  workOrderId: z.string().optional(),
  productionLine: z.string().min(1),
  station: z.string().min(1),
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

  const parsed = activateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: "Validation failed", details: parsed.error.issues }, { status: 400 });
  }

  const lot = await prisma.materialLot.findUnique({
    where: { id },
    include: { warehouse: { select: { code: true } } },
  });
  if (!lot) return NextResponse.json({ success: false, error: "Material lot not found" }, { status: 404 });
  if (lot.status !== "OK") {
    return NextResponse.json({ success: false, error: "Only OK lot can be activated" }, { status: 400 });
  }
  if (lot.warehouse?.code !== "WH-MAIN") {
    return NextResponse.json({ success: false, error: "Only lot in WH-MAIN can be activated for line" }, { status: 400 });
  }
  if (lot.qtyOnHand <= 0) {
    return NextResponse.json({ success: false, error: "Cannot activate empty lot" }, { status: 400 });
  }

  const data = parsed.data;

  const result = await prisma.$transaction(async (tx) => {
    await tx.activeLotAssignment.updateMany({
      where: {
        isActive: true,
        productionLine: data.productionLine,
        station: data.station,
      },
      data: {
        isActive: false,
        deactivatedAt: new Date(),
      },
    });

    const assignment = await tx.activeLotAssignment.create({
      data: {
        materialLotId: lot.id,
        workOrderId: data.workOrderId || null,
        productionLine: data.productionLine,
        station: data.station,
        isActive: true,
        activatedBy: session.user.id,
        notes: data.notes || null,
      },
    });

    await tx.lotTransaction.create({
      data: {
        lotNumber: lot.lotNumber,
        transactionType: "ACTIVE_SET",
        partId: lot.partId,
        quantity: 0,
        workOrderId: data.workOrderId || null,
        toLocation: `${data.productionLine}/${data.station}`,
        userId: session.user.id,
        notes: "Set active lot for line/station",
      },
    });

    return assignment;
  });

  return NextResponse.json({ success: true, data: result }, { status: 201 });
});
