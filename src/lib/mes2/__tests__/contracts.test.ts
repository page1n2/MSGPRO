import { describe, expect, it } from 'vitest'
import { parseJsonObject, stableStringify, toMesTimestamp } from '../contracts'
import { inferComponentRole, normalizeProcess, toManifestMaterial } from '../manifest'

describe('MES2 contracts', () => {
  it('parses processData supplied as a JSON string', () => {
    expect(parseJsonObject<{ trayCode: string }>('{"trayCode":"TRAY-1"}')).toEqual({
      trayCode: 'TRAY-1',
    })
  })

  it('keeps processData supplied as an object', () => {
    const data = { trayCode: 'TRAY-1' }
    expect(parseJsonObject(data)).toBe(data)
  })

  it('formats MES timestamps without timezone or milliseconds', () => {
    expect(toMesTimestamp(new Date('2026-07-22T03:04:05.000Z'))).toBe(
      '2026-07-22 03:04:05'
    )
  })

  it('creates stable JSON regardless of object key order', () => {
    expect(stableStringify({ b: 2, a: { d: 4, c: 3 } })).toBe(
      stableStringify({ a: { c: 3, d: 4 }, b: 2 })
    )
  })
})

describe('MES2 manifest normalization', () => {
  it('normalizes supported process names only', () => {
    expect(normalizeProcess(' Potting ')).toBe('potting')
    expect(normalizeProcess('unknown')).toBeUndefined()
  })

  it('maps tracked PCBA material fields', () => {
    const material = toManifestMaterial(
      {
        partNumber: '845',
        name: 'PCBA Motherboard',
        lotControl: true,
        serialControl: true,
      },
      1,
      'boxbuild'
    )

    expect(inferComponentRole({
      partNumber: '845',
      name: 'PCBA Motherboard',
      lotControl: true,
      serialControl: true,
    })).toBe('motherboard')
    expect(material).toMatchObject({
      materialCode: '845',
      componentRole: 'motherboard',
      trackLot: true,
      trackSerial: true,
      pcbaPrefix: '845',
      processCode: 'boxbuild',
    })
  })
})
