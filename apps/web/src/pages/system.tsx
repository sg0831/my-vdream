import { useState } from 'react'
import { Route, Routes } from 'react-router-dom'
import { Alert, Box, Button, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, MenuItem, Stack, TextField, Typography } from '@mui/material'
import { del, post, put } from '../api'
import { kstDate, L, lb } from '../labels'
import { MessageDetail, MessagesPage, NotificationsPage } from '../shared'
import { useAuth } from '../auth'
import { ConfirmDialog, DataTable, DialogError, KEEP, Loading, PageTitle, Section, Stat, StatGrid, Status, StatusChip, useAct, useDebounced, useDialogAct, useLast, useQ } from '../ui'
import { AdminLayout, SA_MENU } from './admin'
import { MyInfo } from './mobile'

function SysDashboard() {
  const q = useQ<any>(['sysdash'], '/system/dashboard')
  const a = useAct()
  const [confirm, setConfirm] = useState(false)
  const d = q.data
  return (
    <Box>
      <PageTitle action={<Button color="error" variant="outlined" onClick={() => setConfirm(true)}>데모 데이터 초기화</Button>}>시스템 현황</PageTitle>
      <Status msg={a.msg} />
      <Loading q={q} />
      {d && (
        <StatGrid>
          <Stat label="기업" value={d.companies} />
          {Object.entries(d.users).map(([k, v]) => <Stat key={k} label={`${lb(k)} 계정`} value={v as number} />)}
          <Stat label="구직중 근로자" value={d.seekers} /><Stat label="재직 근로자" value={d.activeWorkers} />
          <Stat label="게시 중 공고" value={d.publishedPostings} /><Stat label="오늘 출근" value={d.checkedInToday} />
        </StatGrid>
      )}
      <Dialog open={confirm} onClose={() => setConfirm(false)}>
        <DialogTitle>모든 데이터를 시드 상태로 되돌릴까요?</DialogTitle>
        <DialogContent>체험하며 바뀐 데이터가 모두 지워지고 최근 3개월 데모 데이터가 다시 만들어집니다. 다시 로그인해야 합니다.</DialogContent>
        <DialogActions><Button onClick={() => setConfirm(false)}>취소</Button><Button color="error" variant="contained" onClick={async () => {
          setConfirm(false); const r = await a.run(() => post('/system/demo-reset'), '초기화했습니다.'); if (r) setTimeout(() => { location.href = '/' }, 1200)
        }}>초기화</Button></DialogActions>
      </Dialog>
    </Box>
  )
}

const EMPTY_CO = { name: '', businessRegistrationNo: '', representativeName: '', employmentInsuranceNo: '', industry: '', address: '', phone: '', managerId: '', status: 'ACTIVE' }

