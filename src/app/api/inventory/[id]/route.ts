import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { withAuth } from '@/lib/api/with-auth';
import { logger } from "@/lib/logger";
import { z } from "zod";
import { auditUpdate } from "@/lib/audit/route-audit";
import { legacyLocationCodeForWarehouse } from "@/lib/material-lots/service";
import { findDirectBalanceFields } from "@/lib/inventory/direct-balance-edit-guard";

import { checkReadEndpointLimit, checkWriteEndpointLimit } from '@/lib/rate-limit';
const updateSchema = z.object({
    locationCode: z.string().optional(),
    warehouseCode: z.string().optional(),
    lotNumber: z.string().optional(),
    transferQty: z.number().optional(),
}).strict();

// GET - Fetch single inventory record with details
export const GET = withAuth(async (request, context, session) => {
    const rateLimitResult = await checkReadEndpointLimit(request);
    if (rateLimitResult) return rateLimitResult;

    try {
        const { id } = await context.params;

        const inventory = await prisma.inventory.findUnique({
            where: { id },
            include: {
                part: {
                    include: {
                        partSuppliers: { include: { supplier: true } }
                    }
                },
                warehouse: {
                    select: {
                        id: true,
                        code: true,
                        name: true,
                        location: true,
                        type: true,
                    }
                },
            },
        });

        if (!inventory) {
            return NextResponse.json({ error: "Inventory record not found" }, { status: 404 });
        }

        const receivingInspections = await prisma.inspection.findMany({
            where: {
                partId: inventory.partId,
                type: 'RECEIVING',
            },
            orderBy: { createdAt: 'desc' },
            take: 10,
            select: {
                id: true,
                inspectionNumber: true,
                status: true,
                result: true,
                lotNumber: true,
                quantityReceived: true,
                quantityAccepted: true,
                quantityRejected: true,
                inspectedAt: true,
                createdAt: true,
            },
        });

        const otherLocations = await prisma.inventory.findMany({
            where: {
                partId: inventory.partId,
                id: { not: inventory.id },
            },
            include: {
                warehouse: true,
            },
            orderBy: { warehouse: { name: 'asc' } },
        });

        return NextResponse.json({
            ...inventory,
            receivingInspections,
            otherLocations,
        });
    } catch (error) {
        logger.logError(error instanceof Error ? error : new Error(String(error)), { context: 'GET /api/inventory/[id]' });
        return NextResponse.json(
            { error: "Failed to fetch inventory details" },
            { status: 500 }
        );
    }
});

// Legacy fallback map locationCode -> warehouse type
const locationToWarehouseType: Record<string, string> = {
    STOCK: "RAW_MATERIAL",
    RECEIVING: "RECEIVING",
    HOLD: "OQC_HOLD",
    QUARANTINE: "QUARANTINE",
    SCRAP: "SCRAP",
};

