'use client'

import { useEffect, useState } from 'react'
import { openBugReport } from '@/components/common/BugReportDialog'

type ToastTone = 'default' | 'error'

interface ToastOptions {
  /** 예상 못 한 에러일 때 true — "신고하기" 버튼이 붙고 조금 더 오래 보입니다 */
  report?: boolean
}

interface ToastItem {
  id: number
  message: string
  tone: ToastTone
  report: boolean
}

let nextId = 1
let listeners: ((items: ToastItem[]) => void)[] = []
let items: ToastItem[] = []

const emit = () => listeners.forEach((listen) => listen(items))

const dismiss = (id: number) => {
  items = items.filter((item) => item.id !== id)
  emit()
}

// 다른 화면 어디서든 `toast('저장했어요')` 처럼 부르면 됩니다 (alert 대체).
// 에러 메시지는 `toast(message, 'error')`.
// 비밀번호 틀림 같은 안내 말고, catch 로 잡힌 예상 못 한 에러에는
// `toast(message, 'error', { report: true })` 로 신고 버튼을 붙여주세요
export function toast(
  message: string,
  tone: ToastTone = 'default',
  options?: ToastOptions,
) {
  const id = nextId++
  const report = options?.report ?? false
  items = [...items, { id, message, tone, report }]
  emit()
  // 버튼을 누를 시간을 주려고 신고 가능한 토스트는 더 오래 둡니다
  setTimeout(() => dismiss(id), report ? 6000 : 2600)
}

// 루트 레이아웃에 한 번만 넣어두면 어디서든 toast()가 화면에 보입니다
export default function ToastHost() {
  const [visible, setVisible] = useState<ToastItem[]>([])

  useEffect(() => {
    listeners.push(setVisible)
    return () => {
      listeners = listeners.filter((listen) => listen !== setVisible)
    }
  }, [])

  if (visible.length === 0) return null

  return (
    <div className="fixed bottom-5 inset-x-4 z-[70] flex flex-col items-center gap-2 pointer-events-none">
      {visible.map((item) => (
        <div
          key={item.id}
          className={`animate-toast-in max-w-sm w-full sm:w-auto px-4 py-3 rounded-2xl shadow-lg text-sm font-medium backdrop-blur-sm ${
            item.tone === 'error'
              ? 'bg-rose-500/95 text-white'
              : 'bg-slate-800/95 text-white'
          } ${item.report ? 'pointer-events-auto flex items-center gap-3 text-left' : 'text-center'}`}
        >
          <span className={item.report ? 'flex-1 min-w-0' : ''}>{item.message}</span>
          {item.report && (
            <button
              type="button"
              onClick={() => {
                dismiss(item.id)
                openBugReport({ errorMessage: item.message })
              }}
              className="shrink-0 min-h-[32px] px-3 rounded-full bg-white/20 hover:bg-white/30 text-white text-xs font-semibold transition-colors"
            >
              신고하기
            </button>
          )}
        </div>
      ))}
    </div>
  )
}
