import { Children, createContext, isValidElement, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Alert, Badge, Box, Button, Card, CardContent, Chip, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, Menu, MenuItem,
  Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography, alpha, useMediaQuery, useTheme,
} from '@mui/material'
import MailOutlineIcon from '@mui/icons-material/MailOutline'
import NotificationsNoneIcon from '@mui/icons-material/NotificationsNone'
import SwapHorizIcon from '@mui/icons-material/SwapHoriz'
import OpenInNewIcon from '@mui/icons-material/OpenInNew'
import HomeOutlinedIcon from '@mui/icons-material/HomeOutlined'
import DarkModeOutlinedIcon from '@mui/icons-material/DarkModeOutlined'
import LightModeOutlinedIcon from '@mui/icons-material/LightModeOutlined'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import { errMsg, get } from './api'
import { homeOf, useAuth } from './auth'
import { WEEK, WEEK_KO } from './labels'
import { lb, tone, tokens } from './labels-tokens'

export { lb, tone }

export function useQ<T = any>(key: unknown[], url: string, params?: object, opts: object = {}) {
  return useQuery<T>({ queryKey: [...key, params], queryFn: () => get<T>(url, params), ...opts })
}

/** 검색어·필터를 바꿔 다시 불러오는 목록에 쓴다. 새 결과가 올 때까지 이전 목록을 그대로 보여 줘 화면이 비었다가 채워지지 않는다 */
export const KEEP = { placeholderData: keepPreviousData }

/** 날짜 입력칸의 최댓값. 브라우저가 연도를 6자리까지 받지 않게 한다 */
export const DATE_MAX = '9999-12-31'
export const MONTH_MAX = '9999-12'

/** 입력값을 조금 늦게 따라가는 값. 글자를 칠 때마다 서버에 묻지 않게 한다 */
export function useDebounced<T>(value: T, ms = 300): T {
  const [v, setV] = useState(value)
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t) }, [value, ms])
  return v
}

/** 대화상자가 닫히는 동안에도 마지막 값을 유지한다 (닫힘 애니메이션 중에 제목·내용이 다른 것으로 바뀌어 보이지 않게) */
export function useLast<T>(v: T | null | undefined): T | null | undefined {
  const r = useRef(v)
  if (v != null) r.current = v
  return v ?? r.current
}

/** 변경 요청 + 결과를 화면 텍스트로 남기는 훅 (자동 닫힘 토스트 금지, ACCS-008) */
export function useAct() {
  const qc = useQueryClient()
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const m = useMutation({
    mutationFn: async ({ fn }: { fn: () => Promise<any>; done?: string }) => fn(),
    onSuccess: (_d, v) => { qc.invalidateQueries(); if (v.done) setMsg({ ok: true, text: v.done }) },
    onError: (e) => setMsg({ ok: false, text: errMsg(e) }),
  })
  const run = (fn: () => Promise<any>, done?: string) => m.mutateAsync({ fn, done }).catch(() => undefined)
  return { run, busy: m.isPending, msg, setMsg }
}

type Msg = { ok: boolean; text: string } | null

/** 대화상자 안의 저장 요청. 실패는 대화상자 안에만 보여 주고(뒤쪽 페이지에 겹쳐 뜨지 않게), 성공 문구는 페이지에 남긴다 */
export function useDialogAct(page: { setMsg: (m: Msg) => void }) {
  const d = useAct()
  const run = async (fn: () => Promise<any>, done?: string) => {
    const r = await d.run(fn)
    if (r !== undefined && done) page.setMsg({ ok: true, text: done })
    return r
  }
  // clear: 대화상자를 열거나 값을 고치면 지난 오류를 지운다
  return { run, busy: d.busy, error: d.msg && !d.msg.ok ? d.msg.text : null, clear: () => d.setMsg(null) }
}

export function DialogError({ text }: { text: string | null }) {
  return text ? <Alert severity="error" role="alert">{text}</Alert> : null
}

