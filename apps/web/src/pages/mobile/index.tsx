import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Outlet, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom'
import {
  Alert, AppBar, BottomNavigation, BottomNavigationAction, Box, Button, Card, CardActionArea, CardContent, Checkbox, Chip, Dialog, DialogActions,
  DialogContent, DialogTitle, FormControlLabel, IconButton, Link, List, ListItemButton, ListItemText, MenuItem, Stack, TextField, Toolbar, Typography,
} from '@mui/material'
import HomeIcon from '@mui/icons-material/Home'
import HomeOutlinedIcon from '@mui/icons-material/HomeOutlined'
import ChecklistIcon from '@mui/icons-material/Checklist'
import EditNoteIcon from '@mui/icons-material/EditNote'
import EventAvailableIcon from '@mui/icons-material/EventAvailable'
import EventAvailableOutlinedIcon from '@mui/icons-material/EventAvailableOutlined'
import MenuIcon from '@mui/icons-material/Menu'
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline'
import { api, del, errMsg, get, openFile, post, put } from '../../api'
import { useAuth } from '../../auth'
import { daysKo, hm, kst, L, lb, lbIn, type LabelScope, WEEK, WEEK_KO, ym, ymd, ymdAfter } from '../../labels'
import type { LeaveIn } from '../../api-types'
import { MessageCompose, MessageDetail, MessagesPage, NoticesPage, NotificationsPage } from '../../shared'
import { BackLink, ConfirmDialog, DATE_MAX, Empty, KEEP, Loading, MONTH_MAX, PageTitle, PhoneFrame, RoleSwitcher, Section, Status, StatusChip, ThemeToggle, UnreadBadges, useAct, useDebounced, useLast, useQ } from '../../ui'

// [경로, 이름, 기본 아이콘, 선택 아이콘]. 기본은 선형, 선택된 탭만 채움형으로 바꾼다
const TABS = [['/m', '홈', <HomeOutlinedIcon />, <HomeIcon />], ['/m/tasks', '업무', <ChecklistIcon />, <ChecklistIcon />], ['/m/log', '일지', <EditNoteIcon />, <EditNoteIcon />],
  ['/m/attendance', '근태', <EventAvailableOutlinedIcon />, <EventAvailableIcon />], ['/m/more', '더보기', <MenuIcon />, <MenuIcon />]] as const
const BIG = { minHeight: 56, fontSize: 18 }

function MobileLayout({ onToggleTheme }: { onToggleTheme: () => void }) {
  const loc = useLocation()
  const nav = useNavigate()
  // 홈은 주소가 정확히 /m일 때만 강조한다. 탭에 없는 화면(상단 아이콘으로 여는 쪽지·알림)은 그 메뉴가 들어 있는 '더보기'를 강조한다
  const path = loc.pathname.replace(/\/+$/, '')
  const cur = path === '/m' ? '/m' : TABS.find(([p]) => p !== '/m' && (path === p || path.startsWith(`${p}/`)))?.[0] ?? '/m/more'
  return (
    <PhoneFrame>
      <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
        <AppBar position="static" color="primary" elevation={0}>
          <Toolbar sx={{ minHeight: 56 }}>
            <Typography sx={{ flex: 1, fontWeight: 800 }}>my-vdream</Typography>
            <ThemeToggle onToggle={onToggleTheme} />
            <UnreadBadges base="/m" />
          </Toolbar>
        </AppBar>
        <Box component="main" sx={{ flex: 1, overflowY: 'auto', p: 2, pb: 3, scrollbarWidth: 'thin' }}><Outlet /></Box>
        <BottomNavigation component="nav" aria-label="주요 메뉴" showLabels value={cur} onChange={(_, v) => nav(v)}
          sx={{ borderTop: 1, borderColor: 'divider', height: 64, flexShrink: 0 }}>
          {/* 선택 탭 라벨이 커지는 MUI 기본값(.Mui-selected)을 막아 탭을 바꿀 때 글자가 출렁이지 않게 한다 */}
          {TABS.map(([p, l, i, ia]) => <BottomNavigationAction key={p} value={p} label={l} icon={cur === p ? ia : i} sx={{ minWidth: 0, '& .MuiBottomNavigationAction-label, & .MuiBottomNavigationAction-label.Mui-selected': { fontSize: 14 } }} />)}
        </BottomNavigation>
      </Box>
    </PhoneFrame>
  )
}

function Home() {
  const { me } = useAuth()
  const nav = useNavigate()
  const q = useQ<any>(['today'], '/attendance/today')
  const ann = useQ<any[]>(['announcements'], '/announcements')
  const a = useAct()
  const [reason, setReason] = useState<'late' | 'early' | null>(null)
  const d = q.data
  const rec = d?.record
  // 지각·조퇴 여부는 분이 아니라 상태로 본다. 담당자가 '정상'으로 정정하면 분은 남아도 사유를 묻지 않는다
  const isLate = (r: any) => ['LATE', 'LATE_EARLY_LEAVE'].includes(r?.status)
  const isEarly = (r: any) => ['EARLY_LEAVE', 'LATE_EARLY_LEAVE'].includes(r?.status)
  const act = async (kind: 'in' | 'out') => {
    const r = await a.run(() => post(`/attendance/check-${kind}`), kind === 'in' ? '출근했습니다. 오늘도 힘내세요.' : '퇴근했습니다. 수고하셨습니다.')
    if (isLate(r) && kind === 'in') setReason('late')
    if (isEarly(r) && kind === 'out') setReason('early')
    if (kind === 'out' && r && !r.workLogSubmitted) a.setMsg({ ok: true, text: '퇴근했습니다. 오늘 업무일지를 아직 제출하지 않았어요. 일지 탭에서 제출해 주세요.' })
  }
  return (
    <Box>
      <PageTitle>{me?.name}님, 안녕하세요</PageTitle>
      <Loading q={q} />
      {d && !d.employment && <Alert severity="info">재직 중인 기업이 없습니다. 더보기 → 채용 공고에서 지원해 보세요.</Alert>}
      {d?.employment && (
        <>
          <Typography color="text.secondary" sx={{ mb: 2 }}>{d.employment.companyName} · 근무 {d.workStart}~{d.workEnd}</Typography>
          {d.employment.status === 'PENDING' ? <Alert severity="info" sx={{ mb: 2 }}>아직 출근 시작일 전입니다.</Alert> : !rec?.checkInAt ? (
            <Button fullWidth variant="contained" size="large" sx={{ ...BIG, minHeight: 72, fontSize: 22, mb: 2 }} disabled={a.busy} onClick={() => act('in')}>출근하기</Button>
          ) : !rec.checkOutAt ? (
            <Button fullWidth variant="contained" color="secondary" size="large" sx={{ ...BIG, minHeight: 72, fontSize: 22, mb: 2 }} disabled={a.busy} onClick={() => act('out')}>퇴근하기</Button>
          ) : <Alert severity="success" sx={{ mb: 2 }}>오늘 근무를 마쳤습니다.</Alert>}
          {rec?.checkInAt && (
            <Typography sx={{ mt: -1, mb: 2 }} role="note">출근 {kst(rec.checkInAt, false)}{rec.checkOutAt ? ` · 퇴근 ${kst(rec.checkOutAt, false)}` : ''} · <StatusChip value={rec.status} /></Typography>
          )}
          {/* 출퇴근 직후 대화상자를 닫았어도 당일에는 사유를 남길 수 있다 */}
          {isLate(rec) && <Button size="small" onClick={() => setReason('late')}>{rec.workerLateReason ? '지각 사유 수정' : '지각 사유 남기기'}</Button>}
          {isEarly(rec) && <Button size="small" onClick={() => setReason('early')}>{rec.workerEarlyLeaveReason ? '조퇴 사유 수정' : '조퇴 사유 남기기'}</Button>}
          <Status msg={a.msg} />
          <Section title="오늘 할 일" action={<Button onClick={() => nav('/m/tasks')}>전체 보기</Button>}>
            {/* 카드 안에 같은 색 카드를 겹치지 않고 구분선이 있는 목록으로 보여 준다 */}
            {d.todoTasks.length ? <List disablePadding sx={{ mx: -1, mb: 1 }}>{d.todoTasks.slice(0, 3).map((t: any) => (
              <ListItemButton key={t.id} divider onClick={() => nav(`/m/tasks/${t.id}`)} sx={{ px: 1, py: 1.25, display: 'block', borderRadius: 1 }}
                aria-label={`업무 ${t.title}, ${lb(t.status)}, 우선순위 ${lbIn('priority', t.priority)}${t.overdue ? ', 기한 초과' : ''}`}>
                <Typography sx={{ fontWeight: 700 }}>{t.title}</Typography>
                <Stack direction="row" spacing={1} sx={{ mt: 0.5 }}><StatusChip value={t.status} />{t.priority === 'HIGH' && <Chip size="small" label="우선순위 높음" />}{t.overdue && <StatusChip value="ABSENT" label="기한 초과" />}</Stack>
              </ListItemButton>
            ))}</List> : <Empty text="오늘 할 업무가 없습니다." />}
            <Typography color="text.secondary">오늘 완료 {d.completedToday}건</Typography>
          </Section>
          <Section title="오늘 업무일지">
            <Stack direction="row" alignItems="center" justifyContent="space-between">
              {d.workLogStatus ? <StatusChip value={d.workLogStatus} /> : <Typography>아직 작성하지 않았습니다.</Typography>}
              <Button variant="outlined" onClick={() => nav('/m/log')}>업무일지 쓰기</Button>
            </Stack>
          </Section>
        </>
      )}
      {ann.data?.[0] && <Section title="공지"><Link component="button" underline="hover" onClick={() => nav('/m/more/notices')} sx={{ textAlign: 'left', fontWeight: 700 }}>{ann.data[0].title}</Link></Section>}
      <ReasonDialog kind={reason} recordId={rec?.id} initial={(reason === 'late' ? rec?.workerLateReason : rec?.workerEarlyLeaveReason) ?? ''} onClose={() => setReason(null)} />
    </Box>
  )
}

