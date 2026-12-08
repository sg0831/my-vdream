import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'

afterEach(cleanup)
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { daysKo, hm, kstTime, lb, lbIn, tone } from './labels'
import { AuthProvider } from './auth'
import { DataTable, PhoneFrame, PromptDialog, StatusChip } from './ui'

function wrap(ui: React.ReactNode) {
  return render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><AuthProvider>{ui}</AuthProvider></MemoryRouter></QueryClientProvider>)
}

describe('labels', () => {
  it('상태 코드를 한국어로 바꾸고 톤을 고른다', () => {
    expect(lb('RETURNED')).toBe('보완 요청')
    expect(lb('DOUBLE')).toBe('인정(2배수)')
    expect(tone('CONFIRMED')).toBe('success')
    expect(tone('ABSENT')).toBe('error')
    expect(hm(135)).toBe('2시간 15분')
  })
  it('같은 코드라도 영역에 맞는 말로 보여준다', () => {
    expect(lb('NORMAL')).toBe('정상')
    expect(lbIn('priority', 'NORMAL')).toBe('보통')
    expect(lbIn('educationType', 'HIGH')).toBe('고등학교')
    expect(lbIn('educationStatus', 'COMPLETED')).toBe('수료')
    expect(lbIn('employment', 'PENDING')).toBe('입사 예정')
    expect(lbIn('educationType', 'UNIVERSITY')).toBe('대학교')
  })
  it('정정 대화상자에 넣을 시각을 KST로 바꾼다', () => {
    expect(kstTime('2026-11-01T23:55:00Z')).toBe('08:55')
    expect(kstTime(null)).toBe('')
    expect(daysKo('MON,WED,FRI')).toBe('월·수·금')
  })
})

describe('StatusChip', () => {
  it('색상만이 아니라 텍스트 레이블로 상태를 보여준다 (ACCS-007)', () => {
    wrap(<StatusChip value="SUBMITTED" />)
    expect(screen.getByText('제출됨')).toBeTruthy()
  })
})

describe('PhoneFrame', () => {
  it('데스크톱 폭에서는 휴대폰 프레임과 안내를 보여준다', () => {
    ;(globalThis as any).__viewportWidth = 1280
    wrap(<PhoneFrame><p>근로자 화면</p></PhoneFrame>)
    expect(screen.getByText('새 창으로 열기')).toBeTruthy()
    expect(screen.getByText('이 화면에서 해볼 것')).toBeTruthy()
  })
  it('휴대폰 폭에서는 프레임 없이 화면을 가득 채운다', () => {
    ;(globalThis as any).__viewportWidth = 390
    wrap(<PhoneFrame><p>근로자 화면</p></PhoneFrame>)
    expect(screen.getByText('근로자 화면')).toBeTruthy()
    expect(screen.queryByText('새 창으로 열기')).toBeNull()
  })
})

describe('DataTable', () => {
  it('행에서 Enter를 누르면 행을 열고, 행 안 버튼의 Enter는 행 이동을 일으키지 않는다', () => {
    const opened: number[] = []
    const clicked: number[] = []
    wrap(<DataTable caption="표" rows={[{ id: 1 }]} onRow={(r) => opened.push(r.id)}
      cols={[{ label: '동작', render: (r) => <button onClick={() => clicked.push(r.id)}>승인</button> }]} />)
    const row = screen.getByRole('button', { name: '승인' }).closest('tr')!
    fireEvent.keyDown(screen.getByRole('button', { name: '승인' }), { key: 'Enter' })
    expect(opened).toEqual([])
    fireEvent.keyDown(row, { key: 'Enter' })
    expect(opened).toEqual([1])
  })
})

describe('PromptDialog', () => {
  it('필수 입력이 비어 있으면 확인할 수 없고, 앞뒤 공백을 지운 값을 넘긴다', () => {
    const got: string[] = []
    wrap(<PromptDialog open title="반려 사유" label="사유" required onClose={() => {}} onOk={(v) => got.push(v)} />)
    const ok = screen.getByRole('button', { name: '확인' }) as HTMLButtonElement
    expect(ok.disabled).toBe(true)
    const input = screen.getByRole('textbox')
    fireEvent.change(input, { target: { value: '   ' } })
    expect(ok.disabled).toBe(true)
    fireEvent.change(input, { target: { value: '  서류 보완 필요  ' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(got).toEqual(['서류 보완 필요'])
  })
  it('Shift+Enter는 줄바꿈으로 두고 확인하지 않는다', () => {
    const got: string[] = []
    wrap(<PromptDialog open title="메모" label="메모" onClose={() => {}} onOk={(v) => got.push(v)} />)
    const input = screen.getByRole('textbox')
    fireEvent.change(input, { target: { value: '첫 줄' } })
    fireEvent.keyDown(input, { key: 'Enter', shiftKey: true })
    expect(got).toEqual([])
  })
})
