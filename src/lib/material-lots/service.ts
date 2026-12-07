import { prisma } from "@/lib/prisma";
import { isSharedStatus } from "@/lib/status/shared-status";

export type FlowStatus = "PENDING" | "OK" | "NG" | "REJECT";

const WAREHOUSE_CODE_TO_STATUS: Record<string, FlowStatus> = {
  "WH-RECEIVING": "PENDING",
  "WH-MAIN": "OK",
  "WH-QUARANTINE": "NG",
  "WH-SCRAP": "REJECT",
};

const WAREHOUSE_CODE_TO_LEGACY_LOCATION: Record<string, string> = {
  "WH-RECEIVING": "21",
  "WH-MAIN": "10",
  "WH-QUARANTINE": "22",
  "WH-SCRAP": "22",
  "WH-WIP": "WIP",
  "WH-FG": "13",
};

export function inferFlowStatusFromWarehouseCode(warehouseCode: string, current?: string | null): FlowStatus {
  if (current && isSharedStatus(current)) {
    if (current === "PENDING" || current === "OK" || current === "NG" || current === "REJECT") {
      return current;
    }
  }
  return WAREHOUSE_CODE_TO_STATUS[warehouseCode] || "PENDING";
}

export function legacyLocationCodeForWarehouse(warehouseCode: string): string {
  return WAREHOUSE_CODE_TO_LEGACY_LOCATION[warehouseCode] || warehouseCode;
}

export async function ensureWarehouseByCode(
  code: string,
  defaults: { name: string; type: string }
) {
  const existing = await prisma.warehouse.findUnique({ where: { code } });
  if (existing) return existing;
  return prisma.warehouse.create({
    data: {
      code,
      name: defaults.name,
      type: defaults.type,
      status: "active",
    },
  });
}

export async function upsertInventoryLot(params: {
  partId: string;
  warehouseId: string;
  lotNumber: string;
  locationCode: string;
  deltaQty: number;
}) {
  const existing = await prisma.inventory.findUnique({
    where: {
      partId_warehouseId_lotNumber: {
        partId: params.partId,
        warehouseId: params.warehouseId,
        lotNumber: params.lotNumber,
      },
    },
  });

  const previousQty = existing?.quantity ?? 0;
  const nextQty = previousQty + params.deltaQty;

  if (nextQty < 0) {
    throw new Error("Insufficient inventory quantity for lot movement");
  }

  if (!existing && params.deltaQty <= 0) {
    throw new Error("Source inventory lot not found");
  }

  if (existing && nextQty === 0) {
    await prisma.inventory.delete({ where: { id: existing.id } });
    return { previousQty, newQty: 0 };
  }

  if (existing) {
    await prisma.inventory.update({
      where: { id: existing.id },
      data: {
        quantity: nextQty,
        locationCode: params.locationCode,
      },
    });
    return { previousQty, newQty: nextQty };
  }

  await prisma.inventory.create({
    data: {
      partId: params.partId,
      warehouseId: params.warehouseId,
      lotNumber: params.lotNumber,
      locationCode: params.locationCode,
      reservedQty: 0,
      quantity: nextQty,
    },
  });

  return { previousQty: 0, newQty: nextQty };
}