function ReasonDialog({ kind, recordId, initial, onClose }: { kind: 'late' | 'early' | null; recordId?: number; initial: string; onClose: () => void }) {
  const [v, setV] = useState('')
  const a = useAct()
  // 닫히는 동안(kind가 null)에도 열려 있던 종류의 제목을 유지한다. 안 그러면 지각 사유 창이 닫히며 '조퇴'로 바뀌어 보인다
  const shown = useLast(kind)
  // 열 때마다 저장된 사유를 채워 넣어 이미 남긴 사유도 고칠 수 있게 한다 (ATTD-007)
  useEffect(() => { if (kind) { setV(initial); a.setMsg(null) } }, [kind])  // eslint-disable-line
  const save = async () => {
    const r = await a.run(() => api.patch(`/attendance/${recordId}/reason`, kind === 'late' ? { lateReason: v.trim() } : { earlyLeaveReason: v.trim() }))
    if (r !== undefined) onClose()  // 실패하면 닫지 않고 오류를 보여 준다
  }
  return (
    <Dialog open={!!kind} onClose={onClose} fullWidth>
      <DialogTitle>{shown === 'late' ? '지각 사유' : '조퇴 사유'}를 남길 수 있어요</DialogTitle>
      <DialogContent>
        <TextField autoFocus fullWidth multiline label="사유" value={v} onChange={(e) => setV(e.target.value)} sx={{ mt: 1 }} />
        <Status msg={a.msg} />
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>나중에</Button>
        <Button variant="contained" disabled={!v.trim() || a.busy} onClick={save}>저장</Button>
      </DialogActions>
    </Dialog>
  )
}

function Tasks() {
  const [tab, setTab] = useState<'todo' | 'all' | 'done'>('todo')
  const q = useQ<any[]>(['tasks'], '/tasks')
  const nav = useNavigate()
  const today = ymd()
  const rows = (q.data ?? []).filter((t) => tab === 'all' ? t.status !== 'CANCELLED' : tab === 'done' ? t.status === 'COMPLETED'
    : t.status === 'IN_PROGRESS' || (t.status === 'ASSIGNED' && (!t.dueDate || t.dueDate <= today)))
  return (
    <Box>
      <PageTitle>업무</PageTitle>
      <Stack direction="row" spacing={1} sx={{ mb: 2 }} role="group" aria-label="업무 보기">
        {([['todo', '오늘 할 일'], ['all', '전체'], ['done', '완료']] as const).map(([k, l]) => (
          <Button key={k} variant={tab === k ? 'contained' : 'outlined'} aria-pressed={tab === k} onClick={() => setTab(k)}>{l}</Button>
        ))}
      </Stack>
      <Loading q={q} />
      {q.data && !rows.length && <Empty text="해당하는 업무가 없습니다." />}
      {rows.map((t, i) => (
        <Card key={t.id} variant="outlined" sx={{ mb: 1 }}>
          <CardActionArea onClick={() => nav(`/m/tasks/${t.id}`)}
            aria-label={`${i + 1}번째 업무, ${t.title}, 우선순위 ${lbIn('priority', t.priority)}, ${t.dueDate ? `기한 ${t.dueDate}` : '기한 없음'}, ${lb(t.status)}${t.overdue ? ', 기한 초과' : ''}`}>
            <CardContent sx={{ py: 1.5 }}>
              <Typography sx={{ fontWeight: 700 }}>{t.title}</Typography>
              <Stack direction="row" spacing={1} sx={{ mt: 0.5 }} alignItems="center">
                <StatusChip value={t.status} />{t.priority === 'HIGH' && <Chip size="small" label="높음" />}
                {t.overdue && <StatusChip value="ABSENT" label="기한 초과" />}
                <Typography variant="body2" color="text.secondary">{t.dueDate ? `기한 ${t.dueDate.slice(5)}` : ''}</Typography>
              </Stack>
            </CardContent>
          </CardActionArea>
        </Card>
      ))}
    </Box>
  )
}

function TaskDetail() {
  const { id } = useParams()
  const q = useQ<any>(['task', id], `/tasks/${id}`)
  const a = useAct()
  const nav = useNavigate()
  const [note, setNote] = useState('')
  const t = q.data
  return (
    <Box>
      <BackLink />
      <Loading q={q} />
      {t && (
        <>
          <PageTitle>{t.title}</PageTitle>
          <Stack direction="row" spacing={1} sx={{ mb: 2 }}><StatusChip value={t.status} /><Chip size="small" label={`우선순위 ${lbIn('priority', t.priority)}`} />{t.overdue && <StatusChip value="ABSENT" label="기한 초과" />}</Stack>
          <Typography sx={{ whiteSpace: 'pre-wrap', mb: 2 }}>{t.description || '내용 없음'}</Typography>
          <Typography color="text.secondary">기한 {t.dueDate ?? '없음'} · 누적 기록 {hm(t.totalMinutes)}</Typography>
          {t.status === 'COMPLETED' && t.completionNote && <Alert severity="success" sx={{ mt: 1 }}>완료 메모: {t.completionNote}</Alert>}
          {t.status !== 'CANCELLED' && t.reopenReason && <Alert severity="warning" sx={{ mt: 1 }}>담당자가 다시 열었습니다. 재오픈 사유: {t.reopenReason}</Alert>}
          {t.status === 'CANCELLED' && t.cancelReason && <Alert severity="warning" sx={{ mt: 1 }}>취소 사유: {t.cancelReason}</Alert>}
          {t.employmentEnded && <Alert severity="info" sx={{ mt: 1 }}>재직이 종료된 업무입니다.</Alert>}
          <Stack spacing={1.5} sx={{ mt: 3 }}>
            {t.status === 'ASSIGNED' && !t.employmentEnded && <Button variant="contained" sx={BIG} onClick={() => a.run(() => post(`/tasks/${t.id}/start`), '업무를 시작했습니다.')}>시작하기</Button>}
            {['ASSIGNED', 'IN_PROGRESS'].includes(t.status) && !t.employmentEnded && (
              <>
                <TextField label="완료 메모 (선택)" value={note} onChange={(e) => setNote(e.target.value)} inputProps={{ maxLength: 1000 }} helperText="담당자가 업무 상세에서 볼 수 있습니다." />
                <Button variant="contained" color="success" sx={BIG} disabled={a.busy}
                  onClick={() => a.run(() => post(`/tasks/${t.id}/complete`, { note }), '업무를 완료했습니다. 담당자에게 알렸어요.').then((r) => { if (r !== undefined) setNote('') })}>완료하기</Button>
              </>
            )}
            {t.status === 'COMPLETED' && !t.employmentEnded && <Button onClick={() => a.run(() => post(`/tasks/${t.id}/reopen`, {}), '진행중으로 되돌렸습니다.')}>완료 되돌리기 (당일만)</Button>}
            <Button variant="outlined" onClick={() => nav(`/m/log?task=${t.id}`)}>업무일지에 추가</Button>
          </Stack>
          <Status msg={a.msg} />
          {!!t.logEntries?.length && (
            <Section title="업무일지 기록">
              {t.logEntries.map((e: any) => <Typography key={e.id}>{e.workDate} · {hm(e.minutes)} · {e.content}</Typography>)}
            </Section>
          )}
        </>
      )}
    </Box>
  )
}

