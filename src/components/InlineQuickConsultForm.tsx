import { useMemo, useRef, useState } from 'react'
import {
  Check,
  CheckCircle2,
  ChevronDown,
  Gift,
  Lock,
  MapPin,
  MessageSquare,
  PhoneCall,
  Plus,
  ShieldCheck,
  X,
} from 'lucide-react'
import { LEGAL_DISCLOSURES } from '../data/legalNotices'
import { STORE_INFO } from '../data/storeInfo'
import { submitConsultationWriteOnly } from '../services/apiAdapter'
import type {
  CartItem,
  ConsultChannel,
  ConsultationPayload,
  LifeCareUnits,
  PolicyConfig,
  ProductItem,
  SubscriptionTerm,
} from '../types/domain'
import {
  calculateBenefitSimulation,
  formatKRW,
  recommendZeroCostLifeCare,
} from '../utils/calculator'
import {
  type MarketingAttribution,
  formatAttributionTag,
  trackInitiateConsult,
  trackLeadConversion,
} from '../utils/marketingTracker'
import { sanitizePhoneNumber } from '../utils/sanitize'

interface CustomBillSummaryOverride {
  unitsCount: number
  gross: number
  monthlySupport: number
  monthlyDues: number
  cardDiscount: number
  effectiveMonthly: number
  surplusMonthly: number
  maturityRefund: number
}

interface InlineQuickConsultFormProps {
  selectedCart: CartItem[]
  products: ProductItem[]
  policy: PolicyConfig
  lifeCareOverride?: LifeCareUnits | null
  cardEnabledOverride?: boolean
  customBillOverride?: CustomBillSummaryOverride | null
  attribution?: MarketingAttribution
  onRemoveSelectedItem: (productId: string, term: SubscriptionTerm) => void
  onClearSelectedItems: () => void
  onScrollToProducts: () => void
}

const QUICK_INTEREST_CHIPS = [
  '초기목돈 0원 대형가전',
  '무실적 구독료 0원 맞춤',
  '120개월 원금 100% 환급',
  '냉장·김치냉장고',
  '세탁·건조기',
  '로봇·무선청소기',
  'TV·에어컨',
  '입주·신혼 풀세트',
] as const

const CONSULT_METHOD_OPTIONS: Array<{
  value: ConsultChannel
  title: string
  sub: string
  badge?: string
}> = [
  {
    value: '카톡·문자',
    title: '카톡·문자 비교표 먼저',
    sub: '통화 부담 없는 비대면 발송',
    badge: '가장 선호',
  },
  {
    value: '전화 상담',
    title: '전화로 핵심만 빠르게',
    sub: '전담 매니저 3분 요약 안내',
  },
  {
    value: '매장 방문',
    title: '매장 방문 상담 예약',
    sub: '이배재로 8 · 예약 전용 혜택',
  },
]

