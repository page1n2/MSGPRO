import { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { authorizeMes2 } from '@/lib/mes2/auth'
import { manifestError, manifestResponse } from '@/lib/mes2/contracts'

export const dynamic = 'force-dynamic'

function toWorker(employee: {
  id: string
  employeeCode: string
  firstName: string
  lastName: string
  department: string | null
  position: string | null
  status: string
  defaultWorkCenterId: string | null
}) {
  const fullName = `${employee.firstName} ${employee.lastName}`.trim()
  const role = employee.position || 'operator'
  return {
    id: employee.id,
    employeeId: employee.employeeCode,
    employeeCode: employee.employeeCode,
    fullName,
    displayName: fullName || employee.employeeCode,
    department: employee.department,
    position: employee.position,
    role,
    status: employee.status,
    active: employee.status === 'active',
    verified: employee.status === 'active',
    defaultWorkCenterId: employee.defaultWorkCenterId,
    employee_id: employee.employeeCode,
    employee_code: employee.employeeCode,
    full_name: fullName,
    display_name: fullName || employee.employeeCode,
    default_work_center_id: employee.defaultWorkCenterId,
  }
}

export async function GET(request: NextRequest) {
  if (!(await authorizeMes2(request))) return manifestError('Unauthorized or disabled', 401, 'UNAUTHORIZED')

  const search = request.nextUrl.searchParams.get('search')?.trim()
  const includeInactive = request.nextUrl.searchParams.get('include_inactive') === 'true'
  const requestedLimit = Number(request.nextUrl.searchParams.get('limit') || 500)
  const limit = Number.isFinite(requestedLimit) ? Math.max(1, Math.min(1000, requestedLimit)) : 500

  const employees = await prisma.employee.findMany({
    where: {
      ...(!includeInactive ? { status: 'active' } : {}),
      ...(search ? {
        OR: [
          { employeeCode: { contains: search, mode: 'insensitive' as const } },
          { firstName: { contains: search, mode: 'insensitive' as const } },
          { lastName: { contains: search, mode: 'insensitive' as const } },
        ],
      } : {}),
    },
    orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
    take: limit,
    select: {
      id: true,
      employeeCode: true,
      firstName: true,
      lastName: true,
      department: true,
      position: true,
      status: true,
      defaultWorkCenterId: true,
    },
  })

  const workers = employees.map(toWorker)
  return manifestResponse({ employees: workers, workers, total: workers.length })
}
