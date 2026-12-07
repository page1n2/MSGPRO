import { NextResponse } from 'next/server'

export type Mes2ProcessStatus = 'G' | 'F' | 'N'

export interface Mes2LegacyEnvelope<T> {
  success: boolean
  code: number
  message: string
  data: T
}

export interface Mes2PushEnvelope<T = unknown> {
  errorCode: number
  message: string
  data: {
    isprocess: 'Y' | 'N'
    processStatus: Mes2ProcessStatus
    processMessage: string
    processData: T
    processed: string
  }
}

export function manifestResponse<T>(data: T, message = 'OK', status = 200) {
  return NextResponse.json<Mes2LegacyEnvelope<T>>(
    { success: status < 400, code: status, message, data },
    { status }
  )
}

export function manifestError(message: string, status: number, errorCode: string) {
  return manifestResponse({ errorCode }, message, status)
}

export function parseJsonObject<T>(value: T | string): T {
  if (typeof value !== 'string') return value
  return JSON.parse(value) as T
}

export function toMesTimestamp(date = new Date()): string {
  return date.toISOString().replace('T', ' ').replace(/\.\d{3}Z$/, '')
}

export function stableStringify(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(',')}]`
  }
  if (value !== null && typeof value === 'object') {
    const object = value as Record<string, unknown>
    return `{${Object.keys(object).sort().map((key) =>
      `${JSON.stringify(key)}:${stableStringify(object[key])}`
    ).join(',')}}`
  }
  return JSON.stringify(value) ?? 'null'
}
