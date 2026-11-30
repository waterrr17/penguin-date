import { describe, expect, it } from 'vitest'
import { PASSWORD_PATTERN } from '@/lib/auth'

// 비밀번호는 계정 로그인과 프로필 관리에 같은 값을 씁니다 — 숫자 6자리.
// Supabase Auth 의 최소 길이(6자)와 맞아야 하므로 자리수를 못 박습니다
describe('PASSWORD_PATTERN (숫자 6자리)', () => {
  it('숫자 6자리는 통과', () => {
    expect(PASSWORD_PATTERN.test('135790')).toBe(true)
    expect(PASSWORD_PATTERN.test('000000')).toBe(true)
  })

  it('기존 4자리에 00 을 붙인 형태도 6자리라 통과', () => {
    expect(PASSWORD_PATTERN.test('001234')).toBe(true)
  })

  it('자리수가 다르면 거부', () => {
    expect(PASSWORD_PATTERN.test('1234')).toBe(false)
    expect(PASSWORD_PATTERN.test('12345')).toBe(false)
    expect(PASSWORD_PATTERN.test('1234567')).toBe(false)
    expect(PASSWORD_PATTERN.test('')).toBe(false)
  })

  it('숫자가 아닌 문자가 섞이면 거부', () => {
    expect(PASSWORD_PATTERN.test('12345a')).toBe(false)
    expect(PASSWORD_PATTERN.test('12 345')).toBe(false)
    expect(PASSWORD_PATTERN.test('abcdef')).toBe(false)
  })

  it('앞뒤 공백이나 줄바꿈이 있으면 거부 (앵커 확인)', () => {
    expect(PASSWORD_PATTERN.test(' 123456')).toBe(false)
    expect(PASSWORD_PATTERN.test('123456 ')).toBe(false)
    expect(PASSWORD_PATTERN.test('123456\n')).toBe(false)
  })
})
