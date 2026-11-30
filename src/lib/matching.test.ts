import { describe, expect, it } from 'vitest'
import { compatibility } from '@/lib/matching'
import { profile } from '@/test/fixtures'

// compatibility() 는 둘러보기의 ✨ 표시를 결정합니다.
// 양방향 비교와 null 처리가 조용히 깨지기 쉬워 여기서 못 박습니다
describe('compatibility — 매칭 제외 조건', () => {
  it('자기 자신과는 매칭되지 않는다', () => {
    const me = profile({ id: 'a', idealBirthYearMin: 1990 })
    expect(compatibility(me, me).isMatch).toBe(false)
  })

  it('같은 성별끼리는 매칭되지 않는다', () => {
    const me = profile({ id: 'a', gender: 'female', idealBirthYearMin: 1990 })
    const other = profile({ id: 'b', gender: 'female', idealBirthYearMin: 1990 })
    expect(compatibility(me, other).isMatch).toBe(false)
  })

  it('상대가 비활성이면 매칭되지 않는다', () => {
    const me = profile({ id: 'a', gender: 'female', idealBirthYearMin: 1990 })
    const other = profile({ id: 'b', gender: 'male', isActive: false, idealBirthYearMin: 1990 })
    expect(compatibility(me, other).isMatch).toBe(false)
  })

  it('양쪽 모두 조건을 적지 않았으면 매칭되지 않는다 (근거 없는 ✨ 방지)', () => {
    const me = profile({ id: 'a', gender: 'female' })
    const other = profile({ id: 'b', gender: 'male' })
    const result = compatibility(me, other)
    expect(result.isMatch).toBe(false)
    expect(result.reasons).toEqual([])
  })
})

describe('compatibility — 나이', () => {
  it('내 범위에 상대가 들어오고 상대 범위에 나도 들어오면 매칭된다', () => {
    const me = profile({
      id: 'a', gender: 'female', birthYear: 1995,
      idealBirthYearMin: 1990, idealBirthYearMax: 1996,
    })
    const other = profile({
      id: 'b', gender: 'male', birthYear: 1992,
      idealBirthYearMin: 1993, idealBirthYearMax: 1998,
    })
    const result = compatibility(me, other)
    expect(result.isMatch).toBe(true)
    expect(result.reasons).toEqual(['나이'])
  })

  it('내 범위에 상대가 안 들어오면 매칭되지 않는다', () => {
    const me = profile({
      id: 'a', gender: 'female', birthYear: 1995,
      idealBirthYearMin: 1996, idealBirthYearMax: 2000,
    })
    const other = profile({ id: 'b', gender: 'male', birthYear: 1992 })
    expect(compatibility(me, other).isMatch).toBe(false)
  })

  // ⚠️ 양방향 — 한쪽만 맞으면 안 됩니다
  it('상대 범위에 내가 안 들어오면 매칭되지 않는다', () => {
    const me = profile({
      id: 'a', gender: 'female', birthYear: 1995,
      idealBirthYearMin: 1990, idealBirthYearMax: 1996,
    })
    const other = profile({
      id: 'b', gender: 'male', birthYear: 1992,
      idealBirthYearMin: 1998, idealBirthYearMax: 2002, // 1995 는 벗어남
    })
    expect(compatibility(me, other).isMatch).toBe(false)
  })

  it('한쪽만 조건을 적어도 그 조건으로 판단한다', () => {
    const me = profile({
      id: 'a', gender: 'female', birthYear: 1995, idealBirthYearMax: 1996,
    })
    const other = profile({ id: 'b', gender: 'male', birthYear: 1992 })
    const result = compatibility(me, other)
    expect(result.isMatch).toBe(true)
    expect(result.reasons).toEqual(['나이'])
  })

  it('경계값은 포함한다 (min/max 와 같아도 통과)', () => {
    const me = profile({
      id: 'a', gender: 'female', birthYear: 1995,
      idealBirthYearMin: 1992, idealBirthYearMax: 1992,
    })
    const other = profile({
      id: 'b', gender: 'male', birthYear: 1992,
      idealBirthYearMin: 1995, idealBirthYearMax: 1995,
    })
    expect(compatibility(me, other).isMatch).toBe(true)
  })
})

describe('compatibility — 키', () => {
  it('양방향으로 맞으면 매칭된다', () => {
    const me = profile({
      id: 'a', gender: 'female', height: 165,
      idealHeightMin: 175, idealHeightMax: 185,
    })
    const other = profile({
      id: 'b', gender: 'male', height: 180,
      idealHeightMin: 160, idealHeightMax: 170,
    })
    const result = compatibility(me, other)
    expect(result.isMatch).toBe(true)
    expect(result.reasons).toEqual(['키'])
  })

  it('상대 키가 내 범위를 벗어나면 매칭되지 않는다', () => {
    const me = profile({
      id: 'a', gender: 'female', height: 165, idealHeightMin: 180,
    })
    const other = profile({ id: 'b', gender: 'male', height: 175 })
    expect(compatibility(me, other).isMatch).toBe(false)
  })

  // 키를 안 적은 사람을 키 조건으로 떨어뜨리지 않는다 (inRange 의 null 처리)
  it('키를 입력하지 않은 상대는 키 조건으로 제외하지 않는다', () => {
    const me = profile({
      id: 'a', gender: 'female', height: 165,
      idealHeightMin: 175, idealHeightMax: 185,
    })
    const other = profile({ id: 'b', gender: 'male', height: null })
    const result = compatibility(me, other)
    expect(result.isMatch).toBe(true)
    expect(result.reasons).toEqual(['키'])
  })
})

describe('compatibility — 나이와 키 함께', () => {
  it('둘 다 맞으면 근거가 둘 다 들어간다', () => {
    const me = profile({
      id: 'a', gender: 'female', birthYear: 1995, height: 165,
      idealBirthYearMin: 1990, idealBirthYearMax: 1996,
      idealHeightMin: 175, idealHeightMax: 185,
    })
    const other = profile({
      id: 'b', gender: 'male', birthYear: 1992, height: 180,
      idealBirthYearMin: 1993, idealBirthYearMax: 1998,
      idealHeightMin: 160, idealHeightMax: 170,
    })
    const result = compatibility(me, other)
    expect(result.isMatch).toBe(true)
    expect(result.reasons).toEqual(['나이', '키'])
  })

  // 하나라도 틀리면 전체가 아님 — 부분 매칭은 없습니다
  it('나이는 맞고 키가 틀리면 매칭되지 않는다', () => {
    const me = profile({
      id: 'a', gender: 'female', birthYear: 1995, height: 165,
      idealBirthYearMin: 1990, idealBirthYearMax: 1996,
      idealHeightMin: 190, // 상대 180 은 벗어남
    })
    const other = profile({
      id: 'b', gender: 'male', birthYear: 1992, height: 180,
      idealBirthYearMin: 1993, idealBirthYearMax: 1998,
    })
    const result = compatibility(me, other)
    expect(result.isMatch).toBe(false)
    expect(result.reasons).toEqual([])
  })

  it('키는 맞고 나이가 틀리면 매칭되지 않는다', () => {
    const me = profile({
      id: 'a', gender: 'female', birthYear: 1995, height: 165,
      idealBirthYearMin: 2000, // 상대 1992 는 벗어남
      idealHeightMin: 175, idealHeightMax: 185,
    })
    const other = profile({
      id: 'b', gender: 'male', birthYear: 1992, height: 180,
      idealHeightMin: 160, idealHeightMax: 170,
    })
    expect(compatibility(me, other).isMatch).toBe(false)
  })
})