export function Status({ msg }: { msg: Msg }) {
  const ref = useRef<HTMLDivElement>(null)
  // 긴 화면 아래쪽에서 누른 버튼의 결과가 화면 밖에 뜨면 놓친다. 새 문구가 뜨면 보이는 곳까지 스크롤한다
  useEffect(() => { if (msg) ref.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' }) }, [msg])
  return (
    <Box ref={ref} role="status" aria-live="polite" sx={{ my: msg ? 1.5 : 0 }}>
      {msg && <Alert severity={msg.ok ? 'success' : 'error'}>{msg.text}</Alert>}
    </Box>
  )
}

export function StatusChip({ value, label }: { value?: string | null; label?: string }) {
  const dark = useTheme().palette.mode === 'dark'
  const c = tone(value)
  const s = c === 'default' ? null : tokens.status[c]
  // 다크 모드에서 연한 파스텔 배경을 그대로 쓰면 어두운 화면에서 칩만 튀므로 상태색을 옅게 섞는다
  const sx = !s ? { fontWeight: 700 } : dark ? { bgcolor: alpha(s.main, 0.2), color: s.textDark, fontWeight: 700 } : { bgcolor: s.bg, color: s.text, fontWeight: 700 }
  return <Chip component="span" size="small" label={label ?? lb(value)} sx={sx} />
}

/** 색 있는 바탕(앱바, 남색 카드) 위 color="inherit" 버튼의 호버. 기본값(검정 4%)은 어두운 바탕에서 보이지 않는다 */
export const INHERIT_HOVER = { '&:hover': { bgcolor: 'color-mix(in srgb, currentColor 12%, transparent)' } }

/** 레이아웃이 쪽 제목 바로 아래에 넣을 내용(관리 화면의 안내 카드). 제목이 항상 본문의 첫 요소가 되게 한다 */
export const PageExtra = createContext<ReactNode>(null)

export function PageTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null)
  const extra = useContext(PageExtra)
  useEffect(() => { ref.current?.focus() }, [])
  return (
    <>
      <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 2, gap: 1, flexWrap: 'wrap' }}>
        <Typography variant="h1" component="h1" tabIndex={-1} ref={ref} sx={{ outline: 'none' }}>{children}</Typography>
        {action}
      </Stack>
      {extra}
    </>
  )
}

export function Section({ title, children, action }: { title?: string; children: ReactNode; action?: ReactNode }) {
  return (
    <Card variant="outlined" sx={{ mb: 2 }}>
      <CardContent>
        {(title || action) && (
          <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.5 }}>
            {title && <Typography variant="h3" component="h2">{title}</Typography>}
            {action}
          </Stack>
        )}
        {children}
      </CardContent>
    </Card>
  )
}

/** 통계 카드 묶음. 카드 수에 맞춰 열 수를 정해 줄마다 카드 수가 고르게 나뉘고(7+2처럼 치우치지 않음) 오른쪽이 비지 않는다.
 *  나누어떨어지지 않으면(4+3, 5+4) 마지막 줄 카드를 넓혀 빈 칸 없이 채운다.
 *  같은 줄 카드끼리 라벨·숫자·보조 줄의 높이를 맞추고, 한 장이라도 보조 줄이 있으면 모든 카드가 그 줄 높이를 비워 둬 줄마다 카드 높이가 같다.
 *  카드는 Fragment로 묶지 말고 바로 넣어야 개수를 셀 수 있다 */
const StatHint = createContext(false)
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a)

