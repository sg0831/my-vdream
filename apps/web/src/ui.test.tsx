import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

afterEach(cleanup)
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { daysKo, hm, kstTime, lb, lbIn, tone } from './labels'
import { AuthProvider } from './auth'
import { PhoneFrame, StatusChip } from './ui'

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