type Entry = { taskId: number | null; title: string; content: string; minutes: number }
// 서버 storage.ALLOWED[WORK_LOG_ATTACHMENT] 와 같은 목록
const LOG_FILE_ACCEPT = '.pdf,.jpg,.jpeg,.png,.docx,.xlsx,.zip'

/** 월별 업무일지 달력 (WLOG-008). 월요일부터 시작하는 7칸 격자 */
function LogCalendar({ days, selected, onPick }: { days: any[]; selected: string; onPick: (d: string) => void }) {
  if (!days.length) return null
  const lead = (new Date(`${days[0].date}T00:00:00`).getDay() + 6) % 7
  const today = ymd()
  return (
    <Box role="grid" aria-label="월별 업무일지 달력" sx={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 0.5 }}>
      {WEEK.map((w) => <Typography key={w} role="columnheader" variant="body2" align="center" color="text.secondary">{WEEK_KO[w]}</Typography>)}
      {Array.from({ length: lead }, (_, i) => <Box key={`b${i}`} />)}
      {days.map((d) => {
        const label = d.status ? lb(d.status) : d.attended ? '미작성' : ''
        const future = d.date > today
        return (
          <Button key={d.date} role="gridcell" disabled={future} onClick={() => onPick(d.date)} aria-pressed={d.date === selected}
            aria-label={`${Number(d.date.slice(8))}일${label ? `, ${label}` : ''}${d.totalMinutes ? `, ${hm(d.totalMinutes)}` : ''}`}
            variant={d.date === selected ? 'contained' : 'text'}
            sx={{ minWidth: 0, p: 0.5, flexDirection: 'column', minHeight: 48, lineHeight: 1.2, border: 1, borderColor: d.date === today ? 'primary.main' : 'divider' }}>
            <span>{Number(d.date.slice(8))}</span>
            <Typography component="span" variant="caption" sx={{ fontSize: 10, color: d.date === selected ? 'inherit' : d.status === 'RETURNED' ? 'error.main' : d.status ? 'success.main' : 'warning.main' }}>
              {d.status ? lb(d.status).slice(0, 2) : d.attended ? '미작성' : ''}
            </Typography>
          </Button>
        )
      })}
    </Box>
  )
}

function WorkLog() {
  const search = useLocation().search
  const sp = new URLSearchParams(search)
  const [date, setDateRaw] = useState(sp.get('date') ?? ymd())
  const [month, setMonth] = useState((sp.get('date') ?? ymd()).slice(0, 7))
  const q = useQ<any>(['worklog', date], `/work-logs/me/${date}`, undefined, { retry: false })
  const cal = useQ<any[]>(['worklog-cal', month], '/work-logs/me', { month })
  const a = useAct()
  const [summary, setSummaryRaw] = useState('')
  const [issues, setIssuesRaw] = useState('')
  const [entries, setEntriesRaw] = useState<Entry[]>([])
  // 저장하지 않은 입력이 있으면 파일 첨부·삭제 뒤 다시 불러와도 지우지 않는다
  const dirty = useRef(false)
  const setSummary = (v: string) => { dirty.current = true; setSummaryRaw(v) }
  const setIssues = (v: string) => { dirty.current = true; setIssuesRaw(v) }
  const setEntries = (v: Entry[] | ((es: Entry[]) => Entry[])) => { dirty.current = true; setEntriesRaw(v) }
  const setDate = (d: string) => { if (!d) return; dirty.current = false; setDateRaw(d); setMonth(d.slice(0, 7)) }
  // 알림·업무 화면에서 ?date= 로 들어오면 마운트 뒤에도 그 날짜로 바꾼다
  useEffect(() => { const d = new URLSearchParams(search).get('date'); if (d && d !== date) setDate(d) }, [search])  // eslint-disable-line
  const log = q.data?.log
  const tasks: any[] = q.data?.tasks ?? []
  useEffect(() => {
    if (!q.data || dirty.current) return
    setSummaryRaw(log?.summary ?? ''); setIssuesRaw(log?.issues ?? '')
    const base: Entry[] = log?.entries?.map((e: any) => ({ taskId: e.taskId, title: e.title, content: e.content, minutes: e.minutes })) ?? []
    const pre = Number(sp.get('task'))
    if (pre && !base.some((e) => e.taskId === pre)) {
      const t = tasks.find((x) => x.id === pre)
      if (t) base.push({ taskId: t.id, title: t.title, content: '', minutes: 60 })
    }
    setEntriesRaw(base)
  }, [q.data])  // eslint-disable-line
  const locked = log?.status === 'CONFIRMED'
  const total = entries.reduce((s, e) => s + (e.minutes || 0), 0)
  const save = async () => {
    const r = await a.run(() => put(`/work-logs/me/${date}`, { summary, issues, entries }), '임시저장했습니다.')
    if (r !== undefined) dirty.current = false
    return r
  }
  const submit = async () => { if (await save() !== undefined) await a.run(() => post(`/work-logs/me/${date}/submit`), '업무일지를 제출했습니다. 담당자에게 알렸어요.') }
  const upload = async (input: HTMLInputElement) => {
    const f = input.files?.[0]
    input.value = ''  // 같은 파일을 다시 고를 수 있게 비운다
    if (!f) return
    const fd = new FormData(); fd.append('file', f)
    await a.run(() => api.post(`/work-logs/me/${date}/files`, fd), '파일을 첨부했습니다.')
  }
  const set = (i: number, patch: Partial<Entry>) => setEntries((es) => es.map((e, j) => (j === i ? { ...e, ...patch } : e)))
  return (
    <Box>
      <PageTitle>업무일지</PageTitle>
      <TextField type="date" label="날짜" value={date} onChange={(e) => setDate(e.target.value)} InputLabelProps={{ shrink: true }} inputProps={{ max: ymd() }} sx={{ mb: 2 }} fullWidth />
      {q.error ? <Alert severity="info">{errMsg(q.error)}</Alert> : <Loading q={q} />}
      {q.data && (
        <>
          <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1 }}>
            <Typography>상태</Typography>{log ? <StatusChip value={log.status} /> : <Chip size="small" label="미작성" />}
            <Typography color="text.secondary">합계 {hm(total)}</Typography>
          </Stack>
          {log?.status === 'RETURNED' && <Alert severity="warning" sx={{ mb: 1 }}>보완 요청: {log.reviewComment}</Alert>}
          {log?.status === 'CONFIRMED' && log.reviewComment && <Alert severity="success" sx={{ mb: 1 }}>담당자 의견: {log.reviewComment}</Alert>}
          {entries.map((e, i) => (
            <Section key={i} title={`항목 ${i + 1}`} action={!locked && <IconButton aria-label={`항목 ${i + 1} 삭제`} onClick={() => setEntries(entries.filter((_, j) => j !== i))}><DeleteOutlineIcon /></IconButton>}>
              <Stack spacing={1.5}>
                <TextField select label="배정된 업무" value={e.taskId ?? ''} disabled={locked}
                  onChange={(ev) => { const t = tasks.find((x) => x.id === Number(ev.target.value)); set(i, t ? { taskId: t.id, title: t.title } : { taskId: null }) }}>
                  <MenuItem value="">직접 입력</MenuItem>
                  {tasks.map((t) => <MenuItem key={t.id} value={t.id}>{t.title}</MenuItem>)}
                </TextField>
                {!e.taskId && <TextField label="업무명" value={e.title} disabled={locked} onChange={(ev) => set(i, { title: ev.target.value })} />}
                <TextField label="수행 내용" multiline minRows={2} value={e.content} disabled={locked} onChange={(ev) => set(i, { content: ev.target.value })} />
                <TextField select label="소요 시간" value={e.minutes} disabled={locked} onChange={(ev) => set(i, { minutes: Number(ev.target.value) })}>
                  {Array.from({ length: 32 }, (_, k) => (k + 1) * 15).map((m) => <MenuItem key={m} value={m}>{hm(m)}</MenuItem>)}
                </TextField>
              </Stack>
            </Section>
          ))}
          {!locked && <Button fullWidth variant="outlined" sx={{ mb: 2 }} onClick={() => setEntries([...entries, { taskId: null, title: '', content: '', minutes: 60 }])}>항목 추가</Button>}
          <TextField fullWidth label="하루 요약" value={summary} disabled={locked} onChange={(e) => setSummary(e.target.value)} sx={{ mb: 1.5 }} />
          <TextField fullWidth label="특이사항·건의" value={issues} disabled={locked} onChange={(e) => setIssues(e.target.value)} sx={{ mb: 2 }} />
          <Section title="산출물 파일">
            {log?.files?.map((f: any) => (
              <Stack key={f.id} direction="row" alignItems="center">
                <Button onClick={() => openFile(f.id)}>{f.name}</Button>
                {!locked && <IconButton aria-label={`${f.name} 삭제`} onClick={() => a.run(() => del(`/work-logs/me/${date}/files/${f.id}`))}><DeleteOutlineIcon /></IconButton>}
              </Stack>
            ))}
            {!locked && <Button component="label" variant="outlined" disabled={a.busy}>파일 첨부<input hidden type="file" accept={LOG_FILE_ACCEPT} onChange={(e) => upload(e.target)} /></Button>}
            <Typography variant="body2" color="text.secondary">PDF·JPG·PNG·DOCX·XLSX·ZIP, 10MB 이하</Typography>
          </Section>
          {!locked && (
            <Stack spacing={1.5} sx={{ mb: 2 }}>
              <Button variant="outlined" sx={BIG} disabled={a.busy} onClick={save}>임시저장</Button>
              <Button variant="contained" sx={BIG} disabled={a.busy || !entries.length || entries.some((e) => !e.title || !e.content)} onClick={submit}>
                {log?.status === 'SUBMITTED' || log?.status === 'RETURNED' ? '다시 제출하기' : '제출하기'}
              </Button>
            </Stack>
          )}
          <Status msg={a.msg} />
        </>
      )}
      <Section title="월별 기록">
        <TextField type="month" label="월" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} InputLabelProps={{ shrink: true }} inputProps={{ max: MONTH_MAX }} sx={{ mb: 1 }} />
        <Loading q={cal} />
        <LogCalendar days={cal.data ?? []} selected={date} onPick={setDate} />
      </Section>
    </Box>
  )
}

