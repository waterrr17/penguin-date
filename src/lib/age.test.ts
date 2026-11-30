import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { ageFromBirthYear, birthYearLabel } from '@/lib/age'

// ageFromBirthYear 는 new Date() 를 쓰므로, 해가 바뀌면 결과가 달라집니다.
// 시스템 시간을 고정해 테스트가 연말에 갑자기 깨지지 않게 합니다
describe('ageFromBirthYear (연 나이)', () => {
  beforeAll(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-06-15T00:00:00Z'))
  })
  afterAll(() => vi.useRealTimers())

  it('올해 − 출생연도', () => {
    expect(ageFromBirthYear(1995)).toBe(31)
    expect(ageFromBirthYear(2000)).toBe(26)
  })

  it('올해 태어났으면 0', () => {
    expect(ageFromBirthYear(2026)).toBe(0)
  })
})

describe('birthYearLabel', () => {
  it('뒤 두 자리 + 년생', () => {
    expect(birthYearLabel(1998)).toBe('98년생')
    expect(birthYearLabel(2003)).toBe('03년생')
  })
})
