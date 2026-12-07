import crypto from 'crypto';
import QRCode from 'qrcode';
import { prisma } from '@/lib/prisma';
import { QR_ENTITY_TYPES, type QREntityType } from '@/lib/qr/types';

type SessionUser = {
  id?: string;
  email?: string | null;
  name?: string | null;
};

const ENTITY_SELECT: Record<QREntityType, { model: keyof typeof prisma; select: Record<string, boolean> }> = {
  SUPPLIER: { model: 'supplier', select: { id: true, code: true, name: true, status: true } },
  CUSTOMER: { model: 'customer', select: { id: true, code: true, name: true, status: true } },
  MATERIAL_LOT: { model: 'materialLot', select: { id: true, lotNumber: true, status: true, locationCode: true, qtyOnHand: true } },
  WAREHOUSE_LOCATION: { model: 'warehouse', select: { id: true, code: true, name: true, status: true } },
  PRODUCTION_LINE: { model: 'workCenter', select: { id: true, code: true, name: true, status: true, type: true } },
  STATION: { model: 'workCenter', select: { id: true, code: true, name: true, status: true, type: true } },
  EMPLOYEE: { model: 'employee', select: { id: true, employeeCode: true, firstName: true, lastName: true, status: true } },
  MACHINE: { model: 'equipment', select: { id: true, code: true, name: true, status: true, type: true } },
  DEFECT_CODE: { model: 'defectCode', select: { id: true, code: true, name: true, category: true, isActive: true } },
};

function getAuditUserId(user: SessionUser | null | undefined): string {
  return user?.id || 'anonymous';
}

function makeBarcodeValue(entityType: QREntityType, entityId: string): string {
  const now = Date.now().toString(36);
  const hash = crypto.createHash('sha256').update(`${entityType}:${entityId}:${now}`).digest('hex').slice(0, 12).toUpperCase();
  return `QR-${entityType}-${hash}`;
}

export function isValidQREntityType(entityType: string): entityType is QREntityType {
  return QR_ENTITY_TYPES.includes(entityType as QREntityType);
}

export async function ensureEntityExists(entityType: QREntityType, entityId: string) {
  const mapping = ENTITY_SELECT[entityType];
  const model = prisma[mapping.model] as unknown as { findUnique: (args: unknown) => Promise<unknown> };
  return model.findUnique({ where: { id: entityId }, select: mapping.select });
}

export async function generateAndLinkQR(params: {
  entityType: QREntityType;
  entityId: string;
  metadata?: Record<string, unknown>;
  user?: SessionUser | null;
}) {
  const entity = await ensureEntityExists(params.entityType, params.entityId);
  if (!entity) {
    throw new Error('Entity not found');
  }

  const existing = await prisma.barcodeDefinition.findFirst({
    where: {
      entityType: params.entityType,
      entityId: params.entityId,
      barcodeType: 'QR',
      isActive: true,
    },
  });

  const barcodeValue = existing?.barcodeValue || makeBarcodeValue(params.entityType, params.entityId);

  const linked = existing || await prisma.barcodeDefinition.create({
    data: {
      entityType: params.entityType,
      entityId: params.entityId,
      barcodeType: 'QR',
      barcodeValue,
      isActive: true,
    },
  });

  const payload = {
    version: 1,
    barcodeValue: linked.barcodeValue,
    entityType: linked.entityType,
    entityId: linked.entityId,
  };

  const qrText = JSON.stringify(payload);
  const qrDataUrl = await QRCode.toDataURL(qrText, { errorCorrectionLevel: 'M', margin: 1, width: 300 });

  await prisma.auditLog.create({
    data: {
      userId: getAuditUserId(params.user),
      action: 'CREATE',
      entityType: 'BarcodeDefinition',
      entityId: linked.id,
      entityName: linked.barcodeValue,
      newValues: payload,
      metadata: params.metadata || {},
    },
  });

  return { linked, payload, qrDataUrl, entity };
}

export async function resolveQR(params: {
  barcodeValue: string;
  user?: SessionUser | null;
  scanContext?: string;
  actionTaken?: string;
  deviceId?: string;
  deviceType?: string;
  latitude?: number;
  longitude?: number;
}) {
  const definition = await prisma.barcodeDefinition.findUnique({ where: { barcodeValue: params.barcodeValue } });

  const resolvedType = definition?.entityType;
  const resolvedId = definition?.entityId;

  let entity: unknown = null;
  if (definition && isValidQREntityType(definition.entityType)) {
    entity = await ensureEntityExists(definition.entityType, definition.entityId);
  }

  await prisma.scanLog.create({
    data: {
      barcodeValue: params.barcodeValue,
      barcodeType: definition?.barcodeType || 'QR',
      resolvedType: resolvedType || null,
      resolvedId: resolvedId || null,
      scanContext: params.scanContext || 'LOOKUP',
      actionTaken: params.actionTaken || 'SCAN',
      deviceId: params.deviceId,
      deviceType: params.deviceType,
      scannedBy: getAuditUserId(params.user),
      latitude: params.latitude,
      longitude: params.longitude,
    },
  });

  await prisma.auditLog.create({
    data: {
      userId: getAuditUserId(params.user),
      action: 'VIEW',
      entityType: 'BarcodeDefinition',
      entityId: definition?.id || params.barcodeValue,
      entityName: params.barcodeValue,
      metadata: {
        scanContext: params.scanContext || 'LOOKUP',
        resolved: Boolean(definition),
      },
    },
  });

  return {
    found: Boolean(definition),
    definition,
    entity,
  };
}

export async function logStatusChange(params: {
  entityType: string;
  entityId: string;
  fromStatus: string;
  toStatus: string;
  note?: string;
  user?: SessionUser | null;
}) {
  return prisma.auditLog.create({
    data: {
      userId: getAuditUserId(params.user),
      action: 'UPDATE',
      entityType: params.entityType,
      entityId: params.entityId,
      oldValues: { status: params.fromStatus },
      newValues: { status: params.toStatus },
      metadata: { note: params.note || null, source: 'status-change-api' },
    },
  });
}
