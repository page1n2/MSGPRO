import { NextRequest } from 'next/server'
import { manifestError } from '@/lib/mes2/contracts'
import { GET as getWorkOrder } from './[id]/route'

/** Legacy fallback supported by the workstation client:
 * /work-orders?work_order=PO-2836&process=potting
 */
export async function GET(request: NextRequest) {
  const id = request.nextUrl.searchParams.get('work_order')?.trim()
  if (!id) return manifestError('work_order is required', 400, 'MISSING_WORK_ORDER')
  return getWorkOrder(request, { params: { id } })
}