export const PATCH = withAuth(async (request, context, session) => {
    const rateLimitResult = await checkWriteEndpointLimit(request);
    if (rateLimitResult) return rateLimitResult;

    try {
        const { id } = await context.params;
        const body = await request.json();
        const directBalanceFields = findDirectBalanceFields(body);
        if (directBalanceFields.length > 0) {
            return NextResponse.json(
                {
                    error: "Direct stock balance editing is disabled. Use an approved inventory adjustment document.",
                    code: "DIRECT_STOCK_EDIT_DISABLED",
                    blockedFields: directBalanceFields,
                },
                { status: 409 }
            );
        }
        const validatedData = updateSchema.parse(body);

        const existing = await prisma.inventory.findUnique({
            where: { id },
            include: { warehouse: true },
        });
        if (!existing) {
            return NextResponse.json({ error: "Inventory not found" }, { status: 404 });
        }

        const requestedWarehouseCode =
            validatedData.warehouseCode ||
            (validatedData.locationCode?.startsWith("WH-") ? validatedData.locationCode : undefined);
        const targetLegacyLocationCode = requestedWarehouseCode
            ? legacyLocationCodeForWarehouse(requestedWarehouseCode)
            : validatedData.locationCode;

        const isLocationChange = targetLegacyLocationCode && targetLegacyLocationCode !== existing.locationCode;
        const transferQty = validatedData.transferQty ?? existing.quantity;

        if (isLocationChange && (transferQty <= 0 || transferQty > existing.quantity)) {
            return NextResponse.json(
                { error: `S? lư?ng chuy?n ph?i t? 1 đ?n ${existing.quantity}` },
                { status: 400 }
            );
        }

        if (isLocationChange) {
            let targetWarehouse = existing.warehouse;
            if (requestedWarehouseCode) {
                const foundByCode = await prisma.warehouse.findUnique({ where: { code: requestedWarehouseCode } });
                if (!foundByCode) {
                    return NextResponse.json({ error: "Kho đích không t?n t?i theo m? warehouse.code" }, { status: 400 });
                }
                targetWarehouse = foundByCode;
            } else {
                const targetWhType = locationToWarehouseType[targetLegacyLocationCode!];
                if (targetWhType && existing.warehouse.type !== targetWhType) {
                    const foundByType = await prisma.warehouse.findFirst({ where: { type: targetWhType } });
                    if (!foundByType) {
                        return NextResponse.json({ error: "Kho đích không t?n t?i" }, { status: 400 });
                    }
                    targetWarehouse = foundByType;
                }
            }

            const needsWarehouseMove = targetWarehouse.id !== existing.warehouseId;
            const isPartialTransfer = transferQty < existing.quantity;

            const existingInTarget = needsWarehouseMove
                ? await prisma.inventory.findFirst({
                    where: {
                        partId: existing.partId,
                        warehouseId: targetWarehouse.id,
                        lotNumber: existing.lotNumber,
                        id: { not: id },
                    },
                })
                : null;

            if (isPartialTransfer) {
                await prisma.inventory.update({
                    where: { id },
                    data: { quantity: existing.quantity - transferQty },
                });

                if (existingInTarget) {
                    await prisma.inventory.update({
                        where: { id: existingInTarget.id },
                        data: { quantity: existingInTarget.quantity + transferQty },
                    });
                } else {
                    await prisma.inventory.create({
                        data: {
                            partId: existing.partId,
                            warehouseId: targetWarehouse.id,
                            quantity: transferQty,
                            reservedQty: 0,
                            lotNumber: existing.lotNumber,
                            locationCode: targetLegacyLocationCode!,
                        },
                    });
                }
            } else {
                if (existingInTarget) {
                    await prisma.inventory.update({
                        where: { id: existingInTarget.id },
                        data: { quantity: existingInTarget.quantity + existing.quantity },
                    });
                    await prisma.inventory.delete({ where: { id } });
                } else if (needsWarehouseMove) {
                    await prisma.inventory.update({
                        where: { id },
                        data: { warehouseId: targetWarehouse.id, locationCode: targetLegacyLocationCode },
                    });
                } else {
                    await prisma.inventory.update({
                        where: { id },
                        data: { locationCode: targetLegacyLocationCode },
                    });
                }
            }

            await prisma.lotTransaction.create({
                data: {
                    lotNumber: existing.lotNumber || `INV-${existing.id}`,
                    transactionType: "ADJUSTED",
                    partId: existing.partId,
                    quantity: transferQty,
                    previousQty: existing.quantity,
                    newQty: existing.quantity - transferQty,
                    fromWarehouseId: existing.warehouseId,
                    toWarehouseId: targetWarehouse.id,
                    fromLocation: existing.warehouse.code,
                    toLocation: targetWarehouse.code,
                    userId: session.user?.id || "system",
                    notes: `Manual transfer: ${transferQty} units ${existing.warehouse.code}/${existing.locationCode} -> ${targetWarehouse.code}/${targetLegacyLocationCode}${isPartialTransfer ? ' (partial)' : ''}`,
                },
            });

            auditUpdate(request, session.user, "Inventory", id, {
                locationCode: existing.locationCode,
                warehouseId: existing.warehouseId,
                quantity: existing.quantity,
            }, {
                locationCode: targetLegacyLocationCode,
                warehouseId: targetWarehouse.id,
                quantity: existing.quantity - transferQty,
            });

            return NextResponse.json({ success: true, transferred: transferQty });
        }

        const updateData: Prisma.InventoryUpdateInput = {};
        if (validatedData.lotNumber !== undefined) updateData.lotNumber = validatedData.lotNumber;

        const inventory = await prisma.inventory.update({
            where: { id },
            data: updateData,
            include: {
                part: true,
                warehouse: true,
            },
        });

        auditUpdate(request, session.user, "Inventory", id, existing as unknown as Record<string, unknown>, updateData as Record<string, unknown>);

        return NextResponse.json(inventory);
    } catch (error) {
        if (error instanceof z.ZodError) {
            return NextResponse.json({ error: error.issues }, { status: 400 });
        }
        logger.logError(error instanceof Error ? error : new Error(String(error)), { context: 'PATCH /api/inventory/[id]' });
        return NextResponse.json(
            { error: "Failed to update inventory" },
            { status: 500 }
        );
    }
});

