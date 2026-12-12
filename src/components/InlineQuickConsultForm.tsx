import { useMemo, useRef, useState } from 'react'
import {
  Check,
  CheckCircle2,
  Sparkles,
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
  '냉장·김치냉장고',
  '세탁·건조기',
  '로봇·무선청소기',
  'TV·에어컨',
  '정수기·밥솥',
  '입주·혼수 패키지',
] as const

const CONSULT_METHOD_OPTIONS: Array<{
  value: ConsultChannel
  label: string
}> = [
  { value: '카톡·문자', label: '카톡·문자 견적' },
  { value: '전화 상담', label: '전화 상담' },
  { value: '매장 방문', label: '매장 방문 예약' },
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
  const [interestTags, setInterestTags] = useState<string[]>(['냉장·김치냉장고'])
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
      source: '간편 구독 상담 예약폼',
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
      nextErrors.phone = '휴대폰 번호 10~11자리를 입력해 주세요.'
    }
    if (!agreed) {
      nextErrors.agree = '필수 개인정보 수집·이용에 동의해 주세요.'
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
      interestTags.length > 0 ? `관심 품목: ${interestTags.join(', ')}` : '',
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
          : '맞춤 구독 상담 희망 (최대 지원금 38만 원 안내)'

    const cardStatusText = cardEnabledOverride
      ? `제휴카드 캐시백(전월 실적 조건 충족 시) 월 -${formatKRW(policy.cardMonthlyCashback)} 반영`
      : '카드 실적 조건 없는 무실적 결합 기준'

    const phaseASummary =
      hasCustomBill && customBillOverride
        ? `직접 입력 월 ${formatKRW(customBillOverride.gross)} -> 체감 월 ${formatKRW(customBillOverride.effectiveMonthly)}`
        : hasSelectedModels
          ? `${simResult.phaseA.label}: 기본 월 ${formatKRW(simResult.phaseA.grossSubscription)} / 무실적 결합 체감 월 ${formatKRW(simResult.phaseA.afterLifeCareEffective)}`
          : '고객 맞춤 구독 견적 및 최대 38만 원 지원 혜택 안내 희망'

    const phaseBSummary =
      !hasCustomBill && hasSelectedModels && simResult.phaseB
        ? `${simResult.phaseB.label}: 무실적 결합 체감 월 ${formatKRW(simResult.phaseB.afterLifeCareEffective)}`
        : null

    const attrTag = attribution ? formatAttributionTag(attribution) : ''
    const metaTags = [
      `[안내방식: ${consultMethod}]`,
      `[관심품목: ${interestTags.join(', ')}]`,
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
      className="scroll-mt-18 rounded-3xl bg-surface text-ink shadow-xl shadow-obsidian/12 p-4.5 sm:p-6"
    >
      {completed ? (
        <div className="py-6 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-positive-soft text-positive flex items-center justify-center mx-auto">
            <CheckCircle2 size={24} aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h3
              id="quick-reserve-heading"
              className="text-lg font-extrabold text-ink"
            >
              {completed.isDuplicateNotice
                ? '이미 상담 신청이 접수되어 있습니다'
                : '맞춤 구독 견적 신청이 완료되었습니다'}
            </h3>
            <p className="text-sm text-ink-2">
              {completed.isDuplicateNotice ? (
                '롯데하이마트 경기광주점 전담 매니저가 순차 안내해 드립니다.'
              ) : (
                <>
                  접수번호{' '}
                  <strong className="font-mono font-bold text-ink">
                    {completed.referenceCode}
                  </strong>
                </>
              )}
            </p>
          </div>

          <div className="max-w-md mx-auto rounded-2xl bg-paper p-4 text-left text-xs text-ink-2 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <strong className="font-bold text-ink">{STORE_INFO.name}</strong>
              <span className="text-[11px] font-bold text-positive">
                {consultMethod} 안내 예정
              </span>
            </div>
            <p className="leading-relaxed break-keep">
              선택하신 품목 기준 월 체감 구독료와 최대 38만 원 사전예약 지원 혜택을 깔끔하게 정리해 안내해 드립니다.
            </p>
          </div>

          <button
            type="button"
            onClick={handleResetAfterComplete}
            className="inline-flex items-center justify-center h-11 px-5 rounded-xl bg-field hover:bg-field-hover text-xs font-bold text-ink cursor-pointer"
          >
            추가 문의 남기기
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-3 sm:space-y-4">
          {/* Clean Card Heading + High-Hook 38만원 Pre-Reservation Seal */}
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <h3
                id="quick-reserve-heading"
                className="text-[18px] sm:text-[20px] font-extrabold tracking-tight text-ink"
              >
                간편 상담 · 견적 예약
              </h3>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-accent-soft text-[11px] font-extrabold text-accent whitespace-nowrap">
                <Sparkles size={11} aria-hidden="true" />
                <span>최대 38만 원 혜택</span>
              </span>
            </div>
            <p className="text-xs sm:text-[13px] text-ink-2 break-keep">
              강요 전화 없이 선택하신 방식으로 맞춤 견적표를 먼저 보내드립니다.
            </p>
          </div>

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

          {/* Attached Model Strip (Shown ONLY when customer picked specific models below) */}
          {(hasSelectedModels || hasCustomBill) && (
            <div className="rounded-2xl bg-paper px-3.5 py-2.5 space-y-2 tabular-nums">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-ink">
                  선택한 견적 내역
                </span>
                <button
                  type="button"
                  onClick={hasSelectedModels ? onClearSelectedItems : onScrollToProducts}
                  className="text-[11px] font-semibold text-muted hover:text-ink cursor-pointer"
                >
                  {hasSelectedModels ? '비우기' : '다시 계산'}
                </button>
              </div>

              {hasSelectedModels ? (
                <div className="flex flex-wrap gap-1.5">
                  {simResult.lines.map((line) => (
                    <span
                      key={`${line.product.id}-${line.term}`}
                      className="inline-flex items-center gap-1 pl-2.5 pr-1.5 py-0.5 rounded-full bg-surface border border-rule text-xs font-semibold text-ink"
                    >
                      <span className="truncate max-w-[180px]">
                        {line.product.brand} {line.product.name}
                      </span>
                      <button
                        type="button"
                        aria-label={`${line.product.name} 해제`}
                        onClick={() => onRemoveSelectedItem(line.product.id, line.term)}
                        className="w-4.5 h-4.5 rounded-full hover:bg-field flex items-center justify-center text-muted cursor-pointer"
                      >
                        <X size={12} aria-hidden="true" />
                      </button>
                    </span>
                  ))}
                </div>
              ) : null}

              <div className="flex items-center justify-between text-xs pt-1 border-t border-rule">
                <span className="text-ink-2">예상 체감 부담금</span>
                <strong className="font-extrabold text-accent">
                  월{' '}
                  {(hasCustomBill && customBillOverride
                    ? customBillOverride.effectiveMonthly
                    : simResult.phaseA.afterLifeCareEffective
                  ).toLocaleString('ko-KR')}
                  원
                </strong>
              </div>
            </div>
          )}

          {/* 1. Clean Borderless Category Chips */}
          <div className="space-y-1.5">
            <span className="block text-xs font-bold text-ink-2">
              궁금한 품목 (복수 선택)
            </span>
            <div
              role="group"
              aria-label="궁금한 가전 품목 선택"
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
                    className={`h-8 sm:h-8.5 px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                      selected
                        ? 'bg-ink text-on-ink font-bold'
                        : 'bg-field hover:bg-field-hover text-ink-2'
                    }`}
                  >
                    {selected && <Check size={12} strokeWidth={2.6} aria-hidden="true" />}
                    <span>{tag}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* 2. Single-Row Clean Segmented Method Control */}
          <div className="space-y-1.5">
            <span className="block text-xs font-bold text-ink-2">
              안내받으실 방식
            </span>
            <div
              role="tablist"
              aria-label="상담 방식 선택"
              className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-field"
            >
              {CONSULT_METHOD_OPTIONS.map((opt) => {
                const active = consultMethod === opt.value
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      fireInitiateOnce()
                      setConsultMethod(opt.value)
                    }}
                    className={`h-8.5 sm:h-9 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-surface text-ink border border-rule font-extrabold'
                        : 'text-ink-2 hover:text-ink'
                    }`}
                  >
                    {opt.label}
                  </button>
                )
              })}
            </div>
          </div>

          {/* 3. Side-by-Side 16px Name (5 cols) + Phone (7 cols) Row */}
          <div className="grid grid-cols-12 gap-2">
            <div className="col-span-5">
              <label
                htmlFor="inline-consult-name"
                className="block text-xs font-bold text-ink-2 mb-1"
              >
                성함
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
                className={`w-full h-11 sm:h-11.5 px-3 rounded-xl bg-field focus:bg-surface border text-base text-ink placeholder:text-subtle transition-colors ${
                  fieldErrors.name ? 'border-accent' : 'border-transparent focus:border-ink'
                }`}
              />
            </div>

            <div className="col-span-7">
              <label
                htmlFor="inline-consult-phone"
                className="block text-xs font-bold text-ink-2 mb-1"
              >
                휴대폰 번호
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
                className={`w-full h-11 sm:h-11.5 px-3 rounded-xl bg-field focus:bg-surface border text-base text-ink placeholder:text-subtle tabular-nums transition-colors ${
                  fieldErrors.phone ? 'border-accent' : 'border-transparent focus:border-ink'
                }`}
              />
            </div>

            {(fieldErrors.name || fieldErrors.phone) && (
              <p className="col-span-12 text-[11px] font-semibold text-accent">
                {fieldErrors.name || fieldErrors.phone}
              </p>
            )}
          </div>

          {showOptional && (
            <div>
              <label htmlFor="inline-consult-memo" className="sr-only">
                요청 메모
              </label>
              <textarea
                id="inline-consult-memo"
                name="memo"
                rows={2}
                maxLength={320}
                value={memo}
                onChange={(e) => setMemo(e.target.value)}
                placeholder="입주 예정일이나 궁금하신 모델명을 편하게 적어주세요 (선택)"
                className="w-full px-3.5 py-2.5 rounded-xl bg-field focus:bg-surface border border-transparent focus:border-ink text-base text-ink placeholder:text-subtle resize-none"
              />
            </div>
          )}

          {/* Clean Single-Line Consent + Quiet Links */}
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <label className="flex items-center gap-2 cursor-pointer select-none min-w-0">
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
                  className="h-4 w-4 rounded border-rule-strong accent-ink shrink-0 cursor-pointer"
                />
                <span className="text-xs text-ink-2 truncate">
                  [필수] 개인정보 수집·이용 및 약관 확인 동의
                </span>
              </label>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  aria-expanded={showOptional}
                  onClick={() => setShowOptional((v) => !v)}
                  className="text-[11px] font-semibold text-muted hover:text-ink cursor-pointer whitespace-nowrap"
                >
                  {showOptional ? '메모 닫기' : '+ 메모'}
                </button>
                <button
                  type="button"
                  aria-expanded={showLegalDetail}
                  onClick={() => setShowLegalDetail((v) => !v)}
                  className="text-[11px] font-semibold text-muted hover:text-ink underline underline-offset-2 cursor-pointer whitespace-nowrap"
                >
                  {showLegalDetail ? '접기' : '내용'}
                </button>
              </div>
            </div>

            {fieldErrors.agree && (
              <p className="text-[11px] font-semibold text-accent">
                {fieldErrors.agree}
              </p>
            )}

            {showLegalDetail && (
              <div className="mt-2 max-h-36 overflow-y-auto rounded-xl bg-paper p-3 space-y-2 text-[11px] text-ink-2 leading-relaxed">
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
            <div className="rounded-xl bg-accent-soft px-3.5 py-2 text-xs font-bold text-accent">
              {fieldErrors.form}
            </div>
          )}

          {/* Single Unmistakable Primary CTA */}
          <div className="space-y-1.5">
            <button
              type="submit"
              aria-busy={submitting}
              className={`w-full h-12 sm:h-13 px-4 rounded-2xl text-accent-ink text-[15px] sm:text-base font-extrabold transition-colors cursor-pointer whitespace-nowrap ${
                submitting ? 'bg-accent/70' : 'bg-accent hover:bg-accent-hover'
              }`}
            >
              {submitting
                ? '접수 중입니다'
                : consultMethod === '카톡·문자'
                  ? '카톡·문자로 맞춤 견적 받기'
                  : consultMethod === '전화 상담'
                    ? '빠른 전화 상담 신청하기'
                    : '최대 38만 원 혜택 방문 예약하기'}
            </button>

            <p className="text-[11px] text-muted text-center break-keep">
              온라인 사전예약 시 최대 38만 원 지원금 및 방문 전용 혜택을 챙겨 드립니다.
            </p>
          </div>
        </form>
      )}
    </section>
  )
}
