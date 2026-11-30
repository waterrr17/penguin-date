'use client'

import { useEffect, useState } from 'react'
import { fetchMyProfileId } from '@/lib/auth'
import { submitBugReport } from '@/lib/bugReports'
import { toast } from '@/components/common/Toast'

const MAX_LENGTH = 2000

interface Request {
  id: number
  /** 에러 토스트에서 열었다면 그때 뜬 문구 — 관리자에게 같이 보냅니다 */
  errorMessage: string | null
}

let nextId = 1
let listener: ((req: Request) => void) | null = null

// 어디서든 `openBugReport()` 로 신고 창을 띄웁니다.
// 에러 토스트에서 열 때는 `openBugReport({ errorMessage })`
export function openBugReport(options?: { errorMessage?: string }) {
  listener?.({ id: nextId++, errorMessage: options?.errorMessage ?? null })
}

// 루트 레이아웃에 한 번만 넣어두면 어디서든 openBugReport()를 쓸 수 있습니다
export default function BugReportHost() {
  const [request, setRequest] = useState<Request | null>(null)
  const [message, setMessage] = useState('')
  const [sending, setSending] = useState(false)

  useEffect(() => {
    listener = (req) => {
      setRequest(req)
      setMessage('')
    }
    return () => {
      listener = null
    }
  }, [])

  if (!request) return null

  const close = () => {
    if (sending) return
    setRequest(null)
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const text = message.trim()
    if (sending || !text) return

    setSending(true)
    try {
      // 로그인했다면 내 펭귄을 같이 보냅니다 (확인 실패해도 신고는 보냅니다)
      let profileId: string | null = null
      try {
        profileId = await fetchMyProfileId()
      } catch {
        profileId = null
      }

      const ok = await submitBugReport({
        message: text,
        pagePath: window.location.pathname + window.location.search,
        errorMessage: request.errorMessage,
        profileId,
      })
      if (!ok) {
        toast('아직 DB가 연결되지 않았어요 🐧', 'error')
        return
      }
      setRequest(null)
      toast('신고를 보냈어요. 고마워요 🐧')
    } catch (err) {
      toast(err instanceof Error ? err.message : '신고를 보내지 못했어요', 'error')
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[65] flex items-end sm:items-center justify-center" onClick={close}>
      <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" />
      <form
        onSubmit={submit}
        onClick={(e) => e.stopPropagation()}
        className="animate-toast-in relative w-full max-w-sm bg-white rounded-t-3xl sm:rounded-3xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-xl flex flex-col gap-3"
      >
        <div className="flex flex-col gap-1">
          <h2 className="font-display text-lg text-slate-800">버그 신고 🐞</h2>
          <p className="text-xs text-slate-500">
            어떤 화면에서 무엇을 하다가 문제가 생겼는지 적어주세요. 관리자에게 전달돼요.
          </p>
        </div>

        {request.errorMessage && (
          <p className="text-xs text-rose-500 bg-rose-50 border border-rose-100 rounded-xl px-3 py-2">
            {request.errorMessage}
          </p>
        )}

        <textarea
          autoFocus
          value={message}
          maxLength={MAX_LENGTH}
          onChange={(e) => setMessage(e.target.value)}
          rows={5}
          placeholder="예) 프로필 수정 버튼을 눌렀는데 아무 반응이 없어요"
          className="w-full resize-none bg-peri-50 rounded-2xl px-4 py-3 text-sm text-slate-700 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-peri-200"
        />
        <p className="-mt-1 text-[11px] text-slate-400 text-right">
          {message.length} / {MAX_LENGTH}
        </p>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={close}
            disabled={sending}
            className="flex-1 py-3 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-500 text-sm font-semibold transition-colors"
          >
            취소
          </button>
          <button
            type="submit"
            disabled={sending || !message.trim()}
            className="flex-1 py-3 rounded-2xl bg-peri-400 hover:bg-peri-500 disabled:opacity-60 disabled:pointer-events-none text-white text-sm font-semibold transition-colors"
          >
            {sending ? '보내는 중...' : '보내기'}
          </button>
        </div>
      </form>
    </div>
  )
}
