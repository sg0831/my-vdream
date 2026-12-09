import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Alert, Box, Button, Card, CardContent, Chip, Container, Link, Stack, TextField, Typography } from '@mui/material'
import { errMsg } from '../api'
import { homeOf, useAuth } from '../auth'
import ArrowForwardIcon from '@mui/icons-material/ArrowForward'
import { tokens } from '../theme'

const ROLES = [
  { role: 'WORKER', title: '장애인 근로자', color: tokens.mint[700], desc: ['휴대폰 화면으로 출퇴근·업무·업무일지', '담당자·담당 매니저에게 쪽지'] },
  { role: 'COMPANY_MANAGER', title: '기업 담당자', color: tokens.violet[500], desc: ['업무 배정, 업무일지 확인, 근태 관리', '월간 장애인 고용 리포트'] },
  { role: 'VDREAM_MANAGER', title: '브이드림 매니저', color: tokens.violet[700], desc: ['공고 승인, 채용 진행, 상담보고서', '모든 사용자에게 쪽지·단체 발송'] },
  { role: 'SYSTEM_ADMIN', title: '시스템관리자', color: tokens.navy[800], desc: ['기업·계정·공지 관리', '데모 데이터 초기화'] },
]
const PROBLEMS = [
  ['출퇴근을 메신저로 보고', '버튼 한 번으로 기록하고 지각·조퇴·결근을 자동 판정합니다.'],
  ['업무를 메일로 전달', '배정·진행·완료를 근로자와 기업 화면에서 함께 추적합니다.'],
  ['업무일지가 흩어짐', '근무일별로 일지를 제출하고 기업이 확인하거나 보완을 요청합니다.'],
  ['공단 제출 증빙을 수작업으로 준비', '근태·업무일지로 월간 장애인 고용 리포트를 자동 생성합니다(월 60시간, 중증 2배수 참고 판정).'],
  ['연락 창구 혼선', '자기 기업 담당자와 담당 매니저에게만 보낼 수 있는 쪽지를 씁니다.'],
]
const listSx = { m: 0, pl: 2.5, '& li': { mb: 0.75 } }
const GITHUB_URL: string | undefined = import.meta.env.VITE_GITHUB_URL
const ROADMAP = ['Flutter 근로자 앱과 푸시 알림', '전자 근로계약·전자서명', '급여대장 연동으로 유급 근로일수 확정', '고대비 테마와 스크린리더 실사용 점검 확대',
  'RDS·다중 인스턴스 구성과 배치 작업(결근 확정, 알림 요약)']
const STACK = ['FastAPI', 'SQLAlchemy 2', 'MySQL 8.4', 'React 18', 'TypeScript', 'MUI', 'TanStack Query', 'Docker Compose', 'Caddy', 'AWS EC2 · S3', 'GitHub Actions CI/CD']

