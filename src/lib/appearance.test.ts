import { describe, expect, it } from 'vitest'
import { joinAppearance, parseAppearance } from '@/lib/appearance'

describe('parseAppearance (저장된 값 → 칩)', () => {
  it('빈 값이면 아무것도 안 고름', () => {
    expect(parseAppearance('')).toEqual({ selected: [], custom: '' })
  })

  it('예전처럼 하나만 저장된 값도 그대로 읽음', () => {
    expect(parseAppearance('강아지상')).toEqual({ selected: ['강아지상'], custom: '' })
  })

  it('여러 개를 칩으로 나눔', () => {
    expect(parseAppearance('강아지상, 곰상')).toEqual({
      selected: ['강아지상', '곰상'],
      custom: '',
    })
  })

  it('목록에 없는 값은 직접 입력으로', () => {
    expect(parseAppearance('곰상, 여우상')).toEqual({
      selected: ['곰상', '직접 입력'],
      custom: '여우상',
    })
  })
})

describe('joinAppearance (칩 → 저장할 값)', () => {
  it('목록 순서대로 쉼표로 이음', () => {
    expect(joinAppearance(['곰상', '강아지상'], '')).toBe('강아지상, 곰상')
  })

  it('직접 입력을 골랐으면 입력값을 붙임', () => {
    expect(joinAppearance(['곰상', '직접 입력'], ' 여우상 ')).toBe('곰상, 여우상')
  })

  it('직접 입력을 골랐어도 비어 있으면 뺌', () => {
    expect(joinAppearance(['직접 입력'], '  ')).toBe('')
  })

  it('직접 입력을 안 골랐으면 입력값은 무시', () => {
    expect(joinAppearance(['곰상'], '여우상')).toBe('곰상')
  })

  it('읽고 다시 저장해도 같은 값', () => {
    const saved = '두부상, 토끼상, 여우상'
    const { selected, custom } = parseAppearance(saved)
    expect(joinAppearance(selected, custom)).toBe(saved)
  })
})