function SysCompanies() {
  const [kw, setKw] = useState('')
  const kwQ = useDebounced(kw.trim())
  const q = useQ<any[]>(['companies-sa', kwQ], '/companies', { q: kwQ || undefined }, KEEP)
  const vms = useQ<any[]>(['users', 'VDREAM_MANAGER'], '/users', { role: 'VDREAM_MANAGER', status: 'ACTIVE' })
  const a = useAct()
  const d = useDialogAct(a)
  const [f, setFRaw] = useState<any>(null)
  const setF = (v: any) => { d.clear(); setFRaw(v) }  // 열거나 값을 고치면 지난 오류를 지운다
  const shown = useLast(f)  // 닫히는 동안 제목이 바뀌어 보이지 않게 한다
  const open = setF
  const save = () => {
    const body = { ...f, managerId: f.managerId || null }
    delete body.id; delete body.managerName; delete body.activeWorkers; delete body.createdAt; delete body.updatedAt
    // 실패하면 입력값을 지우지 않고 대화상자 안에만 오류를 보여 준다
    return d.run(() => (f.id ? put(`/companies/${f.id}`, body) : post('/companies', body)), '저장했습니다.').then((r) => { if (r !== undefined) setF(null) })
  }
  return (
    <Box>
      <PageTitle action={<Button variant="contained" onClick={() => open({ ...EMPTY_CO })}>기업 등록</Button>}>기업 관리</PageTitle>
      <TextField size="small" label="기업명·사업자번호 검색" value={kw} onChange={(e) => setKw(e.target.value)} sx={{ mb: 2, minWidth: 240 }} />
      <Status msg={a.msg} />
      <Loading q={q} />
      {q.data && <Section title={`기업 ${q.data.length}곳`}><DataTable caption="기업" rows={q.data} onRow={(r: any) => open({ ...r, managerId: r.managerId ?? '' })} cols={[
        { label: '기업명', render: (r: any) => r.name }, { label: '사업자번호', render: (r: any) => r.businessRegistrationNo }, { label: '담당 매니저', render: (r: any) => r.managerName ?? '미지정' },
        { label: '재직', render: (r: any) => r.activeWorkers }, { label: '상태', render: (r: any) => <StatusChip value={r.status} label={r.status === 'ACTIVE' ? '활성' : '비활성'} /> }]} /></Section>}
      <Dialog open={!!f} onClose={() => setF(null)} fullWidth>
        <DialogTitle>{shown?.id ? '기업 수정' : '기업 등록'}</DialogTitle>
        <DialogContent><Stack spacing={2} sx={{ mt: 1 }}>
          {f && [['name', '기업명'], ['businessRegistrationNo', '사업자등록번호'], ['representativeName', '대표자명'], ['employmentInsuranceNo', '고용보험 사업장관리번호'], ['industry', '업종'], ['address', '주소'], ['phone', '대표 전화']]
            .map(([k, l]) => <TextField key={k} label={l} required={k === 'name'} value={f[k] ?? ''} onChange={(e) => setF({ ...f, [k]: e.target.value })}
              helperText={k === 'businessRegistrationNo' ? '숫자 10자리 (예: 214-81-12345). 다른 기업과 겹칠 수 없습니다.' : undefined} />)}
          {f && <TextField select label="담당 매니저" value={f.managerId} onChange={(e) => setF({ ...f, managerId: e.target.value })}><MenuItem value="">미지정</MenuItem>{vms.data?.map((v) => <MenuItem key={v.id} value={v.id}>{v.name}</MenuItem>)}</TextField>}
          {f && <TextField select label="상태" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}
            helperText={f.status === 'INACTIVE' ? '비활성 기업의 담당자는 로그인할 수 없습니다.' : undefined}><MenuItem value="ACTIVE">활성</MenuItem><MenuItem value="INACTIVE">비활성</MenuItem></TextField>}
          <DialogError text={d.error} />
        </Stack></DialogContent>
        <DialogActions><Button onClick={() => setF(null)}>닫기</Button><Button variant="contained" disabled={!f?.name?.trim() || d.busy} onClick={save}>저장</Button></DialogActions>
      </Dialog>
    </Box>
  )
}

const MIN_PASSWORD = 8

