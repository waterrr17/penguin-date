import type { Profile } from '@/types'

// Profile 은 필드가 많아 테스트마다 다 적을 수 없습니다.
// 궁합과 무관한 값은 여기서 채우고, 테스트는 관심 있는 필드만 덮어씁니다
const BASE: Profile = {
  id: 'base',
  name: '펭귄',
  birthYear: 1995,
  gender: 'female',
  height: 165,
  job: '개발',
  mbti: 'INTJ',
  residence: '서울',
  hobbies: null,
  drinking: '보통이에요',
  smoking: '비흡연자',
  religion: '무교',
  idealBirthYearMin: null,
  idealBirthYearMax: null,
  idealHeightMin: null,
  idealHeightMax: null,
  idealAppearance: '-',
  idealMustHave: '-',
  matchmakerId: null,
  matchmakerName: '',
  relationship: '지인',
  bio: '',
  penguinLook: null,
  isActive: true,
  userId: null,
  createdAt: '2026-01-01T00:00:00.000Z',
}

export function profile(overrides: Partial<Profile> = {}): Profile {
  return { ...BASE, ...overrides }
}
