// 이상형 외모 — 여러 개 고를 수 있습니다 (등록·수정 화면)

export const APPEARANCE_OPTIONS = [
  '두부상',
  '아랍상',
  '고양이상',
  '강아지상',
  '토끼상',
  '곰상',
  '공룡상',
  '직접 입력',
]
export const CUSTOM_APPEARANCE = '직접 입력'

// 외모는 여러 개를 고를 수 있습니다. DB 에는 지금처럼 글자 한 칸에
// '강아지상, 곰상, (직접 입력한 값)' 형태로 저장합니다.
// 폼 안에서는 고른 칩들을 쉼표로 이어 idealAppearance 에 담아 둡니다
const APPEARANCE_SEPARATOR = ', '

export const splitAppearance = (value: string) =>
  value
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean)

// 저장된 값 → 고른 칩 목록 + 직접 입력 값 (목록에 없는 값은 모두 직접 입력으로 봅니다)
export function parseAppearance(saved: string) {
  const parts = splitAppearance(saved)
  const presets = parts.filter(
    (v) => v !== CUSTOM_APPEARANCE && APPEARANCE_OPTIONS.includes(v),
  )
  const custom = parts.filter((v) => !APPEARANCE_OPTIONS.includes(v))
  return {
    selected: custom.length > 0 ? [...presets, CUSTOM_APPEARANCE] : presets,
    custom: custom.join(APPEARANCE_SEPARATOR),
  }
}

// 고른 칩 목록 + 직접 입력 값 → 저장할 값
export function joinAppearance(selected: string[], custom: string) {
  return APPEARANCE_OPTIONS.flatMap((opt) =>
    !selected.includes(opt)
      ? []
      : opt === CUSTOM_APPEARANCE
        ? custom.trim()
          ? [custom.trim()]
          : []
        : [opt],
  ).join(APPEARANCE_SEPARATOR)
}
