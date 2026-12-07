import { prisma } from '@/lib/prisma';

export async function getMasterSuppliers() {
  return prisma.supplier.findMany({
    where: { status: 'active' },
    select: { id: true, code: true, name: true, country: true, contactName: true, contactEmail: true, status: true },
    orderBy: { name: 'asc' },
  });
}

export async function getMasterCustomers() {
  return prisma.customer.findMany({
    where: { status: 'active' },
    select: { id: true, code: true, name: true, country: true, contactName: true, contactEmail: true, status: true },
    orderBy: { name: 'asc' },
  });
}

export async function getMasterLocations() {
  const warehouses = await prisma.warehouse.findMany({
    where: { status: 'active' },
    select: { id: true, code: true, name: true, type: true, location: true, status: true },
    orderBy: { code: 'asc' },
  });

  const legacyLocationCodeByWarehouseCode: Record<string, string> = {
    'WH-MAIN': '10',
    'WH-FG': '13',
    'WH-RECEIVING': '21',
    'WH-SCRAP': '22',
    'WH-WIP': 'WIP',
  };

  // Return WH-* codes as primary source of truth, keep legacy code for backward compatibility.
  return warehouses.map((warehouse) => ({
    ...warehouse,
    legacyLocationCode: legacyLocationCodeByWarehouseCode[warehouse.code] ?? null,
  }));
}

export async function getMasterLines() {
  return prisma.workCenter.findMany({
    where: { status: 'active', type: { in: ['ASSEMBLY', 'PACKAGING'] } },
    select: { id: true, code: true, name: true, type: true, department: true, status: true },
    orderBy: { code: 'asc' },
  });
}

export async function getMasterStations() {
  return prisma.workCenter.findMany({
    where: { status: 'active' },
    select: { id: true, code: true, name: true, type: true, department: true, status: true },
    orderBy: { code: 'asc' },
  });
}

export async function getMasterEmployees() {
  return prisma.employee.findMany({
    where: { status: 'ACTIVE' },
    select: { id: true, employeeCode: true, firstName: true, lastName: true, email: true, department: true, status: true },
    orderBy: { employeeCode: 'asc' },
  });
}

export async function getMasterMachines() {
  return prisma.equipment.findMany({
    where: { status: 'ACTIVE' },
    select: { id: true, code: true, name: true, type: true, location: true, status: true },
    orderBy: { code: 'asc' },
  });
}

export async function getMasterDefectCodes() {
  return prisma.defectCode.findMany({
    where: { isActive: true },
    select: { id: true, code: true, name: true, category: true, severity: true, isActive: true },
    orderBy: { code: 'asc' },
  });
}
