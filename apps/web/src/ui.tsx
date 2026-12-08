import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Alert, Badge, Box, Button, Card, CardContent, Chip, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, Menu, MenuItem,
  Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Tooltip, Typography, useMediaQuery,
} from '@mui/material'
import MailOutlineIcon from '@mui/icons-material/MailOutline'
import NotificationsNoneIcon from '@mui/icons-material/NotificationsNone'
import SwapHorizIcon from '@mui/icons-material/SwapHoriz'
import OpenInNewIcon from '@mui/icons-material/OpenInNew'
import HomeOutlinedIcon from '@mui/icons-material/HomeOutlined'
import DarkModeOutlinedIcon from '@mui/icons-material/DarkModeOutlined'
import { errMsg, get } from './api'
import { homeOf, useAuth } from './auth'
import { WEEK, WEEK_KO } from './labels'
import { lb, tone, tokens } from './labels-tokens'

export { lb, tone }

export function useQ<T = any>(key: unknown[], url: string, params?: object, opts: object = {}) {
  return useQuery<T>({ queryKey: [...key, params], queryFn: () => get<T>(url, params), ...opts })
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

export function Status({ msg }: { msg: { ok: boolean; text: string } | null }) {
  return (
    <Box role="status" aria-live="polite" sx={{ my: msg ? 1.5 : 0 }}>
      {msg && <Alert severity={msg.ok ? 'success' : 'error'}>{msg.text}</Alert>}
    </Box>
  )
}

export function StatusChip({ value, label }: { value?: string | null; label?: string }) {
  const c = tone(value)
  const s = c === 'default' ? null : tokens.status[c]
  return <Chip component="span" size="small" label={label ?? lb(value)} sx={s ? { bgcolor: s.bg, color: s.text, fontWeight: 700 } : { fontWeight: 700 }} />
}

export function PageTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null)
  useEffect(() => { ref.current?.focus() }, [])
  return (
    <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 2, gap: 1, flexWrap: 'wrap' }}>
      <Typography variant="h1" component="h1" tabIndex={-1} ref={ref} sx={{ outline: 'none' }}>{children}</Typography>
      {action}
    </Stack>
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

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <Card variant="outlined" sx={{ flex: '1 1 150px' }}>
      <CardContent>
        <Typography variant="body2" color="text.secondary">{label}</Typography>
        <Typography sx={{ fontSize: 28, fontWeight: 800 }}>{value}</Typography>
        {hint && <Typography variant="body2" color="text.secondary">{hint}</Typography>}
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

export type Col<T> = { label: string; render: (r: T) => ReactNode; width?: number | string }
export function DataTable<T>({ rows, cols, onRow, caption }: { rows: T[]; cols: Col<T>[]; onRow?: (r: T) => void; caption: string }) {
  if (!rows.length) return <Empty />
  return (
    <TableContainer>
      <Table size="small">
        <caption style={{ position: 'absolute', left: -9999 }}>{caption}</caption>
        <TableHead><TableRow>{cols.map((c) => <TableCell key={c.label} scope="col" sx={{ fontWeight: 700, width: c.width }}>{c.label}</TableCell>)}</TableRow></TableHead>
        <TableBody>
          {rows.map((r, i) => (
            <TableRow key={i} hover={!!onRow} onClick={onRow ? () => onRow(r) : undefined} sx={onRow ? { cursor: 'pointer' } : undefined}
              // 행 안의 버튼에서 누른 Enter는 그 버튼의 동작만 하게 한다 (행 이동이 함께 일어나지 않게)
              tabIndex={onRow ? 0 : undefined} onKeyDown={onRow ? (e) => { if (e.key === 'Enter' && e.target === e.currentTarget) onRow(r) } : undefined}>
              {cols.map((c) => <TableCell key={c.label}>{c.render(r)}</TableCell>)}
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
      <IconButton aria-label={`쪽지함, 읽지 않은 쪽지 ${m}개`} onClick={() => nav(`${base}/messages`)} color="inherit">
        <Badge badgeContent={m} color="error"><MailOutlineIcon /></Badge>
      </IconButton>
      <IconButton aria-label={`알림, 읽지 않은 알림 ${n}개`} onClick={() => nav(`${base}/notifications`)} color="inherit">
        <Badge badgeContent={n} color="error"><NotificationsNoneIcon /></Badge>
      </IconButton>
    </Stack>
  )
}

const ROLES = [['WORKER', '근로자'], ['COMPANY_MANAGER', '기업 담당자'], ['VDREAM_MANAGER', '브이드림 매니저'], ['SYSTEM_ADMIN', '시스템관리자']]

export function RoleSwitcher({ compact }: { compact?: boolean }) {
  const { me, demo } = useAuth()
  const nav = useNavigate()
  const [el, setEl] = useState<HTMLElement | null>(null)
  if (!me?.isDemo) return null
  return (
    <>
      <Button color="inherit" startIcon={<SwapHorizIcon />} onClick={(e) => setEl(e.currentTarget)} aria-haspopup="menu" size={compact ? 'small' : 'medium'}>
        다른 역할로 보기
      </Button>
      <Menu anchorEl={el} open={!!el} onClose={() => setEl(null)}>
        {ROLES.map(([r, l]) => (
          <MenuItem key={r} selected={me.role === r} onClick={async () => { setEl(null); const u = await demo(r); nav(homeOf(u.role)) }}>{l}</MenuItem>
        ))}
      </Menu>
    </>
  )
}

export function ThemeToggle({ onToggle }: { onToggle: () => void }) {
  return <Tooltip title="밝게/어둡게 전환"><IconButton aria-label="밝은 테마와 어두운 테마 전환" onClick={onToggle} color="inherit"><DarkModeOutlinedIcon /></IconButton></Tooltip>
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
      <Stack spacing={1.5} sx={{ color: '#FFFFFF', maxWidth: 260, bgcolor: tokens.navy[950], borderRadius: 3, p: 2 }}>
        <Typography sx={{ fontWeight: 800, fontSize: 22 }}>my-vdream<br />근로자 화면</Typography>
        <Typography sx={{ color: '#FFFFFF' }}>실제 휴대폰에서는 화면 전체로 보입니다. 데스크톱에서는 휴대폰 크기(390×844)로 보여 드립니다.</Typography>
        <RoleSwitcher compact />
        <Button variant="contained" startIcon={<OpenInNewIcon />} onClick={openPopup} sx={{ bgcolor: tokens.violet[500], color: '#FFFFFF' }}>새 창으로 열기</Button>
        {blocked && <Alert severity="info">팝업이 차단되었습니다. 현재 화면에서 그대로 보셔도 됩니다.</Alert>}
        <Button variant="outlined" startIcon={<HomeOutlinedIcon />} onClick={() => nav('/')} sx={{ color: '#FFFFFF', borderColor: '#FFFFFF' }}>처음 화면으로</Button>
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
      <Card sx={{ maxWidth: 260, bgcolor: 'rgba(255,255,255,0.96)', color: tokens.gray[90] }}>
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
  return <Button onClick={() => nav(-1)} sx={{ mb: 1, px: 0 }}>← 뒤로</Button>
}

export function errorText(e: unknown) { return errMsg(e) }