function Attendance() {
  const [month, setMonth] = useState(ym())
  const q = useQ<any>(['my-att', month], '/attendance/me', { month })
  const s = q.data?.summary
  return (
    <Box>
      <PageTitle>근태</PageTitle>
      <TextField type="month" label="월" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} InputLabelProps={{ shrink: true }} inputProps={{ max: MONTH_MAX }} sx={{ mb: 2 }} fullWidth />
      <Loading q={q} />
      {s && <Typography sx={{ mb: 1 }}>출근 {s.attended}일 · 지각 {s.late} · 조퇴 {s.earlyLeave} · 결근 {s.absent} · 휴가 {s.leaveDays}일</Typography>}
      <List dense>
        {q.data?.days?.filter((d: any) => d.isWorkday || d.record).map((d: any) => (
          <ListItemText key={d.date} sx={{ py: 0.5, borderBottom: 1, borderColor: 'divider' }}
            primary={<Stack direction="row" spacing={1} alignItems="center"><b>{d.date.slice(5)}</b>{d.status ? <StatusChip value={d.status} /> : <Typography color="text.secondary">-</Typography>}</Stack>}
            secondary={d.record?.checkInAt ? `출근 ${kst(d.record.checkInAt, false)} · 퇴근 ${kst(d.record.checkOutAt, false)}` : d.leaveType ? lb(d.leaveType) : undefined} />
        ))}
      </List>
    </Box>
  )
}

const MORE = [['messages', '쪽지'], ['notifications', '알림'], ['resume', '이력서·구직 등록'], ['jobs', '채용 공고'], ['applications', '지원 현황'],
  ['leaves', '휴가'], ['contract', '근로계약'], ['resign', '퇴사 신청'], ['notices', '공지사항'], ['me', '내 정보']]

function More() {
  const nav = useNavigate()
  const { logout } = useAuth()
  return (
    <Box>
      <PageTitle>더보기</PageTitle>
      <List>{MORE.map(([p, l]) => <ListItemButton key={p} divider onClick={() => nav(`/m/more/${p}`)} sx={{ minHeight: 56 }}><ListItemText primary={l} /></ListItemButton>)}</List>
      {/* 실제 휴대폰에서는 프레임 옆 안내가 없으므로 여기서 역할 전환과 처음 화면 이동을 제공한다 */}
      <Stack spacing={1} sx={{ mt: 2 }}>
        <RoleSwitcher />
        <Button fullWidth variant="outlined" onClick={() => nav('/')}>처음 화면으로</Button>
        <Button fullWidth onClick={() => { logout(); nav('/') }}>로그아웃</Button>
      </Stack>
    </Box>
  )
}

const FIELDS = ['DATA_LABELING', 'DOCUMENT_ENTRY', 'CONTENT_MONITORING', 'DESIGN', 'VIDEO_EDITING', 'CONTENT_WRITING', 'CUSTOMER_SUPPORT', 'RESEARCH', 'OTHER']
const DTYPES = ['PHYSICAL', 'BRAIN_LESION', 'VISUAL', 'HEARING', 'SPEECH', 'FACIAL', 'KIDNEY', 'HEART', 'LIVER', 'RESPIRATORY', 'OSTOMY', 'EPILEPSY', 'INTELLECTUAL', 'AUTISM', 'MENTAL']

