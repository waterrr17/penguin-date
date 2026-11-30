// 도트(픽셀) 조약돌 🪨 — 펭귄 아바타와 같은 도트 감성으로 맞춥니다.
// 한 글자가 한 칸입니다:  . 빈칸  o 테두리  h 하이라이트  l 밝은 면  m 중간  d 그림자
const PEBBLE = [
  '.....oooooo....',
  '...oolllllmoo..',
  '..olhhllllmmmo.',
  '.olhhllllmmmmdo',
  '.ollllllmmmmmdo',
  'olllllmmmmmmddo',
  'ommmmmmmmmmddo.',
  '.ommmmmmmddddo.',
  '..oodddddddoo..',
  '....ooooooo....',
]

const WIDTH = PEBBLE[0].length
const HEIGHT = PEBBLE.length

// 너무 진하지 않은 푸른 회색 — peri 팔레트와 어울리게
const FILLED: Record<string, string> = {
  o: '#6B7A90',
  h: '#F4F7FB',
  l: '#D6DEE9',
  m: '#B3BFD0',
  d: '#8F9DB2',
}

// 다 쓴 자리는 테두리만 흐리게 남깁니다
const EMPTY: Record<string, string> = {
  o: '#D5DCE6',
}

const cells = PEBBLE.flatMap((row, y) =>
  [...row].map((ch, x) => ({ x, y, ch })).filter(({ ch }) => ch !== '.'),
)

interface Props {
  /** 가로 픽셀 크기 (세로는 비율대로) */
  size?: number
  /** 다 쓴 조약돌 자리 */
  empty?: boolean
  className?: string
}

export default function PixelPebble({ size = 30, empty = false, className = '' }: Props) {
  const palette = empty ? EMPTY : FILLED
  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      width={size}
      height={(size * HEIGHT) / WIDTH}
      shapeRendering="crispEdges"
      aria-hidden
      className={`shrink-0 ${className}`}
    >
      {cells.map(({ x, y, ch }) => {
        const fill = palette[ch]
        if (!fill) return null
        return <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill={fill} />
      })}
    </svg>
  )
}