export function StatGrid({ children }: { children: ReactNode }) {
  const theme = useTheme()
  const items = Children.toArray(children)
  const n = Math.max(items.length, 1)
  const anyHint = items.some((c) => isValidElement<{ hint?: string }>(c) && !!c.props.hint)
  const sx: Record<string, unknown> = { display: 'grid', columnGap: 2, rowGap: 2, mb: 2 }
  for (const [bp, max] of [['xs', 2], ['sm', 3], ['md', 4], ['lg', 5]] as const) {
    const rows = Math.ceil(n / max)
    const cols = Math.ceil(n / rows)  // 줄 수에 고르게 나눈 열 수
    const last = n - cols * (rows - 1)  // 마지막 줄 카드 수
    const tracks = (cols * last) / gcd(cols, last)  // 두 수의 최소공배수만큼 칸을 나눠 두 줄 모두 꽉 채운다
    sx[theme.breakpoints.up(bp)] = {
      gridTemplateColumns: `repeat(${tracks}, minmax(0, 1fr))`,
      // :nth-child(n)은 모든 카드에 맞는다. 아래 마지막 줄 규칙과 우선순위를 같게 해 큰 화면 규칙이 작은 화면 규칙을 항상 덮는다
      '& > :nth-child(n)': { gridColumn: `span ${tracks / cols}` },
      [`& > :nth-last-child(-n+${last})`]: { gridColumn: `span ${tracks / last}` },
    }
  }
  return <StatHint.Provider value={anyHint}><Box sx={sx}>{children}</Box></StatHint.Provider>
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  const reserveHint = useContext(StatHint)
  // subgrid: 라벨이 두 줄로 감긴 카드가 있어도 같은 줄의 숫자가 같은 높이에 놓인다
  const sub = { display: 'grid', gridRow: 'span 3', gridTemplateRows: 'subgrid', rowGap: 0 }
  return (
    <Card variant="outlined" sx={sub}>
      <CardContent sx={sub}>
        <Typography variant="body2" color="text.secondary">{label}</Typography>
        <Typography sx={{ fontSize: 28, fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{value}</Typography>
        {/* 보조 줄이 없는 카드도 같은 묶음에 보조 줄이 있으면 한 줄을 비워 둔다 (줄마다 카드 높이가 달라지지 않게) */}
        <Typography variant="body2" color="text.secondary" aria-hidden={!hint || undefined}>{hint || (reserveHint ? <>&nbsp;</> : null)}</Typography>
      </CardContent>
    </Card>
  )
}

export function Loading({ q }: { q: { isLoading: boolean; error: unknown } }) {
  if (q.isLoading) return <Typography role="status">불러오는 중입니다…</Typography>
  if (q.error) return <Alert severity="error">{errMsg(q.error)}</Alert>
  return null
}

export function Empty({ text = '표시할 내용이 없습니다.' }: { text?: string }) {
  return <Typography color="text.secondary" sx={{ py: 2 }}>{text}</Typography>
}

/** wrap: 긴 글이 들어가는 열. 이 열만 줄바꿈되고, 날짜·이름·상태 같은 나머지 열은 한 줄로 유지한다 */
export type Col<T> = { label: string; render: (r: T) => ReactNode; width?: number | string; wrap?: boolean; minWidth?: number }
export function DataTable<T>({ rows, cols, onRow, caption }: { rows: T[]; cols: Col<T>[]; onRow?: (r: T) => void; caption: string }) {
  if (!rows.length) return <Empty />
  return (
    <TableContainer>
      <Table size="small">
        <caption style={{ position: 'absolute', left: -9999 }}>{caption}</caption>
        <TableHead><TableRow>{cols.map((c) => <TableCell key={c.label} scope="col" sx={{ fontWeight: 700, width: c.width, whiteSpace: 'nowrap' }}>{c.label}</TableCell>)}</TableRow></TableHead>
        <TableBody>
          {rows.map((r, i) => (
            <TableRow key={i} hover={!!onRow} onClick={onRow ? () => onRow(r) : undefined} sx={onRow ? { cursor: 'pointer' } : undefined}
              // 행 안의 버튼에서 누른 Enter는 그 버튼의 동작만 하게 한다 (행 이동이 함께 일어나지 않게)
              tabIndex={onRow ? 0 : undefined} onKeyDown={onRow ? (e) => { if (e.key === 'Enter' && e.target === e.currentTarget) onRow(r) } : undefined}>
              {cols.map((c) => <TableCell key={c.label} sx={c.wrap ? { minWidth: c.minWidth ?? 200 } : { whiteSpace: 'nowrap' }}>{c.render(r)}</TableCell>)}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  )
}

/** 사유 입력 등 간단한 확인 대화상자. Enter로 확인, Shift+Enter로 줄바꿈 */
export function PromptDialog({ open, title, label, required, onClose, onOk, okText = '확인', initial = '', inputType, helperText, inputProps }: {
  open: boolean; title: string; label?: string; required?: boolean; onClose: () => void; onOk: (v: string) => void; okText?: string
  initial?: string; inputType?: string; helperText?: string; inputProps?: object
}) {
  const [v, setV] = useState(initial)
  useEffect(() => { if (open) setV(initial) }, [open, initial])
  const blocked = !!required && !v.trim()
  const submit = () => { if (blocked) return; onOk(inputType ? v : v.trim()); setV(''); onClose() }
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>{title}</DialogTitle>
      {label && <DialogContent><TextField autoFocus fullWidth multiline={!inputType} minRows={inputType ? undefined : 2} type={inputType} label={label} value={v}
        required={required} helperText={helperText ?? (required ? '필수 입력입니다. Enter로 확인, Shift+Enter로 줄바꿈' : undefined)} inputProps={inputProps}
        onChange={(e) => setV(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit() } }} sx={{ mt: 1 }} /></DialogContent>}
      <DialogActions>
        <Button onClick={onClose}>닫기</Button>
        <Button variant="contained" disabled={blocked} onClick={submit}>{okText}</Button>
      </DialogActions>
    </Dialog>
  )
}

/** 삭제처럼 되돌리기 어려운 동작 전에 묻는 대화상자 */
export function ConfirmDialog({ open, title, text, okText = '확인', danger = true, onClose, onOk }: {
  open: boolean; title: string; text: ReactNode; okText?: string; danger?: boolean; onClose: () => void; onOk: () => void
}) {
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs" aria-describedby="confirm-dialog-text">
      <DialogTitle>{title}</DialogTitle>
      <DialogContent><Typography id="confirm-dialog-text">{text}</Typography></DialogContent>
      <DialogActions>
        <Button onClick={onClose} autoFocus>닫기</Button>
        <Button variant="contained" color={danger ? 'error' : 'primary'} onClick={() => { onClose(); onOk() }}>{okText}</Button>
      </DialogActions>
    </Dialog>
  )
}

/** 미읽음 알림·쪽지 배지. 10초마다 갱신 (NOTI-005, MESG-010) */
export function UnreadBadges({ base }: { base: string }) {
  const nav = useNavigate()
  const q = useQ<{ notifications: number; messages: number }>(['unread'], '/me/unread-counts', undefined, { refetchInterval: 10000, refetchIntervalInBackground: false })
  const n = q.data?.notifications ?? 0
  const m = q.data?.messages ?? 0
  return (
    <Stack direction="row">
      <IconButton aria-label={`쪽지함, 읽지 않은 쪽지 ${m}개`} onClick={() => nav(`${base}/messages`)} color="inherit" sx={INHERIT_HOVER}>
        <Badge badgeContent={m} color="error"><MailOutlineIcon /></Badge>
      </IconButton>
      <IconButton aria-label={`알림, 읽지 않은 알림 ${n}개`} onClick={() => nav(`${base}/notifications`)} color="inherit" sx={INHERIT_HOVER}>
        <Badge badgeContent={n} color="error"><NotificationsNoneIcon /></Badge>
      </IconButton>
    </Stack>
  )
}

const ROLES = [['WORKER', '근로자'], ['COMPANY_MANAGER', '기업 담당자'], ['VDREAM_MANAGER', '브이드림 매니저'], ['SYSTEM_ADMIN', '시스템관리자']]

export function RoleSwitcher({ compact, iconOnly }: { compact?: boolean; iconOnly?: boolean }) {
  const { me, demo } = useAuth()
  const nav = useNavigate()
  const [el, setEl] = useState<HTMLElement | null>(null)
  if (!me?.isDemo) return null
  return (
    <>
      {iconOnly
        ? <IconButton color="inherit" aria-label="다른 역할로 보기" aria-haspopup="menu" onClick={(e) => setEl(e.currentTarget)} sx={INHERIT_HOVER}><SwapHorizIcon /></IconButton>
        : <Button color="inherit" startIcon={<SwapHorizIcon />} onClick={(e) => setEl(e.currentTarget)} aria-haspopup="menu" size={compact ? 'small' : 'medium'} sx={INHERIT_HOVER}>
          다른 역할로 보기
        </Button>}
      <Menu anchorEl={el} open={!!el} onClose={() => setEl(null)}>
        {ROLES.map(([r, l]) => (
          <MenuItem key={r} selected={me.role === r} onClick={async () => { setEl(null); const u = await demo(r); nav(homeOf(u.role)) }}>{l}</MenuItem>
        ))}
      </Menu>
    </>
  )
}

export function ThemeToggle({ onToggle }: { onToggle: () => void }) {
  const dark = useTheme().palette.mode === 'dark'
  // 옆의 쪽지·알림 아이콘과 같게 툴팁 없이 접근성 이름만 둔다 (툴팁은 축소된 휴대폰 프레임 밖 크기로 떠서 배지를 가렸다)
  // 아이콘은 누르면 바뀔 테마를 보여 준다: 어두운 테마에서는 해, 밝은 테마에서는 달
  return (
    <IconButton aria-label={dark ? '밝은 테마로 전환' : '어두운 테마로 전환'} onClick={onToggle} color="inherit" sx={INHERIT_HOVER}>
      {dark ? <LightModeOutlinedIcon /> : <DarkModeOutlinedIcon />}
    </IconButton>
  )
}

/** 데스크톱에서 근로자 화면을 휴대폰 프레임 안에 보여준다 (DEMO-003, DEMO-004) */
export function PhoneFrame({ children }: { children: ReactNode }) {
  const wide = useMediaQuery('(min-width:600px)')
  const standalone = new URLSearchParams(location.search).get('standalone') === '1' || window.name === 'myvdream_mobile'
  const nav = useNavigate()
  const [blocked, setBlocked] = useState(false)
  // 높이가 낮은 화면에서도 프레임 전체가 보이도록 화면 높이에 맞춰 줄인다 (레이아웃 높이도 함께 줄인다)
  const [vh, setVh] = useState(() => window.innerHeight)
  useEffect(() => { const on = () => setVh(window.innerHeight); window.addEventListener('resize', on); return () => window.removeEventListener('resize', on) }, [])
  const FRAME_H = 844 + 24
  const scale = Math.max(0.5, Math.min(1, (vh - 32) / FRAME_H))
  // 높이를 화면에 고정해야 본문만 스크롤되고 하단 메뉴가 항상 보인다
  if (!wide || standalone) return <Box sx={{ height: '100dvh' }}>{children}</Box>
  const openPopup = () => {
    const w = window.open('/m?standalone=1', 'myvdream_mobile', 'width=390,height=844,resizable=yes')
    setBlocked(!w)
  }
  return (
    <Box sx={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4, p: 2, flexWrap: 'wrap',
      background: `linear-gradient(135deg, ${tokens.mint.gradientStart} 0%, ${tokens.mint[500]} 45%, ${tokens.mint[700]} 100%)` }}>
      {/* 민트 위 흰 글자는 대비가 부족해 금지(기술스펙 6.2.1). 안내문은 남색 카드 위에 둔다 */}
      <Stack spacing={1.5} sx={{ color: '#FFFFFF', maxWidth: 260, bgcolor: tokens.navy[950], borderRadius: 1, p: 2 }}>
        <Typography sx={{ fontWeight: 800, fontSize: 22 }}>my-vdream<br />근로자 화면</Typography>
        <Typography sx={{ color: '#FFFFFF' }}>실제 휴대폰에서는 화면 전체로 보입니다. 데스크톱에서는 휴대폰 크기(390×844)로 보여 드립니다.</Typography>
        <RoleSwitcher compact />
        <Button variant="contained" startIcon={<OpenInNewIcon />} onClick={openPopup} sx={{ bgcolor: tokens.violet[500], color: '#FFFFFF', '&:hover': { bgcolor: tokens.violet[700] } }}>새 창으로 열기</Button>
        {blocked && <Alert severity="info">팝업이 차단되었습니다. 현재 화면에서 그대로 보셔도 됩니다.</Alert>}
        <Button variant="outlined" startIcon={<HomeOutlinedIcon />} onClick={() => nav('/')} sx={{ color: '#FFFFFF', borderColor: '#FFFFFF', '&:hover': { borderColor: '#FFFFFF', bgcolor: 'rgba(255,255,255,0.12)' } }}>처음 화면으로</Button>
      </Stack>
      <Box sx={{ width: (390 + 24) * scale, height: FRAME_H * scale, flexShrink: 0 }}>
      <Box sx={{ width: 390 + 24, height: FRAME_H, p: '12px', borderRadius: '48px', bgcolor: tokens.navy[950], boxShadow: '0 30px 80px rgba(12,9,24,.45)', boxSizing: 'border-box',
        transform: scale < 1 ? `scale(${scale})` : undefined, transformOrigin: 'top left' }}>
        <Box sx={{ width: 390, height: 844, borderRadius: '38px', overflow: 'hidden', position: 'relative', bgcolor: 'background.default', containerType: 'inline-size',
          transform: 'translateZ(0)' /* 대화상자 배경(position: fixed)이 화면 모서리 안에서 잘리도록 기준 상자로 만든다 */ }}>
          {children}
        </Box>
      </Box>
      </Box>
      <Card elevation={0} sx={{ maxWidth: 260, bgcolor: '#FFFFFF', color: tokens.gray[90] }}>
        <CardContent>
          <Typography sx={{ fontWeight: 800, mb: 1 }}>이 화면에서 해볼 것</Typography>
          <Typography component="ol" sx={{ pl: 2.5, m: 0, '& li': { mb: 0.75 } }}>
            <li>홈에서 <b>출근하기</b>를 누르세요.</li>
            <li>업무 탭에서 업무를 <b>시작·완료</b>하세요.</li>
            <li>일지 탭에서 업무일지를 <b>작성·제출</b>하세요.</li>
            <li>상단 봉투에서 담당자에게 <b>쪽지</b>를 보내 보세요.</li>
          </Typography>
        </CardContent>
      </Card>
    </Box>
  )
}

/** 근무 요일 선택. 값은 'MON,TUE,...' 형식으로 주고받는다 */
export function WorkDaysField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const selected = value ? value.split(',') : []
  const toggle = (day: string) => {
    const next = selected.includes(day) ? selected.filter((d) => d !== day) : [...selected, day]
    onChange(WEEK.filter((d) => next.includes(d)).join(','))
  }
  return (
    <Box role="group" aria-label="근무 요일">
      <Typography variant="body2" color="text.secondary" sx={{ mb: 0.5 }}>근무 요일</Typography>
      <Stack direction="row" gap={0.5}>
        {WEEK.map((d) => (
          <Button key={d} size="small" variant={selected.includes(d) ? 'contained' : 'outlined'} aria-pressed={selected.includes(d)} onClick={() => toggle(d)} sx={{ minWidth: 40, px: 0 }}>
            {WEEK_KO[d]}
          </Button>
        ))}
      </Stack>
    </Box>
  )
}

export function BackLink() {
  const nav = useNavigate()
  return <Button onClick={() => nav(-1)} startIcon={<ArrowBackIcon />} sx={{ mb: 1, ml: -1 }}>뒤로</Button>
}

export function errorText(e: unknown) { return errMsg(e) }
