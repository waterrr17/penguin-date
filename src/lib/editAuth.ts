// 상세 페이지에서 비밀번호 확인 후 수정 페이지로 넘어갈 때
// 확인된 비밀번호를 잠시 보관하는 sessionStorage 키
export const EDIT_PASSWORD_KEY = 'penguinting-edit-password'

// 로그인한 본인이 수정할 때는 비밀번호가 없습니다.
// 빈 문자열을 넣으면 수정 페이지의 "비밀번호 확인 안 거쳤음" 검사에 걸리므로
// 이 표식을 대신 넣어둡니다. DB 쪽 can_manage() 는 로그인한 본인이면
// auth.uid() 로 통과시키고, 이 표식은 bcrypt 비교에서 false 가 되므로
// 비밀번호 경로를 잘못 열지 않습니다
export const ACCOUNT_SESSION = '__account__'