export function ResumeEditor({ workerId, compact }: { workerId: number; compact?: boolean }) {
  const q = useQ<any>(['resume', workerId], `/resumes/${workerId}`)
  const a = useAct()
  const [f, setF] = useState<any>(null)
  useEffect(() => {
    if (!q.data) return
    const p = q.data.profile ?? {}
    setF({ ...q.data.user, ...p, desiredJobFields: p.desiredJobFields ? p.desiredJobFields.split(',') : [], educations: q.data.educations, careers: q.data.careers })
  }, [q.data])
  if (!f) return <Loading q={q} />
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value === '' ? null : e.target.value })
  const save = () => a.run(() => put(`/resumes/${workerId}`, {
    name: f.name, phone: f.phone, email: f.email, birthDate: f.birthDate, gender: f.gender, address: f.address, disabilityType: f.disabilityType,
    disabilityTypeSecondary: f.disabilityTypeSecondary, disabilityDegree: f.disabilityDegree, assistiveDevices: f.assistiveDevices, hasPc: f.hasPc, hasInternet: f.hasInternet,
    softwareSkills: f.softwareSkills, workEnvironmentNote: f.workEnvironmentNote, desiredJobFields: f.desiredJobFields, skills: f.skills, introduction: f.introduction,
    educations: f.educations.filter((e: any) => e.institution && e.startDate).map((e: any) => ({ startDate: e.startDate, endDate: e.endDate || null, institution: e.institution, type: e.type, status: e.status, major: e.major })),
    careers: f.careers.filter((c: any) => c.institution && c.startDate).map((c: any) => ({ startDate: c.startDate, endDate: c.endDate || null, institution: c.institution, employmentType: c.employmentType, duties: c.duties, position: c.position })),
  }), '이력서를 저장했습니다.')
  const sel = (k: string, opts: string[], label: string) => (
    <TextField select label={label} value={f[k] ?? ''} onChange={set(k)}><MenuItem value="">선택 안 함</MenuItem>{opts.map((o) => <MenuItem key={o} value={o}>{L[o]}</MenuItem>)}</TextField>
  )
  return (
    // 넓은 관리 화면에서 입력칸이 화면 끝까지 늘어나지 않게 폭을 제한한다
    <Stack spacing={1.5} sx={{ maxWidth: 720 }}>
      <Typography variant="h3" component="h2">기본정보</Typography>
      <TextField label="이름" value={f.name ?? ''} onChange={set('name')} />
      <TextField type="date" label="생년월일" value={f.birthDate ?? ''} onChange={set('birthDate')} InputLabelProps={{ shrink: true }} inputProps={{ min: '1900-01-01', max: ymd() }} />
      {sel('gender', ['MALE', 'FEMALE'], '성별')}
      <TextField label="휴대폰번호" value={f.phone ?? ''} onChange={set('phone')} />
      <TextField label="이메일" type="email" value={f.email ?? ''} onChange={set('email')} />
      <TextField label="거주지" value={f.address ?? ''} onChange={set('address')} />
      <PhotoField workerId={workerId} fileId={q.data?.profile?.photoFileId} />
      <Typography variant="h3" component="h2">장애정보</Typography>
      {sel('disabilityType', DTYPES, '주 장애유형')}
      {sel('disabilityTypeSecondary', DTYPES, '부 장애유형')}
      {sel('disabilityDegree', ['SEVERE', 'MILD'], '장애정도')}
      <TextField label="사용 보조기기" value={f.assistiveDevices ?? ''} onChange={set('assistiveDevices')} />
      <Typography variant="h3" component="h2">재택근무 환경</Typography>
      <FormControlLabel control={<Checkbox checked={!!f.hasPc} onChange={(e) => setF({ ...f, hasPc: e.target.checked })} />} label="PC 보유" />
      <FormControlLabel control={<Checkbox checked={!!f.hasInternet} onChange={(e) => setF({ ...f, hasInternet: e.target.checked })} />} label="인터넷 사용 가능" />
      <TextField label="사용 가능 소프트웨어" value={f.softwareSkills ?? ''} onChange={set('softwareSkills')} />
      <TextField label="근무 환경 메모" value={f.workEnvironmentNote ?? ''} onChange={set('workEnvironmentNote')} />
      <Typography variant="h3" component="h2">희망 직무</Typography>
      <Stack direction="row" flexWrap="wrap" gap={1}>
        {FIELDS.map((x) => { const on = f.desiredJobFields.includes(x); return <Button key={x} size="small" variant={on ? 'contained' : 'outlined'} aria-pressed={on} onClick={() => setF({ ...f, desiredJobFields: on ? f.desiredJobFields.filter((y: string) => y !== x) : [...f.desiredJobFields, x] })}>{L[x]}</Button> })}
      </Stack>
      <TextField label="보유 기술" value={f.skills ?? ''} onChange={set('skills')} />
      <TextField label="자기소개" multiline minRows={3} value={f.introduction ?? ''} onChange={set('introduction')} />
      <RowsEditor title="학력" rows={f.educations} onChange={(v) => setF({ ...f, educations: v })}
        blank={{ startDate: '', endDate: '', institution: '', type: 'HIGH', status: 'GRADUATED', major: '' }}
        fields={[['institution', '기관명'], ['type', '구분', ['ELEMENTARY', 'MIDDLE', 'HIGH', 'UNIVERSITY', 'GRADUATE', 'VOCATIONAL'], 'educationType'], ['status', '상태', ['ENROLLED', 'GRADUATED', 'DROPPED_OUT', 'COMPLETED'], 'educationStatus'],
          ['major', '전공·과정'], ['startDate', '시작일', 'date'], ['endDate', '종료일', 'date']]} />
      <RowsEditor title="경력" rows={f.careers} onChange={(v) => setF({ ...f, careers: v })}
        blank={{ startDate: '', endDate: '', institution: '', employmentType: 'EMPLOYEE', duties: '', position: '' }}
        fields={[['institution', '기관명'], ['employmentType', '근무형태', ['INTERN', 'TRAINEE', 'EMPLOYEE']], ['duties', '담당업무'], ['position', '직급'],
          ['startDate', '시작일', 'date'], ['endDate', '종료일', 'date']]} />
      {compact && null}
      <Button variant="contained" sx={BIG} onClick={save} disabled={a.busy}>저장</Button>
      <Status msg={a.msg} />
    </Stack>
  )
}

type FieldDef = [string, string, (string[] | 'date')?, LabelScope?]

/** 학력·경력처럼 여러 행을 추가·수정·삭제하는 편집기 (RESM-006, RESM-007) */
function RowsEditor({ title, rows, onChange, blank, fields }: { title: string; rows: any[]; onChange: (v: any[]) => void; blank: any; fields: FieldDef[] }) {
  const set = (i: number, k: string, v: string) => onChange(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)))
  return (
    <Box>
      <Typography variant="h3" component="h2" sx={{ mb: 1 }}>{title}</Typography>
      {rows.map((r, i) => (
        <Card key={i} variant="outlined" sx={{ mb: 1 }}>
          <CardContent>
            <Stack spacing={1.25}>
              {fields.map(([k, l, t, scope]) => Array.isArray(t)
                ? <TextField key={k} select size="small" label={l} value={r[k] ?? ''} onChange={(e) => set(i, k, e.target.value)}>{t.map((o) => <MenuItem key={o} value={o}>{scope ? lbIn(scope, o) : L[o]}</MenuItem>)}</TextField>
                : <TextField key={k} size="small" label={l} type={t === 'date' ? 'date' : 'text'} value={r[k] ?? ''} onChange={(e) => set(i, k, e.target.value)} InputLabelProps={t === 'date' ? { shrink: true } : undefined}
                  inputProps={t === 'date' ? { min: '1900-01-01', max: DATE_MAX } : undefined} />)}
              <Button color="error" onClick={() => onChange(rows.filter((_, j) => j !== i))} aria-label={`${title} ${i + 1}번째 삭제`}>삭제</Button>
            </Stack>
          </CardContent>
        </Card>
      ))}
      <Button variant="outlined" onClick={() => onChange([...rows, { ...blank }])}>{title} 추가</Button>
    </Box>
  )
}

/** 증명사진 업로드 (RESM-005). JPG·PNG 5MB */
function PhotoField({ workerId, fileId }: { workerId: number; fileId?: number | null }) {
  const a = useAct()
  const [src, setSrc] = useState<string | null>(null)
  useEffect(() => { if (fileId) get<{ url: string }>(`/files/${fileId}/url`).then((r) => setSrc(r.url)).catch(() => setSrc(null)) }, [fileId])
  const upload = (input: HTMLInputElement) => {
    const f = input.files?.[0]
    input.value = ''  // 같은 파일을 다시 골라도 올라가게 비운다
    if (!f) return
    const fd = new FormData(); fd.append('file', f)
    a.run(() => api.post(`/resumes/${workerId}/photo`, fd), '증명사진을 올렸습니다.')
  }
  return (
    <Stack direction="row" spacing={2} alignItems="center">
      <Box sx={{ width: 72, height: 96, borderRadius: 1, bgcolor: 'action.hover', overflow: 'hidden', flexShrink: 0 }}>
        {src ? <img src={src} alt="증명사진" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <Typography variant="body2" sx={{ p: 1 }}>사진 없음</Typography>}
      </Box>
      <Box>
        <Button component="label" variant="outlined">증명사진 선택<input hidden type="file" accept=".jpg,.jpeg,.png,image/jpeg,image/png" onChange={(e) => upload(e.target)} /></Button>
        <Typography variant="body2" color="text.secondary">JPG·PNG, 5MB 이하</Typography>
        <Status msg={a.msg} />
      </Box>
    </Stack>
  )
}

