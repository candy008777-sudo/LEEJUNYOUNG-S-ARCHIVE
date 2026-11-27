# GitHub / Vercel 관리자 연결

## 현재 구현 범위
- `/admin/`: 기존 블록 에디터 + GitHub 로그인 + 프로젝트 게시 버튼.
- `/api/admin`: 로그인 상태, OAuth callback, 업로드, 게시, 배포 확인.
- `content/projects/<id>.json`: 프로젝트별 게시 데이터. 초안은 브라우저 localStorage에만 저장.
- `content/render.js`: 미리보기와 실제 HTML 생성에 함께 사용하는 렌더러.
- `<id>.html`: JSON에서 생성된 정적 페이지. 데이터·페이지·WORKS 목록(`content/projects/index.json`)은 하나의 Git commit으로 게시.
- 이미지: WebP/PNG/JPEG/GIF, 개당 최대 3MB. 서버가 시그니처 확인 후 Git blob으로 업로드하고 게시 시 트리에 연결.
- 기존 영상 경로는 유지. 새 영상 업로드, 다른 프로젝트 게시, 메인/WORKS 썸네일 편집은 아직 미지원.

## 계정에서 해야 할 설정
1. GitHub Settings → Developer settings → GitHub Apps → New GitHub App.
2. Homepage: `https://leejunyoung-s-archive.vercel.app`
3. Callback: `https://leejunyoung-s-archive.vercel.app/api/admin?action=callback`
4. Webhook Active 해제. Repository Contents: Read and write. Metadata 기본 읽기. 추가 권한 불필요.
5. Only on this account. 앱 생성 후 Install App에서 `LEEJUNYOUNG-S-ARCHIVE`만 설치 대상으로 선택.
6. Client ID와 새 Client secret 확인. 이 구현은 사용자 토큰을 사용하므로 앱 개인 키나 PAT는 필요 없음.
7. Vercel 프로젝트 Settings → Environment Variables → Production:
   - `SITE_URL`: 위 사이트의 origin (끝 `/` 없이)
   - `GITHUB_REPOSITORY`: `candy008777-sudo/LEEJUNYOUNG-S-ARCHIVE`
   - `GITHUB_BRANCH`: `main` (현재 로컬 브랜치; Vercel Production Branch도 확인)
   - `ADMIN_GITHUB_LOGIN`: `candy008777-sudo`
   - `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`: 앱 값
   - `SESSION_SECRET`: 32자 이상 새 무작위 값. 로컬에서 `openssl rand -hex 32`로 생성 후 직접 입력.
8. Framework Preset: Other. Build: `npm run build`, Output: `public`, Node: 22.x. 환경변수 추가 후 재배포.
9. `/admin/` 접속 → GitHub 로그인 → 프로젝트 편집 → 게시.

비밀 값을 소스, GitHub, 채팅, 브라우저 localStorage에 넣지 마세요. 설정 전 API는 503으로 쓰기를 막습니다.

## 동작과 제한
- 사용자 액세스 토큰은 서버에서 암호화한 HttpOnly/Secure/SameSite 쿠키에 보관. 세션 최대 8시간; 만료 후 재로그인.
- 고정한 관리자 계정과 저장소만 사용. 게시 경로는 허용된 프로젝트 ID의 JSON/HTML과 검증한 이미지로 한정.
- 변경 요청은 Origin과 CSRF 토큰 확인. HTML 텍스트는 escape하고 데이터 스키마를 검증.
- Git blob SHA로 동시 편집 충돌 감지. Git ref 업데이트는 force:false. 충돌 시 자동 덮어쓰기 없음.
- 단일 Git commit 후 Vercel 자동 배포를 기다림. 공개 JSON의 revision을 확인해야 게시 완료 표시.
- 배포 실패/지연 시 GitHub에는 저장됐어도 공개 사이트는 이전 버전일 수 있음. Vercel Deployments 확인.
- 이미지를 삭제해도 Git 이력 및 이전 업로드 파일은 자동 삭제하지 않음.
- 공개 저장소/사이트에 게시된 데이터는 공개됨. 비공개 원고는 브라우저 초안으로만 보관.
- 브라우저 초안은 다른 기기에 동기화되지 않음. 기존 admin-demo의 초안을 자동 이관하지 않음.

## 검증
`npm test` — 권한/CSRF, 세션, 파일 형식, XSS escaping, 충돌, 원자적 게시 테스트.
`npm run build` — 공개 파일만 public/로 출력. 환경변수·서버 코드·테스트는 정적 출력에서 제외.
`npm run dev` — localhost:8768. 계정 설정 없이는 미리보기와 설정 안내만 동작하며 인증 우회 없음.
실제 GitHub OAuth / Vercel 배포는 계정 설정 뒤 추가 검증 필요.

## 되돌리기
콘텐츠 게시 commit을 GitHub에서 revert하면 Vercel이 이전 내용을 재배포합니다.
연결 코드 최초 배포도 별도 commit으로 남겨 되돌릴 수 있게 관리하세요.

## 프로젝트 추가와 기존 디자인
- 기존 7개 프로젝트와 `project-<UUID>` 주소의 새 프로젝트를 지원합니다. 예약된 사이트 페이지는 덮어쓸 수 없습니다.
- 새 프로젝트는 목록의 “새 프로젝트”에서 만들고 제목·소개·글/이미지 블록을 편집합니다.
- WORKS 썸네일을 따로 선택하거나 첫 이미지로 자동 지정합니다. 새 게시물은 WORKS의 맨 앞에 추가됩니다.
- 기존 NEXUS/Glow 인터랙션은 검증된 `content/templates.json`의 원본 블록으로 유지됩니다. 전용 블록은 순서 변경/삭제만 지원하며 내부 이미지는 아직 편집하지 않습니다.
- 초안은 비공개 브라우저 저장, “프로젝트 게시”는 공개 배포입니다. 공개 예정 콘텐츠는 게시 전까지 초안으로 저장하세요.
- 이전 버전에서 저장한 초안은 백업한 뒤 “최신 게시본 불러오기”로 게시 기준을 연결합니다.
