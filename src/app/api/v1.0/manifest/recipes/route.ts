import { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { manifestError, manifestResponse, parseJsonObject } from '@/lib/mes2/contracts'
import { authorizeMes2 } from '@/lib/mes2/auth'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  if (!(await authorizeMes2(request))) return manifestError('Unauthorized or disabled', 401, 'UNAUTHORIZED')
  const boardType = request.nextUrl.searchParams.get('board_type')?.trim()
  const process = request.nextUrl.searchParams.get('process')?.trim().toLowerCase()
  if (!boardType || process !== 'potting') {
    return manifestError(
      'board_type and process=potting are required',
      400,
      'INVALID_RECIPE_QUERY'
    )
  }

  const exactSetting = await prisma.systemSetting.findUnique({
    where: { key: `mes2.recipe.${boardType}` },
    select: { key: true, value: true },
  })
  const setting = exactSetting || await prisma.systemSetting.findFirst({
    where: { key: { startsWith: 'mes2.recipe.' } },
    orderBy: { key: 'asc' },
    select: { key: true, value: true },
  })
  if (!setting) return manifestError('Recipe not found', 404, 'RECIPE_NOT_FOUND')
  const recipeSourceBoardType = setting.key.replace('mes2.recipe.', '')

  try {
    const recipe = parseJsonObject<Record<string, unknown>>(setting.value)
    const trayCapacity = Number(recipe.trayCapacity ?? 18)
    const pottingRounds = Number(recipe.pottingRounds ?? 3)
    const waitBetweenRoundsSec = Array.isArray(recipe.waitBetweenRoundsSec)
      ? recipe.waitBetweenRoundsSec.map(Number)
      : Array.from({ length: pottingRounds }, () => 30)
    const glueLotAPart = String(recipe.glueLotAPart ?? '')
    const glueLotBPart = String(recipe.glueLotBPart ?? '')
    const mixRatio = String(recipe.mixRatio ?? '1:1')
    const minWaitHours = Number(recipe.minWaitHours ?? 0)
    const minWaitSeconds = Number(recipe.minWaitSeconds ?? 0)

    // Return both MES2 camelCase fields and the legacy MES workstation keys.
    // This keeps web settings as the single source of truth for every workstation version.
    return manifestResponse({ recipes: [{
      boardType,
      board_type: boardType,
      recipeSourceBoardType,
      recipe_source_board_type: recipeSourceBoardType,
      process,
      ...recipe,
      trayCapacity,
      tray_capacity: trayCapacity,
      pottingRounds,
      potting_rounds: pottingRounds,
      pottingNumber: pottingRounds,
      waitBetweenRoundsSec,
      pottingTimeoutsSec: waitBetweenRoundsSec,
      glueLotAPart,
      glue_lot_a_part: glueLotAPart,
      glueLotBPart,
      glue_lot_b_part: glueLotBPart,
      mixRatio,
      mix_ratio: mixRatio,
      minWaitHours,
      min_wait_hours: minWaitHours,
      minWaitSeconds,
      min_wait_seconds: minWaitSeconds,
      potting_time_sec: waitBetweenRoundsSec[0] ?? 0,
    }] })
  } catch {
    return manifestError('Recipe configuration is invalid', 500, 'INVALID_RECIPE_CONFIG')
  }
}
