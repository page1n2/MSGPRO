import { z } from 'zod';

export const QR_ENTITY_TYPES = [
  'SUPPLIER',
  'CUSTOMER',
  'MATERIAL_LOT',
  'WAREHOUSE_LOCATION',
  'PRODUCTION_LINE',
  'STATION',
  'EMPLOYEE',
  'MACHINE',
  'DEFECT_CODE',
] as const;

export type QREntityType = (typeof QR_ENTITY_TYPES)[number];

export const qrEntityTypeSchema = z.enum(QR_ENTITY_TYPES);

export const qrGenerateSchema = z.object({
  entityType: qrEntityTypeSchema,
  entityId: z.string().min(1),
  barcodeType: z.literal('QR').default('QR'),
  metadata: z.record(z.unknown()).optional(),
});

export const qrResolveSchema = z.object({
  barcodeValue: z.string().min(1),
  scanContext: z.string().default('LOOKUP'),
  actionTaken: z.string().default('SCAN'),
  deviceId: z.string().optional(),
  deviceType: z.string().optional(),
  latitude: z.number().optional(),
  longitude: z.number().optional(),
});

export const qrValidateSchema = z.object({
  entityType: z.string(),
});

export const statusChangeSchema = z.object({
  entityType: z.string().min(1),
  entityId: z.string().min(1),
  fromStatus: z.string().min(1),
  toStatus: z.string().min(1),
  note: z.string().max(500).optional(),
});
