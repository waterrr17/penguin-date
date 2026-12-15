export default function PixelIgloo({
  size = 96,
  className = '',
}: {
  size?: number
  className?: string
}) {
  return (
    <svg
      viewBox="0 0 64 58"
      width={size}
      height={Math.round((size * 58) / 64)}
      className={className}
      aria-hidden="true"
      shapeRendering="crispEdges"
    >
      {/* 바닥 그림자 */}
      <rect x="3" y="52" width="58" height="4" fill="#9CB9D4" opacity="0.65" />

      {/* 계단처럼 쌓은 이글루 외곽 */}
      <path
        d="M24 4h16v4h8v4h4v4h4v8h4v8h4v22H0V32h4v-8h4v-8h4v-4h4V8h8V4z"
        fill="#8EB9E3"
      />
      <path
        d="M24 8h16v4h8v4h4v8h4v8h4v20H4V32h4v-8h4v-8h8v-4h4V8z"
        fill="#E9F7FF"
      />

      {/* 얼음 블록의 도트 음영 */}
      <rect x="20" y="12" width="12" height="4" fill="#CBE7F7" />
      <rect x="40" y="16" width="8" height="4" fill="#BEDDF1" />
      <rect x="8" y="24" width="12" height="4" fill="#C7E4F6" />
      <rect x="28" y="20" width="16" height="4" fill="#D5ECF9" />
      <rect x="48" y="28" width="8" height="4" fill="#BBD9EF" />
      <rect x="4" y="36" width="12" height="4" fill="#B9D9EE" />
      <rect x="44" y="40" width="16" height="4" fill="#C8E3F4" />
      <rect x="8" y="48" width="16" height="4" fill="#D1EAF7" />

      {/* 블록 사이의 짧은 선 */}
      <rect x="16" y="16" width="4" height="2" fill="#A7CBE8" />
      <rect x="32" y="24" width="4" height="2" fill="#A7CBE8" />
      <rect x="12" y="32" width="4" height="2" fill="#A7CBE8" />
      <rect x="48" y="36" width="4" height="2" fill="#A7CBE8" />

      {/* 입구 — 픽셀 계단형 아치 */}
      <rect x="24" y="26" width="16" height="4" fill="#769FC8" />
      <rect x="20" y="30" width="24" height="4" fill="#769FC8" />
      <rect x="18" y="34" width="28" height="20" fill="#769FC8" />
      <rect x="26" y="30" width="12" height="4" fill="#294766" />
      <rect x="22" y="34" width="20" height="4" fill="#294766" />
      <rect x="22" y="38" width="20" height="16" fill="#17324E" />
      <rect x="26" y="38" width="12" height="16" fill="#244664" />

      {/* 눈 하이라이트 */}
      <rect x="24" y="8" width="8" height="4" fill="#FFFFFF" />
      <rect x="12" y="20" width="8" height="4" fill="#FFFFFF" opacity="0.8" />
      <rect x="36" y="28" width="8" height="2" fill="#FFFFFF" opacity="0.75" />
    </svg>
  )
}
