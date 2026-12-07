export type Mes2ManifestProcess = {
  sequence: number
  processCode: string
  processName: string
  status: string
  parentProcess: string
  requiredOperators: number
  minOperators: number
  maxOperators: number
  requiredRoles: string[]
  description: string
  process_code: string
  process_name: string
  parent_process: string
  required_operators: number
  min_operators: number
  max_operators: number
  required_roles: string[]
}

function processEntry(
  sequence: number,
  processCode: string,
  processName: string,
  parentProcess: string,
  requiredOperators = 1,
  maxOperators = requiredOperators,
  description = ''
): Mes2ManifestProcess {
  const requiredRoles = ['operator']
  return {
    sequence,
    processCode,
    processName,
    status: 'pending',
    parentProcess,
    requiredOperators,
    minOperators: requiredOperators,
    maxOperators,
    requiredRoles,
    description,
    process_code: processCode,
    process_name: processName,
    parent_process: parentProcess,
    required_operators: requiredOperators,
    min_operators: requiredOperators,
    max_operators: maxOperators,
    required_roles: requiredRoles,
  }
}

export function getDefaultMes2Processes(process?: string, pottingRounds = 3): Mes2ManifestProcess[] {
  if (process === 'potting') {
    const rounds = Math.max(1, Math.min(10, pottingRounds))
    return [
      processEntry(10, 'potting_tray', 'Create Tray', 'potting', 1, 2, 'Scan Product SN into tray and print tray label'),
      ...Array.from({ length: rounds }, (_, index) =>
        processEntry(11 + index, `potting_time_${index + 1}`, `Potting Round ${index + 1}`, 'potting', 1, 2)
      ),
      processEntry(11 + rounds, 'potting_outcheck', 'Potting Out Check', 'potting', 1, 2),
    ]
  }

  if (process === 'boxbuild') {
    return [
      processEntry(1, 'boxbuild_case', 'Case Placement', 'boxbuild'),
      processEntry(2, 'boxbuild_label', 'Print and Apply Label', 'boxbuild', 2),
      processEntry(3, 'boxbuild_lens', 'Lens Assembly', 'boxbuild'),
      processEntry(4, 'boxbuild_glue', 'Apply Adhesive', 'boxbuild'),
      processEntry(5, 'boxbuild_outcheck', 'Boxbuild Out Check', 'boxbuild'),
    ]
  }

  return [processEntry(20, 'oqc', 'OQC', 'oqc')]
}

export function enrichMes2Process(input: {
  sequence: number
  processCode: string
  processName: string
  status: string
  parentProcess?: string
}): Mes2ManifestProcess {
  const fallback = processEntry(
    input.sequence,
    input.processCode,
    input.processName,
    input.parentProcess || 'production'
  )
  return { ...fallback, status: input.status }
}
