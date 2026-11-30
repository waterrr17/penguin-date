import { supabase } from '@/lib/supabase'

// 버그 신고 — 테이블은 직접 못 건드리고 RPC 로만 씁니다
// (docs/supabase-migration-bug-reports.sql)

export interface BugReportInput {
  message: string
  pagePath: string
  errorMessage: string | null
  profileId: string | null
}

// DB 미설정 시 false 반환
export async function submitBugReport(input: BugReportInput): Promise<boolean> {
  if (!supabase) return false

  const { error } = await supabase.rpc('submit_bug_report', {
    p_message: input.message,
    p_page_path: input.pagePath,
    p_error_message: input.errorMessage,
    p_user_agent: typeof navigator === 'undefined' ? null : navigator.userAgent,
    p_profile_id: input.profileId,
  })

  if (error) throw new Error(`신고를 보내지 못했어요: ${error.message}`)
  return true
}

export interface BugReport {
  id: string
  message: string
  pagePath: string | null
  errorMessage: string | null
  userAgent: string | null
  profileId: string | null
  profileName: string | null
  loggedIn: boolean
  resolved: boolean
  createdAt: string
}

interface BugReportRow {
  id: string
  message: string
  page_path: string | null
  error_message: string | null
  user_agent: string | null
  profile_id: string | null
  profile_name: string | null
  logged_in: boolean
  resolved: boolean
  created_at: string
}

export async function fetchBugReports(password: string): Promise<BugReport[] | null> {
  if (!supabase) return null

  const { data, error } = await supabase.rpc('admin_list_bug_reports', {
    p_password: password,
  })

  if (error) throw new Error(error.message)
  return (data as BugReportRow[]).map((row) => ({
    id: row.id,
    message: row.message,
    pagePath: row.page_path,
    errorMessage: row.error_message,
    userAgent: row.user_agent,
    profileId: row.profile_id,
    profileName: row.profile_name,
    loggedIn: row.logged_in,
    resolved: row.resolved,
    createdAt: row.created_at,
  }))
}

export async function setBugReportResolved(
  password: string,
  id: string,
  resolved: boolean,
) {
  if (!supabase) return null

  const { error } = await supabase.rpc('admin_set_bug_report_resolved', {
    p_password: password,
    p_id: id,
    p_resolved: resolved,
  })

  if (error) throw new Error(error.message)
}