export default function Landing() {
  const { me, demo, login } = useAuth()
  const nav = useNavigate()
  const [busy, setBusy] = useState('')
  // 오류는 누른 버튼 바로 옆에 보여 준다: 역할 체험은 카드 위, 로그인은 로그인 폼 안
  const [err, setErr] = useState<{ at: 'demo' | 'login'; text: string } | null>(null)
  const [f, setF] = useState({ id: '', pw: '' })
  const enter = async (fn: () => Promise<any>, key: string) => {
    setBusy(key); setErr(null)
    try { const u = await fn(); nav(homeOf(u.role)) } catch (e) { setErr({ at: key === 'login' ? 'login' : 'demo', text: errMsg(e) }) } finally { setBusy('') }
  }
  return (
    <Box sx={{ bgcolor: '#FFFFFF', color: tokens.gray[90], minHeight: '100vh' }}>
      <Box component="header" sx={{ bgcolor: tokens.navy[950], color: '#FFFFFF' }}>
        <Container sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, py: 2 }}>
          <Typography sx={{ fontWeight: 800 }}>
            <Box component="span" sx={{ color: tokens.mint[300] }}>my-vdream</Box>
            <Box component="span" sx={{ color: '#E5E7EB', fontWeight: 400, ml: 1, display: { xs: 'none', sm: 'inline' } }}>포트폴리오 프로젝트</Box>
          </Typography>
          {me
            ? <Button variant="contained" onClick={() => nav(homeOf(me.role))} sx={{ bgcolor: tokens.violet[500], '&:hover': { bgcolor: tokens.violet[700] } }}>{me.name}님 화면으로</Button>
            : <Button variant="outlined" href="#login" sx={{ color: '#FFFFFF', borderColor: '#FFFFFF', '&:hover': { borderColor: '#FFFFFF', bgcolor: 'rgba(255,255,255,0.12)' } }}>로그인</Button>}
        </Container>
        <Container sx={{ pt: { xs: 4, md: 6 }, pb: { xs: 6, md: 10 } }}>
          <Typography component="h1" sx={{ fontSize: { xs: 30, md: 46 }, fontWeight: 800, lineHeight: 1.25 }}>
            장애인 재택근무,<br /><Box component="span" sx={{ color: tokens.mint[500] }}>채용부터 근태·업무·고용 리포트까지</Box> 한곳에서
          </Typography>
          <Typography sx={{ mt: 2, maxWidth: 680, color: '#E5E7EB', fontSize: 18 }}>
            브이드림의 재택근무 관리 방식을 벤치마킹해 근로자, 기업 담당자, 브이드림 매니저가 같은 정보를 보는 시스템을 만들었습니다.
            아래 버튼을 누르면 비밀번호 없이 각 역할의 화면으로 들어갑니다.
          </Typography>
        </Container>
      </Box>
      <Container component="main" sx={{ py: 5 }}>
        <Typography component="h2" variant="h2" sx={{ mb: 2 }}>역할별로 체험하기</Typography>
        {err?.at === 'demo' && <Alert severity="error" role="alert" sx={{ mb: 2 }}>{err.text}</Alert>}
        {/* grid: 폭이 줄어도 카드 폭이 같게 유지된다(마지막 카드만 늘어나지 않음). 버튼은 카드 바닥에 맞춘다 */}
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' }, gap: 2 }}>
          {ROLES.map((r) => (
            <Card key={r.role} variant="outlined" sx={{ display: 'flex', flexDirection: 'column' }}>
              <CardContent sx={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
                <Typography component="h3" sx={{ fontWeight: 700, fontSize: 20, mb: 1 }}>{r.title}</Typography>
                <Typography component="ul" sx={{ ...listSx, color: tokens.gray[60], mb: 2 }}>{r.desc.map((d) => <li key={d}>{d}</li>)}</Typography>
                <Button fullWidth variant="contained" sx={{ mt: 'auto', minHeight: 48, bgcolor: r.color, color: '#FFFFFF', '&:hover': { bgcolor: r.color, filter: 'brightness(0.88)' } }}
                  disabled={!!busy} onClick={() => enter(() => demo(r.role), r.role)}>{busy === r.role ? '들어가는 중…' : `${r.title}로 체험하기`}</Button>
              </CardContent>
            </Card>
          ))}
        </Box>
        <Typography sx={{ mt: 2, color: tokens.gray[60] }}>근로자 화면은 데스크톱에서 휴대폰 크기로 보여 드립니다. 데이터는 가상 인물이며 시스템관리자가 언제든 초기화할 수 있습니다. 실제 개인정보는 입력하지 마세요.</Typography>

        <Stack direction={{ xs: 'column', md: 'row' }} gap={3} sx={{ mt: 6 }}>
          <Box sx={{ flex: 1 }}>
            <Typography component="h2" variant="h2" sx={{ mb: 1 }}>해결하는 문제</Typography>
            <Typography component="ul" sx={listSx}>
              {PROBLEMS.map(([p, a]) => <li key={p}><Box component="span" sx={{ fontWeight: 700 }}>{p}</Box><br />{a}</li>)}
            </Typography>
          </Box>
          <Box sx={{ flex: 1 }}>
            <Typography component="h2" variant="h2" sx={{ mb: 1 }}>아키텍처</Typography>
            <Box role="img" aria-label="브라우저의 React 앱이 Caddy를 거쳐 FastAPI로 요청하고, FastAPI는 MySQL과 S3를 사용합니다. GitHub Actions가 main 머지 시 EC2로 배포합니다."
              sx={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr auto 1fr', alignItems: 'center', gap: 1, textAlign: 'center', fontWeight: 700 }}>
              <Box sx={{ p: 1.5, borderRadius: 2, bgcolor: tokens.mint[50], color: tokens.gray[90], border: `2px solid ${tokens.mint[500]}` }}>React SPA<br />/ · /m · /admin</Box><ArrowForwardIcon sx={{ color: tokens.gray[60] }} />
              <Box sx={{ p: 1.5, borderRadius: 2, bgcolor: tokens.violet[50], color: tokens.violet[700] }}>Caddy<br />HTTPS</Box><ArrowForwardIcon sx={{ color: tokens.gray[60] }} />
              <Box sx={{ p: 1.5, borderRadius: 2, bgcolor: tokens.violet[50], color: tokens.violet[700] }}>FastAPI<br />MySQL · S3</Box>
            </Box>
            <Typography sx={{ mt: 1, color: tokens.gray[60] }}>main 브랜치에 PR이 머지되면 GitHub Actions가 이미지를 빌드해 GHCR에 올리고 EC2에 자동 배포합니다.</Typography>
            <Stack direction="row" flexWrap="wrap" gap={1} sx={{ mt: 2 }}>{STACK.map((s) => <Chip key={s} label={s} />)}</Stack>
          </Box>
        </Stack>

        <Box sx={{ mt: 6 }}>
          <Typography component="h2" variant="h2" sx={{ mb: 1 }}>확장 계획</Typography>
          <Typography sx={{ color: tokens.gray[60], mb: 1 }}>2주 범위에서 뺀 항목입니다. 전체 설계는 저장소의 docs/archive에 남겨 두었습니다.</Typography>
          <Typography component="ul" sx={listSx}>{ROADMAP.map((t) => <li key={t}>{t}</li>)}</Typography>
        </Box>

        <Box id="login" sx={{ mt: 6, maxWidth: 420, scrollMarginTop: 24 }}>
          <Typography component="h2" variant="h3" sx={{ mb: 1 }}>아이디로 로그인</Typography>
          <Stack spacing={1.5} component="form" onSubmit={(e) => { e.preventDefault(); enter(() => login(f.id, f.pw), 'login') }}>
            <TextField size="small" label="아이디" value={f.id} onChange={(e) => { setF({ ...f, id: e.target.value }); setErr(null) }} autoComplete="username" error={err?.at === 'login'} />
            <TextField size="small" label="비밀번호" type="password" value={f.pw} onChange={(e) => { setF({ ...f, pw: e.target.value }); setErr(null) }} autoComplete="current-password" error={err?.at === 'login'} />
            {err?.at === 'login' && <Alert severity="error" role="alert">{err.text}</Alert>}
            <Button type="submit" variant="outlined" disabled={!!busy || !f.id.trim() || !f.pw}>{busy === 'login' ? '로그인하는 중…' : '로그인'}</Button>
          </Stack>
        </Box>
        <Typography sx={{ mt: 6, color: tokens.gray[60] }}>
          브랜드 색은 브이드림·브이매치·브이워크 사이트에서 조사한 값을 사용했으며 로고는 사용하지 않았습니다. 이 사이트는 브이드림과 관련 없는 개인 포트폴리오입니다.
          {GITHUB_URL && <>{' '}<Link href={GITHUB_URL} color="inherit" target="_blank" rel="noreferrer">GitHub 저장소</Link></>}
        </Typography>
      </Container>
    </Box>
  )
}
