import { z } from 'zod';
import { QR_ENTITY_TYPES, type QREntityType } from '@/lib/qr/types';
import { MES_QR_TYPES, type MesQrType } from '@/lib/mes/constants';

const qrTypeSchema = z.enum(MES_QR_TYPES);

const qrTypeToEntityType: Record<MesQrType, QREntityType | null> = {
  USER_QR: 'EMPLOYEE',
  ASSET_QR: 'MACHINE',
  LOT_QR: 'MATERIAL_LOT',
  DEFECT_QR: 'DEFECT_CODE',
  PCBA_QR: null,
  PRODUCT_QR: null,
  BOX_QR: null,
};

export function isValidMesQrType(value: string): value is MesQrType {
  return qrTypeSchema.safeParse(value).success;
}

export function resolveEntityTypeForMesQR(
  qrType: MesQrType,
  explicitEntityType?: string
): QREntityType {
  if (explicitEntityType) {
    if (QR_ENTITY_TYPES.includes(explicitEntityType as QREntityType)) {
      return explicitEntityType as QREntityType;
    }
    throw new Error(`Unsupported entityType: ${explicitEntityType}`);
  }

  const mapped = qrTypeToEntityType[qrType];
  if (!mapped) {
    throw new Error(`QR type ${qrType} is reserved for later phase; provide a supported entityType`);
  }
  return mapped;
}