function SysUsers() {
  const [role, setRole] = useState('')
  const [kw, setKw] = useState('')
  const [company, setCompany] = useState('')
  const [status, setStatus] = useState('')
  const kwQ = useDebounced(kw.trim())
  const q = useQ<any[]>(['users', role, kwQ, company, status], '/users', { role: role || undefined, q: kwQ || undefined, company_id: company || undefined, status: status || undefined }, KEEP)
  const cos = useQ<any[]>(['companies-sa'], '/companies')
  const { me } = useAuth()
  const a = useAct()
  const d = useDialogAct(a)
  const [f, setFRaw] = useState<any>(null)
  const setF = (v: any) => { d.clear(); setFRaw(v) }  // 열거나 값을 고치면 지난 오류를 지운다
  const shown = useLast(f)
  const open = setF
  // 다른 시스템관리자 계정은 슈퍼관리자만 바꿀 수 있다. 슈퍼관리자는 비활성화할 수 없다
  const lockedSa = !!f?.id && f.role === 'SYSTEM_ADMIN' && f.id !== me?.id && !me?.isSuperAdmin
  const pwLocked = lockedSa || f?.isDemo
  const statusLocked = lockedSa || f?.isDemo || f?.isSuperAdmin
  const pwShort = !!f?.password && f.password.length < MIN_PASSWORD
  const missing = !f ? [] : [!f.loginId?.trim() && '아이디', !f.name?.trim() && '이름', !f.id && (f.password ?? '').length < MIN_PASSWORD && `초기 비밀번호(${MIN_PASSWORD}자 이상)`,
    f.role === 'COMPANY_MANAGER' && !f.companyId && '소속 기업'].filter(Boolean) as string[]
  const save = () => {
    const b = { loginId: f.loginId.trim(), name: f.name.trim(), role: f.role, password: f.password || null, phone: f.phone || null, email: f.email || null, companyId: f.companyId || null, status: f.status }
    return d.run(() => (f.id ? put(`/users/${f.id}`, b) : post('/users', b)), '저장했습니다.').then((r) => { if (r !== undefined) setF(null) })
  }
  return (
    <Box>
      <PageTitle action={<Button variant="contained" onClick={() => open({ loginId: '', name: '', role: 'WORKER', password: '', phone: '', email: '', companyId: '', status: 'ACTIVE' })}>계정 생성</Button>}>계정 관리</PageTitle>
      {!me?.isSuperAdmin && <Alert severity="info" sx={{ mb: 2 }}>다른 시스템관리자 계정의 비밀번호 초기화·비활성화는 슈퍼관리자(초기 관리자 계정)만 할 수 있습니다. 내 계정은 직접 관리할 수 있습니다.</Alert>}
      <TextField select size="small" label="역할" value={role} onChange={(e) => setRole(e.target.value)} sx={{ mb: 2, minWidth: 180 }}>
        <MenuItem value="">전체</MenuItem>{['WORKER', 'COMPANY_MANAGER', 'VDREAM_MANAGER', 'SYSTEM_ADMIN'].map((x) => <MenuItem key={x} value={x}>{L[x]}</MenuItem>)}
      </TextField>
      <TextField select size="small" label="소속 기업" value={company} onChange={(e) => setCompany(e.target.value)} sx={{ mb: 2, ml: 2, minWidth: 160 }}>
        <MenuItem value="">전체</MenuItem>{cos.data?.map((c) => <MenuItem key={c.id} value={c.id}>{c.name}</MenuItem>)}
      </TextField>
      <TextField select size="small" label="상태" value={status} onChange={(e) => setStatus(e.target.value)} sx={{ mb: 2, ml: 2, minWidth: 120 }}>
        <MenuItem value="">전체</MenuItem><MenuItem value="ACTIVE">활성</MenuItem><MenuItem value="INACTIVE">비활성</MenuItem>
      </TextField>
      <TextField size="small" label="이름·아이디 검색" value={kw} onChange={(e) => setKw(e.target.value)} sx={{ mb: 2, ml: 2 }} />
      <Status msg={a.msg} />
      <Loading q={q} />
      {q.data && <Section title={`계정 ${q.data.length}개`}><DataTable caption="계정" rows={q.data} onRow={(r: any) => open({ ...r, password: '', companyId: r.companyId ?? '' })} cols={[
        { label: '아이디', render: (r: any) => r.loginId }, { label: '이름', render: (r: any) => r.name },
        { label: '역할', render: (r: any) => <>{lb(r.role)}{r.isSuperAdmin && <Chip size="small" color="primary" label="슈퍼관리자" sx={{ ml: 0.5 }} />}</> },
        { label: '소속', render: (r: any) => r.companyName ?? '-' }, { label: '데모', render: (r: any) => (r.isDemo ? '데모' : '') },
        { label: '상태', render: (r: any) => <StatusChip value={r.status} label={r.status === 'ACTIVE' ? '활성' : '비활성'} /> }]} /></Section>}
      <Dialog open={!!f} onClose={() => setF(null)} fullWidth>
        <DialogTitle>{shown?.id ? '계정 수정' : '계정 생성'}</DialogTitle>
        <DialogContent><Stack spacing={2} sx={{ mt: 1 }}>
          {f && <>
            {lockedSa && <Alert severity="warning">다른 시스템관리자 계정입니다. 슈퍼관리자만 변경할 수 있어 읽기 전용으로 보여 드립니다.</Alert>}
            <TextField label="아이디" required value={f.loginId} disabled={!!f.id} onChange={(e) => setF({ ...f, loginId: e.target.value })} />
            <TextField label="이름" required value={f.name} disabled={lockedSa} onChange={(e) => setF({ ...f, name: e.target.value })} />
            <TextField select label="역할" value={f.role} disabled={!!f.id} onChange={(e) => setF({ ...f, role: e.target.value })}>{['WORKER', 'COMPANY_MANAGER', 'VDREAM_MANAGER', 'SYSTEM_ADMIN'].map((x) => <MenuItem key={x} value={x}>{L[x]}</MenuItem>)}</TextField>
            {f.role === 'COMPANY_MANAGER' && <TextField select label="소속 기업" value={f.companyId} onChange={(e) => setF({ ...f, companyId: e.target.value })}>{cos.data?.map((c) => <MenuItem key={c.id} value={c.id}>{c.name}</MenuItem>)}</TextField>}
            <TextField label="휴대폰번호" value={f.phone ?? ''} disabled={lockedSa} onChange={(e) => setF({ ...f, phone: e.target.value })} />
            <TextField label="이메일" type="email" value={f.email ?? ''} disabled={lockedSa} onChange={(e) => setF({ ...f, email: e.target.value })} />
            <TextField label={f.id ? '새 비밀번호 (초기화할 때만)' : '초기 비밀번호'} type="password" autoComplete="new-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} disabled={pwLocked}
              required={!f.id} error={pwShort}
              helperText={f.isDemo ? '데모 계정은 비밀번호를 바꿀 수 없습니다.' : lockedSa ? '다른 시스템관리자의 비밀번호는 슈퍼관리자만 초기화할 수 있습니다.' : `${MIN_PASSWORD}자 이상`} />
            <FormControlLabel control={<Checkbox checked={f.status === 'ACTIVE'} disabled={statusLocked} onChange={(e) => setF({ ...f, status: e.target.checked ? 'ACTIVE' : 'INACTIVE' })} />}
              label={f.isSuperAdmin ? '활성 (슈퍼관리자는 비활성화할 수 없습니다)' : f.isDemo ? '활성 (데모 계정은 비활성화할 수 없습니다)' : '활성'} />
            {f.id === me?.id && f.status === 'INACTIVE' && <Alert severity="warning">내 계정을 비활성화하면 바로 로그인할 수 없게 됩니다.</Alert>}
            {!!missing.length && <Typography variant="body2" color="text.secondary">저장하려면 입력하세요: {missing.join(', ')}</Typography>}
            <DialogError text={d.error} />
          </>}
        </Stack></DialogContent>
        <DialogActions><Button onClick={() => setF(null)}>닫기</Button><Button variant="contained" disabled={!f || lockedSa || !!missing.length || pwShort || d.busy} onClick={save}>저장</Button></DialogActions>
      </Dialog>
    </Box>
  )
}