export function InlineQuickConsultForm({
  selectedCart,
  products,
  policy,
  lifeCareOverride = null,
  cardEnabledOverride = false,
  customBillOverride = null,
  attribution,
  onRemoveSelectedItem,
  onClearSelectedItems,
  onScrollToProducts,
}: InlineQuickConsultFormProps) {
  const [interestTags, setInterestTags] = useState<string[]>(['무실적 구독료 0원 맞춤'])
  const [consultMethod, setConsultMethod] = useState<ConsultChannel>('카톡·문자')
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [showOptional, setShowOptional] = useState(false)
  const [memo, setMemo] = useState('')
  const [honeypot, setHoneypot] = useState('')
  const [agreed, setAgreed] = useState(false)
  const [showLegalDetail, setShowLegalDetail] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<{
    name?: string
    phone?: string
    agree?: string
    form?: string
  }>({})
  const [completed, setCompleted] = useState<{
    referenceCode: string
    isDuplicateNotice?: boolean
  } | null>(null)

  const trackedEngageRef = useRef(false)

  const simResult = useMemo(() => {
    const recUnits =
      lifeCareOverride ??
      recommendZeroCostLifeCare({
        cart: selectedCart,
        products,
        policy,
      })
    return calculateBenefitSimulation({
      cart: selectedCart,
      products,
      lifeCare: recUnits,
      cardEnabled: cardEnabledOverride,
      coverShortfallWithLivingSpend: true,
      policy,
    })
  }, [selectedCart, products, policy, lifeCareOverride, cardEnabledOverride])

  const hasSelectedModels = simResult.lines.length > 0
  const hasCustomBill = Boolean(customBillOverride && customBillOverride.gross > 0)

  const fireInitiateOnce = () => {
    if (trackedEngageRef.current) return
    trackedEngageRef.current = true
    trackInitiateConsult({
      source: '고객맞춤 고지서 비교표 간편예약폼',
      productIds: simResult.lines.map((l) => l.product.id),
      undecidedModel: !hasSelectedModels,
    })
  }

  const handleToggleInterest = (tag: string) => {
    fireInitiateOnce()
    setInterestTags((prev) => {
      if (prev.includes(tag)) {
        const next = prev.filter((t) => t !== tag)
        return next.length > 0 ? next : [tag]
      }
      return [...prev, tag]
    })
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (submitting) return
    fireInitiateOnce()

    const cleanName = name.trim()
    const digits = phone.replace(/\D/g, '')
    const nextErrors: {
      name?: string
      phone?: string
      agree?: string
    } = {}

    if (cleanName.length < 2) {
      nextErrors.name = '성함을 2자 이상 입력해 주세요.'
    }
    if (digits.length < 10) {
      nextErrors.phone = '휴대폰 번호 10~11자리를 정확히 입력해 주세요.'
    }
    if (!agreed) {
      nextErrors.agree = '필수 개인정보 수집 및 약관 확인에 동의해 주세요.'
    }

    if (nextErrors.name || nextErrors.phone || nextErrors.agree) {
      setFieldErrors(nextErrors)
      return
    }

    setFieldErrors({})

    const selectedModelText = hasSelectedModels
      ? simResult.lines
          .map((l) => `${l.product.brand} ${l.product.name} (${l.term}개월 × ${l.quantity})`)
          .join(', ')
      : hasCustomBill && customBillOverride
        ? `직접 입력 구독·렌탈료 월 ${formatKRW(customBillOverride.gross)}`
        : ''

    const itemsText = [
      selectedModelText,
      interestTags.length > 0 ? `관심 태그: ${interestTags.join(', ')}` : '',
    ]
      .filter(Boolean)
      .join(' / ')

    const lifeCareParts = simResult.lifeCarePerTier
      .filter((t) => t.quantity > 0)
      .map((t) => `${t.label} ${t.quantity}구좌`)

    const lifeCareText =
      hasCustomBill && customBillOverride
        ? `구독플러스 108 ${customBillOverride.unitsCount}구좌 역산 (매월 현금지원 ${formatKRW(customBillOverride.monthlySupport)} / 120개월 만기환급 ${formatKRW(customBillOverride.maturityRefund)})`
        : lifeCareParts.length > 0
          ? `${lifeCareParts.join(' + ')} (총 ${simResult.totalLifeCareUnits}구좌 / 매월 현금지원 ${formatKRW(simResult.lifeCareMonthlyCashback)} / 120개월 만기환급 ${formatKRW(simResult.lifeCareMaturityRefundTotal)})`
          : '단품 기본 구독 (0구좌)'

    const cardStatusText = cardEnabledOverride
      ? `제휴카드 캐시백(전월 실적 조건 충족 시) 월 -${formatKRW(policy.cardMonthlyCashback)} 반영`
      : '카드 실적 조건 없는 순수 결합 기준 조회'

    const phaseASummary =
      hasCustomBill && customBillOverride
        ? `직접 입력 월 ${formatKRW(customBillOverride.gross)} -> 체감 월 ${formatKRW(customBillOverride.effectiveMonthly)}`
        : hasSelectedModels
          ? `${simResult.phaseA.label}: 기본 월 ${formatKRW(simResult.phaseA.grossSubscription)} / 무실적 결합 체감 월 ${formatKRW(simResult.phaseA.afterLifeCareEffective)}`
          : '상담 시 고객 맞춤 체감가·만기환급 비교표 발송 희망'

    const phaseBSummary =
      !hasCustomBill && hasSelectedModels && simResult.phaseB
        ? `${simResult.phaseB.label}: 무실적 결합 체감 월 ${formatKRW(simResult.phaseB.afterLifeCareEffective)}`
        : null

    const attrTag = attribution ? formatAttributionTag(attribution) : ''
    const metaTags = [
      `[안내방식: ${consultMethod}]`,
      `[관심선택: ${interestTags.join(', ')}]`,
      attrTag ? `[유입: ${attrTag}]` : '',
    ]
      .filter(Boolean)
      .join(' ')

    const enrichedMemo = [metaTags, memo.trim()].filter(Boolean).join(' ')

    const payload: ConsultationPayload = {
      customerName: cleanName,
      customerPhone: phone,
      consultChannel: consultMethod,
      memo: enrichedMemo,
      agreedLegalAndPrivacy: true,
      honeypot,
      summary: {
        mode: simResult.mode,
        itemsText,
        lifeCareText,
        cardStatusText,
        phaseASummary,
        phaseBSummary,
        maturityRefundTotal:
          hasCustomBill && customBillOverride
            ? customBillOverride.maturityRefund
            : simResult.lifeCareMaturityRefundTotal,
        submittedAt: new Date().toISOString(),
      },
    }

    try {
      setSubmitting(true)
      const res = await submitConsultationWriteOnly(payload)
      if (attribution) {
        trackLeadConversion({
          referenceCode: res.referenceCode,
          productIds: simResult.lines.map((l) => l.product.id),
          consultChannel: consultMethod,
          undecidedModel: !hasSelectedModels,
          attribution,
        })
      }
      setCompleted({
        referenceCode: res.referenceCode,
        isDuplicateNotice: false,
      })
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : '전송 중 오류가 발생했습니다. 다시 시도해 주세요.'
      if (msg.includes('이미 상담 신청이 접수')) {
        setCompleted({
          referenceCode: '접수완료',
          isDuplicateNotice: true,
        })
        return
      }
      setFieldErrors({ form: msg })
    } finally {
      setSubmitting(false)
    }
  }

  const handleResetAfterComplete = () => {
    setCompleted(null)
    setName('')
    setPhone('')
    setMemo('')
    setAgreed(false)
    setFieldErrors({})
  }

  return (
    <section
      id="quick-reserve-form"
      aria-labelledby="quick-reserve-heading"
      onFocusCapture={fireInitiateOnce}
      className="scroll-mt-18 rounded-2xl bg-surface border-2 border-ink overflow-hidden"
    >
      {/* Top VIP Ticket Header */}
      <div className="px-4 sm:px-6 py-4 bg-obsidian text-on-ink flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <MessageSquare size={18} aria-hidden="true" className="text-accent-soft shrink-0" />
          <h3
            id="quick-reserve-heading"
            className="text-base sm:text-lg font-extrabold tracking-tight text-on-ink"
          >
            내 맞춤 고지서 · 환급 비교표 신청
          </h3>
        </div>
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-obsidian-card border border-obsidian-rule text-[11px] font-bold text-on-ink whitespace-nowrap">
          <ShieldCheck size={13} aria-hidden="true" className="text-positive-bright" />
          <span>가입 강요 전화 절대 없음</span>
        </span>
      </div>

      {/* Pre-Reservation Exclusive Benefit Strip */}
      <div className="px-4 sm:px-6 py-2.5 bg-accent-soft border-b border-accent-rule flex items-center gap-2 text-xs font-bold text-accent">
        <Gift size={15} aria-hidden="true" className="shrink-0" />
        <span className="break-keep">
          온라인 사전신청 전용 · 비대면 비교표 선발송 + 매장 방문 시 예약 고객 전용 추가 혜택 적용
        </span>
      </div>

      <div className="p-4 sm:p-6">
        {completed ? (
          <div className="py-5 text-center space-y-4">
            <div className="w-12 h-12 rounded-xl bg-positive-soft border border-positive-rule text-positive flex items-center justify-center mx-auto">
              <CheckCircle2 size={24} aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h4 className="text-lg font-extrabold text-ink">
                {completed.isDuplicateNotice
                  ? '이미 비교표 신청이 안전하게 접수되어 있습니다'
                  : '내 맞춤 고지서 · 환급 비교표 신청이 접수되었습니다'}
              </h4>
              <p className="text-sm text-ink-2">
                {completed.isDuplicateNotice ? (
                  '선택하신 방식으로 롯데하이마트 경기광주점 전담 매니저가 순차 안내해 드립니다.'
                ) : (
                  <>
                    사전예약 접수번호{' '}
                    <strong className="font-mono font-bold text-ink">
                      {completed.referenceCode}
                    </strong>
                  </>
                )}
              </p>
            </div>

            <div className="max-w-md mx-auto rounded-xl bg-field border border-rule p-4 text-left text-xs text-ink-2 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <strong className="font-bold text-ink">{STORE_INFO.name}</strong>
                <span className="text-[11px] font-bold text-positive whitespace-nowrap">
                  {consultMethod} 우선 안내 접수
                </span>
              </div>
              <p className="leading-relaxed break-keep">
                조회하신 품목·구좌 기준 월 체감 부담금과 120개월 만기 원금 100% 환급 일정표를 한눈에 보기 쉽게 정리해 전달해 드립니다.
              </p>
              <p className="pt-1.5 border-t border-rule text-[11px] text-muted tabular-nums">
                {STORE_INFO.address} ({STORE_INFO.phone})
              </p>
            </div>

            <button
              type="button"
              onClick={handleResetAfterComplete}
              className="inline-flex items-center justify-center h-11 px-5 rounded-lg bg-field hover:bg-field-hover border border-rule-strong text-xs font-bold text-ink cursor-pointer whitespace-nowrap"
            >
              다른 가전 조합 추가 신청하기
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="space-y-5">
            {/* Offscreen Honeypot */}
            <div
              aria-hidden="true"
              className="absolute -left-[9999px] top-auto w-px h-px overflow-hidden opacity-0 pointer-events-none"
            >
              <label htmlFor="inline-company-website" className="sr-only">웹사이트</label>
              <input
                id="inline-company-website"
                type="text"
                name="website"
                tabIndex={-1}
                autoComplete="off"
                value={honeypot}
                onChange={(e) => setHoneypot(e.target.value)}
                className="w-px h-px p-0 border-0"
              />
            </div>

            {/* Attached Live Quote Summary */}
            {(hasSelectedModels || hasCustomBill) && (
              <div className="rounded-xl bg-field border border-rule-strong p-3 space-y-2.5 tabular-nums">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-extrabold text-ink">
                    자동 첨부된 내 고지서 내역
                  </span>
                  {hasSelectedModels && (
                    <button
                      type="button"
                      onClick={onClearSelectedItems}
                      className="text-[11px] font-semibold text-muted hover:text-ink underline underline-offset-2 cursor-pointer whitespace-nowrap"
                    >
                      담은 모델 비우기
                    </button>
                  )}
                </div>

                {hasSelectedModels ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {simResult.lines.map((line) => (
                      <span
                        key={`${line.product.id}-${line.term}`}
                        className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-lg bg-surface border border-rule text-xs font-bold text-ink"
                      >
                        <span className="truncate max-w-[190px] sm:max-w-[280px]">
                          {line.product.brand} {line.product.name}
                        </span>
                        <button
                          type="button"
                          aria-label={`${line.product.name} 선택 해제`}
                          onClick={() => onRemoveSelectedItem(line.product.id, line.term)}
                          className="w-5 h-5 rounded hover:bg-field flex items-center justify-center text-muted hover:text-accent cursor-pointer shrink-0"
                        >
                          <X size={13} aria-hidden="true" />
                        </button>
                      </span>
                    ))}
                    <button
                      type="button"
                      onClick={onScrollToProducts}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-surface hover:bg-field-hover border border-dashed border-rule-strong text-xs font-semibold text-ink-2 cursor-pointer whitespace-nowrap"
                    >
                      <Plus size={12} aria-hidden="true" />
                      <span>위에서 가전 더 담기</span>
                    </button>
                  </div>
                ) : customBillOverride ? (
                  <div className="flex items-center justify-between gap-2 rounded-lg bg-surface border border-rule px-3 py-2 text-xs">
                    <span className="font-bold text-ink">
                      직접 입력 월 구독료 {customBillOverride.gross.toLocaleString('ko-KR')}원 역산 설계
                    </span>
                    <button
                      type="button"
                      onClick={onScrollToProducts}
                      className="text-[11px] font-bold text-accent underline cursor-pointer whitespace-nowrap"
                    >
                      금액 변경
                    </button>
                  </div>
                ) : null}

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 rounded-lg bg-surface border border-rule px-3 py-2.5 text-xs">
                  <div>
                    <span className="block text-[10.5px] text-muted">기존 월 구독료</span>
                    <strong className="font-bold text-ink-2 line-through">
                      월{' '}
                      {(hasCustomBill && customBillOverride
                        ? customBillOverride.gross
                        : simResult.phaseA.grossSubscription
                      ).toLocaleString('ko-KR')}
                      원
                    </strong>
                  </div>
                  <div>
                    <span className="block text-[10.5px] text-accent font-bold">
                      체감 월 부담금
                    </span>
                    <strong className="font-black text-accent">
                      월{' '}
                      {(hasCustomBill && customBillOverride
                        ? customBillOverride.effectiveMonthly
                        : cardEnabledOverride
                          ? simResult.phaseA.effectiveMonthlyPay
                          : simResult.phaseA.afterLifeCareEffective
                      ).toLocaleString('ko-KR')}
                      원
                    </strong>
                  </div>
                  <div className="col-span-2 sm:col-span-1 pt-1.5 sm:pt-0 border-t sm:border-t-0 border-rule">
                    <span className="block text-[10.5px] text-positive font-bold">
                      120개월 만기 원금환급
                    </span>
                    <strong className="font-black text-positive">
                      {(hasCustomBill && customBillOverride
                        ? customBillOverride.maturityRefund
                        : simResult.lifeCareMaturityRefundTotal
                      ).toLocaleString('ko-KR')}
                      원
                    </strong>
                  </div>
                </div>
              </div>
            )}

            {/* ITEM 1: One-Tap Interest Chips */}
            <div className="space-y-2">
              <span className="block text-xs sm:text-[13px] font-extrabold text-ink">
                1. 관심 품목 · 혜택 터치 선택 (복수 선택 가능)
              </span>

              <div
                role="group"
                aria-label="관심 품목 및 혜택 선택"
                className="flex flex-wrap gap-1.5"
              >
                {QUICK_INTEREST_CHIPS.map((tag) => {
                  const selected = interestTags.includes(tag)
                  return (
                    <button
                      key={tag}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => handleToggleInterest(tag)}
                      className={`h-9 px-3 rounded-lg border text-xs font-bold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                        selected
                          ? 'bg-ink border-ink text-on-ink'
                          : 'bg-field hover:bg-field-hover border-rule text-ink-2'
                      }`}
                    >
                      {selected && <Check size={12} strokeWidth={2.6} aria-hidden="true" />}
                      <span>{tag}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* ITEM 2: Low-Barrier Consultation Method Choice (Zero Orphan Wrap on 390px!) */}
            <div className="space-y-2">
              <span className="block text-xs sm:text-[13px] font-extrabold text-ink">
                2. 어떻게 비교표를 받아보실까요?
              </span>

              <div
                role="group"
                aria-label="상담 및 비교표 수령 방식 선택"
                className="grid grid-cols-1 sm:grid-cols-3 gap-2"
              >
                {CONSULT_METHOD_OPTIONS.map((opt) => {
                  const active = consultMethod === opt.value
                  const Icon =
                    opt.value === '카톡·문자'
                      ? MessageSquare
                      : opt.value === '전화 상담'
                        ? PhoneCall
                        : MapPin
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        fireInitiateOnce()
                        setConsultMethod(opt.value)
                      }}
                      className={`rounded-xl border px-3.5 py-2.5 text-left flex items-center sm:items-start justify-between sm:flex-col gap-2 transition-colors cursor-pointer ${
                        active
                          ? 'bg-ink border-ink text-on-ink'
                          : 'bg-field/70 hover:bg-field border-rule text-ink'
                      }`}
                    >
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <Icon
                            size={14}
                            aria-hidden="true"
                            className={`shrink-0 ${active ? 'text-accent-soft' : 'text-accent'}`}
                          />
                          <strong className="text-xs sm:text-[13px] font-extrabold whitespace-nowrap">
                            {opt.title}
                          </strong>
                        </div>
                        <span
                          className={`block text-[11px] pl-5 sm:pl-0 whitespace-nowrap ${
                            active ? 'text-on-ink/80' : 'text-muted'
                          }`}
                        >
                          {opt.sub}
                        </span>
                      </div>

                      {opt.badge && (
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold whitespace-nowrap shrink-0 ${
                            active
                              ? 'bg-accent text-accent-ink'
                              : 'bg-accent-soft text-accent'
                          }`}
                        >
                          {opt.badge}
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* ITEM 3: Zero-Zoom 16px Name + Phone Row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="inline-consult-name"
                  className="block text-xs sm:text-[13px] font-extrabold text-ink mb-1.5"
                >
                  3. 성함 <span className="text-accent">*</span>
                </label>
                <input
                  id="inline-consult-name"
                  name="customerName"
                  type="text"
                  autoComplete="name"
                  maxLength={40}
                  value={name}
                  aria-invalid={Boolean(fieldErrors.name)}
                  onChange={(e) => {
                    setName(e.target.value)
                    if (fieldErrors.name) {
                      setFieldErrors((prev) => ({ ...prev, name: undefined }))
                    }
                  }}
                  placeholder="홍길동"
                  className={`w-full h-12 px-3.5 rounded-xl bg-surface border text-base text-ink ${
                    fieldErrors.name ? 'border-accent' : 'border-rule-strong'
                  }`}
                />
                {fieldErrors.name && (
                  <p className="mt-1 text-[11px] font-semibold text-accent">
                    {fieldErrors.name}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="inline-consult-phone"
                  className="block text-xs sm:text-[13px] font-extrabold text-ink mb-1.5"
                >
                  4. 휴대폰 번호 <span className="text-accent">*</span>
                </label>
                <input
                  id="inline-consult-phone"
                  name="customerPhone"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel"
                  maxLength={13}
                  value={phone}
                  aria-invalid={Boolean(fieldErrors.phone)}
                  onChange={(e) => {
                    setPhone(sanitizePhoneNumber(e.target.value))
                    if (fieldErrors.phone) {
                      setFieldErrors((prev) => ({ ...prev, phone: undefined }))
                    }
                  }}
                  placeholder="010-0000-0000"
                  className={`w-full h-12 px-3.5 rounded-xl bg-surface border text-base text-ink tabular-nums ${
                    fieldErrors.phone ? 'border-accent' : 'border-rule-strong'
                  }`}
                />
                {fieldErrors.phone && (
                  <p className="mt-1 text-[11px] font-semibold text-accent">
                    {fieldErrors.phone}
                  </p>
                )}
              </div>
            </div>

            {/* Optional Collapsed Single Memo Drawer */}
            <div className="rounded-xl bg-field/70 border border-rule">
              <button
                type="button"
                aria-expanded={showOptional}
                onClick={() => setShowOptional((v) => !v)}
                className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs font-semibold text-muted hover:text-ink cursor-pointer"
              >
                <span>이사·입주일이나 방문 희망시간 메모 (선택)</span>
                <ChevronDown
                  size={15}
                  aria-hidden="true"
                  className={`text-muted transition-transform shrink-0 ${showOptional ? 'rotate-180' : ''}`}
                />
              </button>

              {showOptional && (
                <div className="px-3.5 pb-3 pt-1 border-t border-rule">
                  <label htmlFor="inline-consult-memo" className="sr-only">
                    추가 요청사항
                  </label>
                  <textarea
                    id="inline-consult-memo"
                    name="memo"
                    rows={2}
                    maxLength={320}
                    value={memo}
                    onChange={(e) => setMemo(e.target.value)}
                    placeholder="예: 다음 달 입주 예정, 주말 오후 방문 상담 희망"
                    className="w-full mt-1.5 px-3.5 py-2.5 rounded-lg bg-surface border border-rule-strong text-base text-ink resize-none"
                  />
                </div>
              )}
            </div>

            {/* Compact Mandatory Consent */}
            <div
              className={`rounded-xl border p-3.5 space-y-2 transition-colors ${
                agreed
                  ? 'bg-field border-ink'
                  : fieldErrors.agree
                    ? 'bg-accent-soft/50 border-accent'
                    : 'bg-surface border-rule-strong'
              }`}
            >
              <label className="flex items-start gap-2.5 cursor-pointer select-none">
                <input
                  id="inline-consult-agree"
                  name="agreedLegalAndPrivacy"
                  type="checkbox"
                  checked={agreed}
                  onChange={(e) => {
                    setAgreed(e.target.checked)
                    if (e.target.checked && fieldErrors.agree) {
                      setFieldErrors((prev) => ({ ...prev, agree: undefined }))
                    }
                  }}
                  className="mt-0.5 h-4.5 w-4.5 rounded border-rule-strong accent-ink shrink-0 cursor-pointer"
                />
                <span className="text-xs text-ink-2 leading-relaxed">
                  <strong className="font-bold text-ink">[필수]</strong> 비교표 발송 및 상담 안내를 위한 개인정보 수집과 가전구독·선불식 할부거래 결합 약관 확인에 동의합니다.
                </span>
              </label>

              <div className="pl-7 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setShowLegalDetail((v) => !v)}
                  className="text-[11px] font-semibold text-muted hover:text-ink underline underline-offset-2 cursor-pointer whitespace-nowrap"
                >
                  {showLegalDetail ? '약관 요약 접기' : '공정위 필수 고지 전문 보기'}
                </button>
              </div>

              {fieldErrors.agree && (
                <p className="pl-7 text-[11px] font-semibold text-accent">
                  {fieldErrors.agree}
                </p>
              )}

              {showLegalDetail && (
                <div className="mt-2 max-h-40 overflow-y-auto rounded-lg bg-field border border-rule p-3 space-y-2 text-[11px] text-ink-2 leading-relaxed">
                  {LEGAL_DISCLOSURES.map((item) => (
                    <div key={item.id}>
                      <div className="font-bold text-ink">
                        {item.number}. {item.title}
                      </div>
                      {item.paragraphs.map((p, idx) => (
                        <p key={idx} className="mt-0.5">
                          {p}
                        </p>
                      ))}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {fieldErrors.form && (
              <div className="rounded-xl bg-accent-soft border border-accent-rule px-3.5 py-2.5 text-xs font-bold text-accent">
                {fieldErrors.form}
              </div>
            )}

            <div className="space-y-2">
              <button
                type="submit"
                aria-busy={submitting}
                className={`w-full min-h-13 px-4 py-3 rounded-xl text-accent-ink text-[14.5px] sm:text-base font-extrabold leading-snug break-keep transition-colors cursor-pointer whitespace-nowrap ${
                  submitting ? 'bg-accent/70' : 'bg-accent hover:bg-accent-hover'
                }`}
              >
                {submitting
                  ? '매장 전담 시스템으로 안전 접수 중'
                  : consultMethod === '카톡·문자'
                    ? '카톡·문자로 내 비교표 먼저 받기'
                    : consultMethod === '전화 상담'
                      ? '내 맞춤 체감가 빠른 전화 상담 신청'
                      : '사전예약 혜택 받고 매장 방문 예약'}
              </button>

              <p className="text-[11px] text-muted flex items-center justify-center gap-1 text-center break-keep">
                <Lock size={12} aria-hidden="true" className="shrink-0" />
                <span>입력 정보는 제3자 제공 없이 롯데하이마트 경기광주점 전담 상담용으로만 보호됩니다.</span>
              </p>
            </div>
          </form>
        )}
      </div>
    </section>
  )
}
