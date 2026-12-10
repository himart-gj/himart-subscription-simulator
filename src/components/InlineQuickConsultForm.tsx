import { useMemo, useRef, useState } from 'react'
import {
  Check,
  CheckCircle2,
  ChevronDown,
  Lock,
  MessageSquare,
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

interface InlineQuickConsultFormProps {
  selectedCart: CartItem[]
  products: ProductItem[]
  policy: PolicyConfig
  lifeCareOverride?: LifeCareUnits | null
  cardEnabledOverride?: boolean
  attribution?: MarketingAttribution
  onRemoveSelectedItem: (productId: string, term: SubscriptionTerm) => void
  onClearSelectedItems: () => void
  onScrollToProducts: () => void
}

const QUICK_INTEREST_CHIPS = [
  '초기목돈 0원 대형가전',
  '무실적 구독료 절감(2편)',
  '120개월 원금 100% 환급(3편)',
  '냉장·김치냉장고',
  '세탁·건조기',
  '로봇·무선청소기',
  'TV·에어컨',
  '입주·신혼 패키지',
] as const

export function InlineQuickConsultForm({
  selectedCart,
  products,
  policy,
  lifeCareOverride = null,
  cardEnabledOverride = false,
  attribution,
  onRemoveSelectedItem,
  onClearSelectedItems,
  onScrollToProducts,
}: InlineQuickConsultFormProps) {
  const [interestTags, setInterestTags] = useState<string[]>(['120개월 원금 100% 환급(3편)'])
  const [channel] = useState<ConsultChannel>('카톡·문자')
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

  const fireInitiateOnce = () => {
    if (trackedEngageRef.current) return
    trackedEngageRef.current = true
    trackInitiateConsult({
      source: '프로필링크 3항목 간편예약폼',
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
      lifeCareParts.length > 0
        ? `${lifeCareParts.join(' + ')} (총 ${simResult.totalLifeCareUnits}구좌 / 매월 현금지원 ${formatKRW(simResult.lifeCareMonthlyCashback)} / 120개월 만기환급 ${formatKRW(simResult.lifeCareMaturityRefundTotal)})`
        : '단품 기본 구독 (0구좌)'

    const cardStatusText = cardEnabledOverride
      ? `제휴카드 캐시백(전월 실적 조건 충족 시) 월 -${formatKRW(simResult.cardMonthlyCashback)} 반영`
      : '카드 실적 조건 없는 순수 결합 기준 조회'

    const phaseASummary = hasSelectedModels
      ? `${simResult.phaseA.label}: 기본 월 ${formatKRW(simResult.phaseA.grossSubscription)} / 무실적 결합 체감 월 ${formatKRW(simResult.phaseA.afterLifeCareEffective)}`
      : '상담 시 고객 맞춤 체감가·만기환급 비교표 발송 희망'

    const phaseBSummary =
      hasSelectedModels && simResult.phaseB
        ? `${simResult.phaseB.label}: 무실적 결합 체감 월 ${formatKRW(simResult.phaseB.afterLifeCareEffective)}`
        : null

    const attrTag = attribution ? formatAttributionTag(attribution) : ''
    const metaTags = [
      '[화면: 인스타프로필 3부작 간편예약]',
      `[관심선택: ${interestTags.join(', ')}]`,
      attrTag ? `[유입: ${attrTag}]` : '',
    ]
      .filter(Boolean)
      .join(' ')

    const enrichedMemo = [metaTags, memo.trim()].filter(Boolean).join(' ')

    const payload: ConsultationPayload = {
      customerName: cleanName,
      customerPhone: phone,
      consultChannel: channel,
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
        maturityRefundTotal: simResult.lifeCareMaturityRefundTotal,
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
          consultChannel: channel,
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
      <div className="px-4 sm:px-6 py-4 bg-ink text-on-ink flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <MessageSquare size={18} aria-hidden="true" className="text-accent-soft shrink-0" />
          <h3
            id="quick-reserve-heading"
            className="text-base sm:text-lg font-bold tracking-tight text-on-ink"
          >
            15초 간편 상담 예약 (매장 전담 매니저 직결)
          </h3>
        </div>
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-on-ink/12 text-[11px] font-semibold text-on-ink whitespace-nowrap">
          <ShieldCheck size={13} aria-hidden="true" />
          <span>가입 강요 전화 없음</span>
        </span>
      </div>

      <div className="p-4 sm:p-6">
        {completed ? (
          <div className="py-5 text-center space-y-4">
            <div className="w-12 h-12 rounded-xl bg-positive-soft border border-positive-rule text-positive flex items-center justify-center mx-auto">
              <CheckCircle2 size={24} aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h4 className="text-lg font-bold text-ink">
                {completed.isDuplicateNotice
                  ? '이미 상담 예약이 안전하게 접수되어 있습니다'
                  : '맞춤 구독 · 만기환급 상담 예약이 접수되었습니다'}
              </h4>
              <p className="text-sm text-ink-2">
                {completed.isDuplicateNotice ? (
                  '롯데하이마트 경기광주점 전담 매니저가 확인 후 문자·카톡으로 먼저 안내해 드립니다.'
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

            <div className="max-w-md mx-auto rounded-xl bg-field border border-rule p-4 text-left text-xs text-ink-2 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <strong className="font-bold text-ink">{STORE_INFO.name}</strong>
                <span className="text-[11px] font-semibold text-positive whitespace-nowrap">
                  구독 상담 DB 실시간 연동 완료
                </span>
              </div>
              <p className="leading-relaxed">
                선택하신 품목과 구좌 기준 월 체감 부담금, 120개월 만기 원금 환급 비교표를 문자·카톡으로 깔끔하게 정리해 보내드립니다.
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
              다른 품목 추가 예약하기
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

            {/* ITEM 1 of 3: One-Tap Interest & Calculator Selection */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs sm:text-[13px] font-bold text-ink">
                  1. 관심 품목 · 혜택 터치 선택 (복수 선택 가능)
                </span>
                {hasSelectedModels && (
                  <button
                    type="button"
                    onClick={onClearSelectedItems}
                    className="text-[11px] font-semibold text-muted hover:text-ink underline underline-offset-2 cursor-pointer whitespace-nowrap"
                  >
                    담은 모델 초기화
                  </button>
                )}
              </div>

              {hasSelectedModels && (
                <div className="rounded-xl bg-field border border-rule-strong p-3 space-y-2.5 tabular-nums">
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
                      <span>위 계산기에서 모델 변경</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 rounded-lg bg-surface border border-rule px-3 py-2.5 text-xs">
                    <div>
                      <span className="block text-[10.5px] text-muted">기본 구독료</span>
                      <strong className="font-bold text-ink">
                        월 {simResult.phaseA.grossSubscription.toLocaleString('ko-KR')}원
                      </strong>
                    </div>
                    <div>
                      <span className="block text-[10.5px] text-accent font-semibold">
                        무실적 결합 체감가
                      </span>
                      <strong className="font-extrabold text-accent">
                        월 {simResult.phaseA.afterLifeCareEffective.toLocaleString('ko-KR')}원
                      </strong>
                    </div>
                    <div className="col-span-2 sm:col-span-1 pt-1.5 sm:pt-0 border-t sm:border-t-0 border-rule">
                      <span className="block text-[10.5px] text-positive font-semibold">
                        120개월 만기 원금환급
                      </span>
                      <strong className="font-extrabold text-positive">
                        {simResult.lifeCareMaturityRefundTotal.toLocaleString('ko-KR')}원
                      </strong>
                    </div>
                  </div>
                </div>
              )}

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

            {/* ITEMS 2 & 3 of 3: Minimal Name + Phone Row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="inline-consult-name"
                  className="block text-xs sm:text-[13px] font-bold text-ink mb-1.5"
                >
                  2. 성함 <span className="text-accent">*</span>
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
                  className="block text-xs sm:text-[13px] font-bold text-ink mb-1.5"
                >
                  3. 휴대폰 번호 <span className="text-accent">*</span>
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

            {/* Optional Collapsed Single Memo Drawer (keeps form ultra-clean 3 fields while preserving memo field) */}
            <div className="rounded-xl bg-field/70 border border-rule">
              <button
                type="button"
                aria-expanded={showOptional}
                onClick={() => setShowOptional((v) => !v)}
                className="w-full px-3.5 py-2 flex items-center justify-between gap-2 text-xs font-semibold text-muted hover:text-ink cursor-pointer"
              >
                <span>요청사항이나 희망 방문일이 있다면 남겨주세요 (선택)</span>
                <ChevronDown
                  size={15}
                  aria-hidden="true"
                  className={`text-muted transition-transform ${showOptional ? 'rotate-180' : ''}`}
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
                    placeholder="예: 주말 오후 방문 희망, 신혼 가전 3종 비교 희망"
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
                  <strong className="font-bold text-ink">[필수]</strong> 상담 예약을 위한 개인정보 수집 및 가전구독·선불식 할부거래 결합 약관 안내 확인에 동의합니다.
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
                className={`w-full min-h-13 px-4 py-3 rounded-xl text-accent-ink text-[14px] sm:text-base font-extrabold leading-snug break-keep transition-colors cursor-pointer ${
                  submitting ? 'bg-accent/70' : 'bg-accent hover:bg-accent-hover'
                }`}
              >
                {submitting
                  ? '매장 상담 시스템으로 안전하게 접수 중입니다'
                  : '내 맞춤 체감가 · 만기환급 비교표 간편 예약하기'}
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
