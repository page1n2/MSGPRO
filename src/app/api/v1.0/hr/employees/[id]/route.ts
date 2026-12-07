import { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { authorizeMes2 } from '@/lib/mes2/auth'
import { manifestError, manifestResponse } from '@/lib/mes2/contracts'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest, { params }: { params: { id: string } }) {
  if (!(await authorizeMes2(request))) return manifestError('Unauthorized or disabled', 401, 'UNAUTHORIZED')
  const requestedId = decodeURIComponent(params.id)
  const employee = await prisma.employee.findFirst({
    where: { OR: [{ id: requestedId }, { employeeCode: requestedId }] },
    include: {
      skills: {
        include: { skill: { select: { code: true, name: true, category: true } } },
        orderBy: { level: 'desc' },
      },
    },
  })
  if (!employee) return manifestError('Employee not found', 404, 'EMPLOYEE_NOT_FOUND')
  const fullName = `${employee.firstName} ${employee.lastName}`.trim()
  return manifestResponse({
    employee: {
      id: employee.id,
      employeeId: employee.employeeCode,
      employeeCode: employee.employeeCode,
      fullName,
      displayName: fullName || employee.employeeCode,
      department: employee.department,
      position: employee.position,
      role: employee.position || 'operator',
      status: employee.status,
      active: employee.status === 'active',
      verified: employee.status === 'active',
      skills: employee.skills.map((item) => ({
        code: item.skill.code,
        name: item.skill.name,
        category: item.skill.category,
        level: item.level,
        proficiency: item.proficiency,
      })),
      employee_id: employee.employeeCode,
      employee_code: employee.employeeCode,
      full_name: fullName,
      display_name: fullName || employee.employeeCode,
    },
  })
}