function Resume() {
  const { me, reload } = useAuth()
  const q = useQ<any>(['resume', me!.id], `/resumes/${me!.id}`)
  const a = useAct()
  const seeking = q.data?.profile?.jobSeekingStatus === 'SEEKING'
  // 재직 중(출근 예정 포함)이면 서버가 구직 등록을 막으므로 버튼 대신 안내를 보여 준다
  const employed = (q.data?.employmentHistory ?? []).some((h: any) => ['ACTIVE', 'PENDING'].includes(h.status))
  return (
    <Box>
      <BackLink />
      <PageTitle>이력서</PageTitle>
      <Section title="구직 등록">
        <Typography sx={{ mb: 1 }}>현재 상태: <StatusChip value={q.data?.profile?.jobSeekingStatus} /></Typography>
        {employed && !seeking ? <Alert severity="info">재직 중에는 구직 등록을 할 수 없습니다.</Alert> : (
          <Button variant={seeking ? 'outlined' : 'contained'} disabled={a.busy || !q.data} onClick={() => a.run(() => post(`/resumes/${me!.id}/job-seeking`, { seeking: !seeking }), seeking ? '구직 등록을 해제했습니다.' : '구직 등록했습니다. 브이드림 매니저에게 알렸어요.').then(reload)}>
            {seeking ? '구직 등록 해제' : '구직 등록하기'}
          </Button>
        )}
        <Status msg={a.msg} />
      </Section>
      <ResumeEditor workerId={me!.id} />
      {!!q.data?.employmentHistory?.length && <Section title="재직 이력">{q.data.employmentHistory.map((h: any) => <Typography key={h.id}>{h.companyName} · {h.startDate} ~ {h.endDate ?? ''} <StatusChip value={h.status} label={lbIn('employment', h.status)} /></Typography>)}</Section>}
    </Box>
  )
}

function Jobs() {
  const [field, setField] = useState('')
  const [workType, setWorkType] = useState('')
  const [kw, setKw] = useState('')
  // 검색어는 입력이 잠깐 멈춘 뒤에 조회하고, 새 결과가 올 때까지 이전 목록을 유지해 목록이 비었다가 다시 나타나지 않게 한다
  const kwQ = useDebounced(kw.trim())
  const q = useQ<any[]>(['jobs', field, workType, kwQ], '/job-postings', { job_field: field || undefined, work_type: workType || undefined, q: kwQ || undefined }, KEEP)
  const nav = useNavigate()
  return (
    <Box>
      <BackLink />
      <PageTitle>채용 공고</PageTitle>
      <TextField select fullWidth label="직무 분야" value={field} onChange={(e) => setField(e.target.value)} sx={{ mb: 2 }}>
        <MenuItem value="">전체</MenuItem>{FIELDS.map((x) => <MenuItem key={x} value={x}>{L[x]}</MenuItem>)}
      </TextField>
      <Stack direction="row" spacing={1} sx={{ mb: 2 }}>
        <TextField select label="근무 형태" value={workType} onChange={(e) => setWorkType(e.target.value)} sx={{ minWidth: 120 }}>
          <MenuItem value="">전체</MenuItem><MenuItem value="REMOTE">재택</MenuItem><MenuItem value="HYBRID">혼합</MenuItem>
        </TextField>
        <TextField label="기업명·제목 검색" value={kw} onChange={(e) => setKw(e.target.value)} fullWidth />
      </Stack>
      <Loading q={q} />
      {q.data && !q.data.length && <Empty text="조건에 맞는 공고가 없습니다." />}
      {q.data?.map((p) => (
        <Card key={p.id} variant="outlined" sx={{ mb: 1, opacity: q.isPlaceholderData ? 0.6 : 1, transition: 'opacity .15s' }}>
          <CardActionArea onClick={() => nav(`/m/more/jobs/${p.id}`)}>
            <CardContent>
              <Typography sx={{ fontWeight: 700 }}>{p.title}</Typography>
              <Typography color="text.secondary">{p.companyName} · {lb(p.jobField)} · {lb(p.workType)} · 주 {p.weeklyWorkHours}시간</Typography>
              <Stack direction="row" spacing={1} sx={{ mt: 0.5 }}>{p.myApplication && <StatusChip value={p.myApplication.status} />}{!p.isOpen && <Chip size="small" label="마감 예정일 경과" />}</Stack>
            </CardContent>
          </CardActionArea>
        </Card>
      ))}
    </Box>
  )
}

function JobDetail() {
  const { id } = useParams()
  const q = useQ<any>(['job', id], `/job-postings/${id}`)
  const { reload } = useAuth()
  const a = useAct()
  const qc = useQueryClient()
  const [ask, setAsk] = useState(false)
  const [busy, setBusy] = useState(false)
  // 재직 중(입사 예정 포함)이면 서버가 지원을 막는다. 버튼을 누르게 두지 않고 이유를 먼저 알려 준다
  const emps = useQ<any[]>(['my-emps'], '/employments/me')
  const employed = emps.data?.find((e) => ['ACTIVE', 'PENDING'].includes(e.status))
  const p = q.data
  // 지원할 수 없는 이유. 맨 아래에 두면 긴 공고를 끝까지 내려야 보이므로 제목 바로 아래에 보여 준다
  const blocked = !p ? null : p.myApplication ? `지원 상태: ${lb(p.myApplication.status)}`
    : employed ? `${employed.companyName}에 ${employed.status === 'PENDING' ? '입사 예정' : '재직 중'}이라 다른 공고에 지원할 수 없습니다.`
    : !p.isOpen ? '지원이 마감된 공고입니다.' : null
  const apply = async (registerSeeking: boolean) => {
    setBusy(true); a.setMsg(null)
    try { await post(`/job-postings/${id}/apply`, { registerSeeking }); a.setMsg({ ok: true, text: '지원했습니다. 결과는 알림으로 알려 드려요.' }); qc.invalidateQueries(); reload() }
    catch (e: any) { if (e?.response?.data?.error?.code === 'NOT_SEEKING') setAsk(true); else a.setMsg({ ok: false, text: errMsg(e) }) }
    finally { setBusy(false) }
  }
  return (
    <Box>
      <BackLink />
      <Loading q={q} />
      {p && (
        <>
          <PageTitle>{p.title}</PageTitle>
          <Typography color="text.secondary" sx={{ mb: 2 }}>{p.companyName}</Typography>
          {blocked && <Alert severity="info" sx={{ mb: 2 }}>{blocked}</Alert>}
          {[['직무', lb(p.jobField)], ['근무 형태', `${lb(p.workType)}${p.workLocation ? ` · ${p.workLocation}` : ''}`], ['근무 시간', `${daysKo(p.workDays)} ${p.workStartTime}~${p.workEndTime}`], ['주 소정근로시간', `${p.weeklyWorkHours}시간`],
            ['급여', `${lb(p.salaryType)} ${p.salaryAmount.toLocaleString()}원`], ['계약 형태', `${lb(p.contractType)}${p.expectedEndDate ? ` (~${p.expectedEndDate})` : ''}`], ['모집 인원', `${p.headcount}명`],
            ['지원 장비', p.equipmentSupport], ['복리후생', p.benefits], ['근무 시작 예정일', p.expectedStartDate], ['마감 예정일', p.deadlineDate]]
            .map(([k, v]) => <Typography key={k}><b>{k}</b> {v || '-'}</Typography>)}
          <Section title="주요 업무"><Typography sx={{ whiteSpace: 'pre-wrap' }}>{p.mainDuties}</Typography></Section>
          {p.requirements && <Section title="자격 요건·우대 사항"><Typography sx={{ whiteSpace: 'pre-wrap' }}>{p.requirements}</Typography></Section>}
          {p.description && <Section title="상세 설명"><Typography sx={{ whiteSpace: 'pre-wrap' }}>{p.description}</Typography></Section>}
          {/* 결과 문구는 버튼 바로 위에 둔다. 버튼 아래에 두면 화면 밖에 떠서 지원이 된 줄 안다 */}
          <Status msg={a.msg} />
          {!blocked && <Button fullWidth variant="contained" sx={BIG} disabled={busy || !emps.data} onClick={() => apply(false)}>{busy ? '지원하는 중…' : '지원하기 (이력서가 기업에 공개됩니다)'}</Button>}
        </>
      )}
      <Dialog open={ask} onClose={() => setAsk(false)}>
        <DialogTitle>구직 등록이 필요해요</DialogTitle>
        <DialogContent>구직 등록을 하고 바로 지원할까요?</DialogContent>
        <DialogActions><Button onClick={() => setAsk(false)}>취소</Button><Button variant="contained" onClick={() => { setAsk(false); apply(true) }}>등록하고 지원</Button></DialogActions>
      </Dialog>
    </Box>
  )
}

