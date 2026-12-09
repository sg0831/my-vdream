"""엑셀 등 사람이 읽는 출력에 쓰는 코드 → 한국어 표기. 화면 표기는 프론트 labels.ts와 맞춘다."""

KO: dict[str, str] = {
    "NORMAL": "정상", "LATE": "지각", "EARLY_LEAVE": "조퇴", "LATE_EARLY_LEAVE": "지각·조퇴", "ABSENT": "결근", "ON_LEAVE": "휴가",
    "DRAFT": "작성중", "SUBMITTED": "제출됨", "CONFIRMED": "확인됨", "RETURNED": "보완 요청",
    "ANNUAL": "연차", "HALF_DAY_AM": "오전 반차", "HALF_DAY_PM": "오후 반차", "SICK": "병가", "OTHER": "기타",
    "REMOTE": "재택", "HYBRID": "혼합", "MONTHLY": "월급", "HOURLY": "시급",
    "PHYSICAL": "지체", "BRAIN_LESION": "뇌병변", "VISUAL": "시각", "HEARING": "청각", "SPEECH": "언어", "FACIAL": "안면", "KIDNEY": "신장",
    "HEART": "심장", "LIVER": "간", "RESPIRATORY": "호흡기", "OSTOMY": "장루·요루", "EPILEPSY": "뇌전증", "INTELLECTUAL": "지적",
    "AUTISM": "자폐성", "MENTAL": "정신",
    "DATA_LABELING": "데이터 라벨링", "DOCUMENT_ENTRY": "문서·데이터 입력", "CONTENT_MONITORING": "콘텐츠 모니터링", "DESIGN": "디자인",
    "VIDEO_EDITING": "영상 편집", "CONTENT_WRITING": "콘텐츠 작성", "CUSTOMER_SUPPORT": "고객 응대", "RESEARCH": "리서치·조사",
}


def ko(code: str | None) -> str:
    return KO.get(code, code) if code else ""


def duration_ko(minutes: int) -> str:
    """분을 '9시간 31분'처럼 읽기 쉬운 말로 바꾼다. 60분 미만은 '25분'."""
    h, m = divmod(max(int(minutes), 0), 60)
    if not h:
        return f"{m}분"
    return f"{h}시간 {m}분" if m else f"{h}시간"