function SysAnnouncements() {
  const q = useQ<any[]>(['announcements'], '/announcements')
  const a = useAct()
  const d = useDialogAct(a)
  const [f, setFRaw] = useState<any>(null)
  const setF = (v: any) => { d.clear(); setFRaw(v) }  // 열거나 값을 고치면 지난 오류를 지운다
  const shown = useLast(f)
  const [delTarget, setDelTarget] = useState<any>(null)
  const delShown = useLast(delTarget)
  const save = () => {
    const b = { title: f.title.trim(), content: f.content.trim(), audience: f.audience, isPinned: f.isPinned }
    return d.run(() => (f.id ? put(`/announcements/${f.id}`, b) : post('/announcements', b)), f.id ? '공지를 수정했습니다.' : '공지를 올렸습니다.').then((r) => { if (r !== undefined) setF(null) })
  }
  return (
    <Box>
      <PageTitle action={<Button variant="contained" onClick={() => setF({ title: '', content: '', audience: 'ALL', isPinned: false })}>공지 작성</Button>}>공지사항</PageTitle>
      <Status msg={a.msg} />
      <Loading q={q} />
      {q.data && <Section title={`공지 ${q.data.length}건`}><DataTable caption="공지" rows={q.data} onRow={(r: any) => setF(r)} cols={[{ label: '제목', wrap: true, render: (r: any) => r.title }, { label: '공개 범위', render: (r: any) => lb(r.audience) },
        { label: '고정', render: (r: any) => (r.isPinned ? '고정' : '') }, { label: '작성일', render: (r: any) => kstDate(r.createdAt) },
        { label: '', render: (r: any) => <>
          <Button size="small" onClick={(e) => { e.stopPropagation(); setF(r) }}>수정</Button>
          <Button size="small" color="error" onClick={(e) => { e.stopPropagation(); setDelTarget(r) }}>삭제</Button>
        </> }]} /></Section>}
      <ConfirmDialog open={!!delTarget} title="공지 삭제" text={`'${delShown?.title ?? ''}' 공지를 삭제할까요? 모든 사용자에게서 사라집니다.`} okText="삭제"
        onClose={() => setDelTarget(null)} onOk={() => a.run(() => del(`/announcements/${delTarget.id}`), '삭제했습니다.')} />
      <Dialog open={!!f} onClose={() => setF(null)} fullWidth>
        <DialogTitle>{shown?.id ? '공지 수정' : '공지 작성'}</DialogTitle>
        <DialogContent><Stack spacing={2} sx={{ mt: 1 }}>
          {f && <>
            <TextField label="제목" required value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
            <TextField label="본문" required multiline minRows={4} value={f.content} onChange={(e) => setF({ ...f, content: e.target.value })} />
            <TextField select label="공개 범위" value={f.audience} onChange={(e) => setF({ ...f, audience: e.target.value })}>{['ALL', 'VDREAM', 'COMPANY', 'WORKER'].map((x) => <MenuItem key={x} value={x}>{x === 'ALL' ? '모두' : x === 'WORKER' ? '근로자' : L[x]}</MenuItem>)}</TextField>
            <FormControlLabel control={<Checkbox checked={f.isPinned} onChange={(e) => setF({ ...f, isPinned: e.target.checked })} />} label="상단 고정" />
            <DialogError text={d.error} />
          </>}
        </Stack></DialogContent>
        <DialogActions><Button onClick={() => setF(null)}>닫기</Button><Button variant="contained" disabled={!f?.title?.trim() || !f?.content?.trim() || d.busy} onClick={save}>{shown?.id ? '수정 저장' : '공지 올리기'}</Button></DialogActions>
      </Dialog>
    </Box>
  )
}

export default function SystemApp({ onToggleTheme }: { onToggleTheme: () => void }) {
  return (
    <Routes>
      <Route element={<AdminLayout base="/system" menu={SA_MENU} onToggleTheme={onToggleTheme} />}>
        <Route index element={<SysDashboard />} />
        <Route path="companies" element={<SysCompanies />} />
        <Route path="users" element={<SysUsers />} />
        <Route path="announcements" element={<SysAnnouncements />} />
        <Route path="messages" element={<MessagesPage base="/system" />} />
        <Route path="messages/:id" element={<MessageDetail base="/system" />} />
        <Route path="notifications" element={<NotificationsPage />} />
        <Route path="me" element={<MyInfo />} />
      </Route>
    </Routes>
  )
}