function Applications() {
  const nav = useNavigate()
  const q = useQ<any[]>(['my-apps'], '/applications/me')
  const a = useAct()
  return (
    <Box>
      <BackLink />
      <PageTitle>지원 현황</PageTitle>
      <Loading q={q} />
      {q.data && !q.data.length && <><Empty text="지원한 공고가 없습니다." /><Button variant="outlined" onClick={() => nav('/m/more/jobs')}>채용 공고 보기</Button></>}
      {q.data?.map((x) => (
        <Section key={x.id} title={x.postingTitle}>
          <Typography>{x.companyName} · <StatusChip value={x.status} /></Typography>
          {x.interviewAt && <Typography>면접 {kst(x.interviewAt)} · {lb(x.interviewMethod)} · {x.interviewLocation}</Typography>}
          {x.startDate && <Typography>출근 시작일 {x.startDate}</Typography>}
          {['APPLIED', 'DOCUMENT_PASSED', 'INTERVIEW_SCHEDULED'].includes(x.status) && <Button color="error" onClick={() => a.run(() => post(`/applications/${x.id}/cancel`), '지원을 취소했습니다.')}>지원 취소</Button>}
        </Section>
      ))}
      <Status msg={a.msg} />
    </Box>
  )
}

function Leaves() {
  const q = useQ<any>(['my-leaves'], '/leaves/me')
  const a = useAct()
  const emps = useQ<any[]>(['my-emps'], '/employments/me')
  const blank = (): LeaveIn & { endDate: string } => ({ leaveType: 'ANNUAL', startDate: ymd(), endDate: ymd(), reason: '' })
  const [f, setF] = useState(blank)
  const [wd, setWd] = useState<any>(null)  // 철회할 신청
  const wdShown = useLast(wd)
  const b = q.data?.balance
  const half = f.leaveType.startsWith('HALF')
  // 반차는 오늘 이후의 계약상 근무일에만 쓸 수 있다 (서버와 같은 규칙을 미리 알려 준다)
  const workDays: string[] = (emps.data?.find((e) => ['ACTIVE', 'PENDING'].includes(e.status))?.contract?.workDays ?? '').split(',').filter(Boolean)
  const dow = f.startDate ? WEEK[(new Date(`${f.startDate}T00:00:00`).getDay() + 6) % 7] : ''
  const halfErr = !half || !f.startDate ? '' : f.startDate < ymd() ? '지난 날짜에는 반차를 신청할 수 없습니다.'
    : workDays.length && !workDays.includes(dow) ? `근무일(${daysKo(workDays.join(','))})이 아닌 날에는 반차를 신청할 수 없습니다.` : ''
  const rangeErr = !half && f.startDate && f.endDate && f.endDate < f.startDate ? '종료일이 시작일보다 빠릅니다.' : ''
  return (
    <Box>
      <BackLink />
      <PageTitle>휴가</PageTitle>
      {b && <Typography sx={{ mb: 2 }}>{b.year}년 연차 부여 {b.granted}일 · 사용 {b.used}일 · 승인 대기 {b.pending}일 · <b>잔여 {b.remaining}일</b></Typography>}
      <Section title="휴가 신청">
        <Stack spacing={1.5}>
          <TextField select label="종류" value={f.leaveType} onChange={(e) => setF({ ...f, leaveType: e.target.value as LeaveIn['leaveType'] })}>
            {['ANNUAL', 'HALF_DAY_AM', 'HALF_DAY_PM', 'SICK', 'OTHER'].map((x) => <MenuItem key={x} value={x}>{L[x]}</MenuItem>)}
          </TextField>
          <TextField type="date" label={half ? '날짜' : '시작일'} value={f.startDate} onChange={(e) => setF({ ...f, startDate: e.target.value })} InputLabelProps={{ shrink: true }}
            inputProps={half ? { min: ymd(), max: DATE_MAX } : { max: DATE_MAX }} error={!!halfErr} helperText={halfErr || (half && workDays.length ? `근무일: ${daysKo(workDays.join(','))}` : undefined)} />
          {!half && <TextField type="date" label="종료일" value={f.endDate} onChange={(e) => setF({ ...f, endDate: e.target.value })} InputLabelProps={{ shrink: true }}
            inputProps={{ min: f.startDate || undefined, max: DATE_MAX }} error={!!rangeErr} helperText={rangeErr || undefined} />}
          <TextField label="사유" value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} />
          <Button variant="contained" sx={BIG} disabled={a.busy || !f.startDate || (!half && !f.endDate) || !!halfErr || !!rangeErr}
            // 신청이 끝나면 입력값을 비워 같은 신청을 실수로 한 번 더 보내지 않게 한다
            onClick={() => a.run(() => post('/leaves', { ...f, reason: f.reason?.trim(), endDate: half ? f.startDate : f.endDate }), '휴가를 신청했습니다.').then((r) => { if (r !== undefined) setF(blank()) })}>신청하기</Button>
        </Stack>
        {/* 칸 사이 간격을 고르게: 빈 도움말 줄을 두지 않고, 결과 문구는 Stack 밖에 둬 비어 있을 때 간격이 생기지 않게 한다.
            카드의 마지막 요소이므로 문구의 아래 여백은 없앤다 (카드 아래 여백과 겹쳐 커 보인다) */}
        <Box sx={{ '& > [role="status"]': { mb: 0 } }}><Status msg={a.msg} /></Box>
      </Section>
      <Loading q={q} />
      {/* 버튼이 있는 줄과 없는 줄의 높이를 같게 한다 (근로자 화면 버튼의 최소 높이 44) */}
      {q.data?.requests?.map((r: any) => (
        <Stack key={r.id} direction="row" alignItems="center" sx={{ minHeight: 44, columnGap: 1, flexWrap: 'wrap' }}>
          <Typography sx={{ flex: 1, minWidth: 0 }}>{lb(r.leaveType)} {r.startDate}{r.endDate !== r.startDate ? `~${r.endDate}` : ''} ({r.days}일) <StatusChip value={r.status} /></Typography>
          {r.status === 'PENDING' && <Button size="small" onClick={() => setWd(r)}>철회</Button>}
        </Stack>
      ))}
      <ConfirmDialog open={!!wd} title="휴가 신청 철회" okText="철회" onClose={() => setWd(null)}
        text={wdShown ? `${lb(wdShown.leaveType)} ${wdShown.startDate}${wdShown.endDate !== wdShown.startDate ? `~${wdShown.endDate}` : ''} (${wdShown.days}일) 신청을 철회할까요?` : ''}
        onOk={() => a.run(() => post(`/leaves/${wd.id}/withdraw`), '신청을 철회했습니다.')} />
    </Box>
  )
}

