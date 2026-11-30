// 조약돌을 받은 사람에게 Gmail SMTP 로 알림 메일을 보내는 Edge Function.
// DB 트리거(notify_pebble, docs/supabase-migration-pebbles.sql)가 pg_net 으로 부릅니다.
//
// 필요한 secrets (supabase secrets set ...):
//   GMAIL_USER          보내는 Gmail 주소 (로그인 메일 SMTP 에 쓰는 것과 같아도 됩니다)
//   GMAIL_APP_PASSWORD  그 Gmail 의 앱 비밀번호 (16자리)
//   WEBHOOK_SECRET      아무 긴 문자열. Vault 의 pebble_mail_secret 과 같은 값
//   SITE_URL            (선택) 기본값 https://waterrr17.github.io/penguin-date
//
// 배포: supabase functions deploy notify-pebble --no-verify-jwt
//   (트리거가 JWT 없이 부르므로 JWT 검사는 끄고, 대신 WEBHOOK_SECRET 헤더로 확인합니다)
// Supabase Edge Functions 는 587 포트가 막혀 있어서 465(SSL)로 보냅니다.

// denomailer 는 한글 제목을 여러 줄로 접을 때 헤더가 깨져서 본문 원문이 그대로 보였습니다.
// 인코딩이 검증된 nodemailer 를 씁니다
import nodemailer from 'npm:nodemailer@6.9.16'

interface Payload {
  to: string
  fromName: string | null
  message: string | null
  matched: boolean
}

const escapeHtml = (text: string) =>
  text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('method not allowed', { status: 405 })

  const secret = Deno.env.get('WEBHOOK_SECRET')
  if (!secret || req.headers.get('x-webhook-secret') !== secret) {
    return new Response('unauthorized', { status: 401 })
  }

  const user = Deno.env.get('GMAIL_USER')
  const pass = Deno.env.get('GMAIL_APP_PASSWORD')
  if (!user || !pass) return new Response('mail not configured', { status: 500 })

  let payload: Payload
  try {
    payload = await req.json()
  } catch {
    return new Response('bad json', { status: 400 })
  }
  if (!payload.to) return new Response('no recipient', { status: 400 })

  const siteUrl = Deno.env.get('SITE_URL') ?? 'https://waterrr17.github.io/penguin-date'
  const link = `${siteUrl}/pebbles`
  const sender = payload.fromName ?? '어떤 펭귄'
  const message = payload.message ?? '만나보고 싶어요'

  const subject = payload.matched
    ? `[펭귄팅] ${sender} 님과 조약돌을 주고받았어요! 🎉`
    : `[펭귄팅] ${sender} 님이 조약돌을 보냈어요 🪨`

  const headline = payload.matched
    ? '서로 조약돌을 주고받아 매칭이 성사됐어요! 주선자가 곧 연결해 드릴 거예요.'
    : '마음에 들면 나도 조약돌을 건네 보세요. 서로 주고받으면 매칭돼요.'

  const text = [
    `${sender} 님이 조약돌과 함께 한마디를 남겼어요.`,
    '',
    `“${message}”`,
    '',
    headline,
    '',
    `관심 목록 보기: ${link}`,
  ].join('\n')

  const html = `
<div style="font-family: -apple-system, 'Apple SD Gothic Neo', sans-serif; max-width: 420px; margin: 0 auto; padding: 24px; color: #334155;">
  <p style="font-size: 32px; margin: 0 0 8px;">🐧🪨</p>
  <p style="font-size: 15px; margin: 0 0 16px;"><b>${escapeHtml(sender)}</b> 님이 조약돌과 함께 한마디를 남겼어요.</p>
  <p style="font-size: 15px; background: #F4F8FE; border: 1px solid #E3ECFC; border-radius: 16px; padding: 14px 16px; margin: 0 0 16px; white-space: pre-line;">“${escapeHtml(message)}”</p>
  <p style="font-size: 13px; color: #64748B; margin: 0 0 20px;">${escapeHtml(headline)}</p>
  <a href="${link}" style="display: inline-block; background: #7FA3EE; color: #fff; text-decoration: none; font-size: 14px; font-weight: 600; padding: 12px 20px; border-radius: 16px;">관심 목록 보기</a>
</div>`

  const transporter = nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    auth: { user, pass },
  })

  try {
    await transporter.sendMail({
      from: { name: '펭귄팅', address: user },
      to: payload.to,
      subject,
      text,
      html,
    })
  } catch (err) {
    // 실패 사유는 net._http_response 에서 확인할 수 있습니다
    return new Response(`send failed: ${err instanceof Error ? err.message : String(err)}`, {
      status: 502,
    })
  } finally {
    transporter.close()
  }

  return new Response('ok')
})