function Contract() {
  const q = useQ<any[]>(['my-emps'], '/employments/me')
  return (
    <Box>
      <BackLink />
      <PageTitle>근로계약</PageTitle>
      <Loading q={q} />
      {q.data && !q.data.length && <Empty text="근로계약이 없습니다." />}
      {q.data?.map((e) => (
        <Section key={e.id} title={`${e.companyName} (${lbIn('employment', e.status)})`}>
          {e.contract && [['계약 기간', `${e.contract.startDate} ~ ${e.contract.endDate ?? '정함 없음'}`], ['근무 형태', `${lb(e.contract.workType)} · ${e.contract.workLocation}`],
            ['근무 시간', `${daysKo(e.contract.workDays)} ${e.contract.workStartTime}~${e.contract.workEndTime} (휴게 ${e.contract.breakMinutes}분)`], ['주 소정근로시간', `${e.contract.weeklyWorkHours}시간`],
            ['급여', `${lb(e.contract.salaryType)} ${e.contract.salaryAmount.toLocaleString()}원`], ['연차', `${e.contract.annualLeaveDays ?? '-'}일`], ['지원 장비', e.contract.equipmentSupport]]
            .map(([k, v]) => <Typography key={k}><b>{k}</b> {v ?? '-'}</Typography>)}
        </Section>
      ))}
    </Box>
  )
}

function Resign() {
  const q = useQ<any[]>(['my-resign'], '/resignations')
  const a = useAct()
  const [f, setF] = useState({ plannedDate: '', reason: '' })
  const [confirm, setConfirm] = useState(false)
  const [wd, setWd] = useState<any>(null)  // 철회할 신청
  const wdShown = useLast(wd)
  // 서버와 같은 범위(오늘 ~ 1년 뒤)를 입력칸에서 먼저 막고, 벗어나면 무엇을 고칠지 알려 준다
  const min = ymd()
  const max = ymdAfter(365)
  const dateErr = !f.plannedDate ? '' : f.plannedDate < min ? '퇴사 예정일은 오늘 이후여야 합니다.' : f.plannedDate > max ? '퇴사 예정일은 오늘부터 1년 이내로 정해 주세요.' : ''
  return (
    <Box>
      <BackLink />
      <PageTitle>퇴사 신청</PageTitle>
      <Typography sx={{ mb: 2 }}>퇴사 전에 담당 매니저와 먼저 이야기해 주세요. 신청하면 담당 매니저에게 알림이 갑니다.</Typography>
      <Stack spacing={1.5}>
        <TextField type="date" label="퇴사 예정일" value={f.plannedDate} onChange={(e) => setF({ ...f, plannedDate: e.target.value })} InputLabelProps={{ shrink: true }} inputProps={{ min, max }}
          error={!!dateErr} helperText={dateErr || '오늘부터 1년 이내의 날짜를 골라 주세요.'} />
        <TextField label="사유" multiline value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} />
        <Button variant="contained" color="error" sx={BIG} disabled={a.busy || !f.plannedDate || !!dateErr || !f.reason.trim()} onClick={() => setConfirm(true)}>퇴사 신청하기</Button>
      </Stack>
      <Status msg={a.msg} />
      {q.data?.map((r) => (
        <Stack key={r.id} direction="row" alignItems="center" sx={{ minHeight: 44, columnGap: 1, flexWrap: 'wrap' }}>
          <Typography sx={{ flex: 1, minWidth: 0 }}>{r.plannedDate} · {r.reason} <StatusChip value={r.status} /></Typography>
          {r.status === 'PENDING' && <Button size="small" onClick={() => setWd(r)}>철회</Button>}
        </Stack>
      ))}
      <ConfirmDialog open={!!wd} title="퇴사 신청 철회" okText="철회" onClose={() => setWd(null)}
        text={wdShown ? `${wdShown.plannedDate} 퇴사 신청을 철회할까요?` : ''}
        onOk={() => a.run(() => post(`/resignations/${wd.id}/withdraw`), '신청을 철회했습니다.')} />
      <Dialog open={confirm} onClose={() => setConfirm(false)}>
        <DialogTitle>퇴사를 신청할까요?</DialogTitle>
        <DialogActions><Button onClick={() => setConfirm(false)}>취소</Button><Button color="error" variant="contained" onClick={async () => { setConfirm(false); if (await a.run(() => post('/resignations', { ...f, reason: f.reason.trim() }), '퇴사를 신청했습니다.') !== undefined) setF({ plannedDate: '', reason: '' }) }}>신청</Button></DialogActions>
      </Dialog>
    </Box>
  )
}

/** 비밀번호 변경 (AUTH-003) */
function PasswordForm() {
  const a = useAct()
  const [p, setP] = useState({ currentPassword: '', newPassword: '', confirm: '' })
  const mismatch = !!p.confirm && p.newPassword !== p.confirm
  return (
    <Stack spacing={1.5} component="form" onSubmit={(e) => { e.preventDefault(); a.run(() => post('/auth/password', { currentPassword: p.currentPassword, newPassword: p.newPassword }), '비밀번호를 바꿨습니다.').then((r) => { if (r !== undefined) setP({ currentPassword: '', newPassword: '', confirm: '' }) }) }}>
      <Typography variant="h3" component="h2">비밀번호 변경</Typography>
      <TextField type="password" label="현재 비밀번호" autoComplete="current-password" value={p.currentPassword} onChange={(e) => setP({ ...p, currentPassword: e.target.value })} />
      <TextField type="password" label="새 비밀번호 (8자 이상)" autoComplete="new-password" value={p.newPassword} onChange={(e) => setP({ ...p, newPassword: e.target.value })} />
      <TextField type="password" label="새 비밀번호 확인" autoComplete="new-password" value={p.confirm} error={mismatch} helperText={mismatch ? '새 비밀번호와 다릅니다.' : ' '} onChange={(e) => setP({ ...p, confirm: e.target.value })} />
      <Button type="submit" variant="outlined" disabled={!p.currentPassword || p.newPassword.length < 8 || mismatch}>비밀번호 바꾸기</Button>
      <Status msg={a.msg} />
    </Stack>
  )
}

export function MyInfo() {
  const { me, reload, logout } = useAuth()
  const nav = useNavigate()
  const a = useAct()
  const [f, setF] = useState({ name: me?.name ?? '', phone: me?.phone ?? '', email: me?.email ?? '' })
  return (
    <Box>
      <PageTitle>내 정보</PageTitle>
      <Stack spacing={1.5} sx={{ maxWidth: 560 }}>
        <Typography>아이디 {me?.loginId} · {lb(me?.role)}{me?.companyName ? ` · ${me.companyName}` : ''}</Typography>
        <TextField label="이름" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <TextField label="휴대폰번호" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
        <TextField label="이메일" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        <Button variant="contained" onClick={() => a.run(() => api.patch('/auth/me', f), '저장했습니다.').then(reload)}>저장</Button>
        {me?.isDemo ? <Typography color="text.secondary">데모 계정은 비밀번호를 바꿀 수 없습니다.</Typography> : <PasswordForm />}
        <Button onClick={() => { logout(); nav('/') }}>로그아웃</Button>
      </Stack>
      <Status msg={a.msg} />
    </Box>
  )
}

export default function MobileApp({ onToggleTheme }: { onToggleTheme: () => void }) {
  return (
    <Routes>
      <Route element={<MobileLayout onToggleTheme={onToggleTheme} />}>
        <Route index element={<Home />} />
        <Route path="tasks" element={<Tasks />} />
        <Route path="tasks/:id" element={<TaskDetail />} />
        <Route path="log" element={<WorkLog />} />
        <Route path="attendance" element={<Attendance />} />
        <Route path="more" element={<More />} />
        <Route path="messages" element={<MessagesPage base="/m" />} />
        <Route path="messages/new" element={<MessageCompose base="/m" />} />
        <Route path="messages/:id" element={<MessageDetail base="/m" />} />
        <Route path="notifications" element={<NotificationsPage />} />
        <Route path="more/messages" element={<MessagesPage base="/m" />} />
        <Route path="more/notifications" element={<NotificationsPage />} />
        <Route path="more/resume" element={<Resume />} />
        <Route path="more/jobs" element={<Jobs />} />
        <Route path="more/jobs/:id" element={<JobDetail />} />
        <Route path="more/applications" element={<Applications />} />
        <Route path="more/leaves" element={<Leaves />} />
        <Route path="more/contract" element={<Contract />} />
        <Route path="more/resign" element={<Resign />} />
        <Route path="more/notices" element={<NoticesPage />} />
        <Route path="more/me" element={<MyInfo />} />
      </Route>
    </Routes>
  )
}
