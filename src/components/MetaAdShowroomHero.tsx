import { useMemo, useState } from 'react'
import {
  ArrowDown,
  Calculator,
  Check,
  ChevronDown,
  CreditCard,
  Landmark,
  Plus,
  ShieldCheck,
  Sparkles,
  Wallet,
} from 'lucide-react'
import type {
  CartItem,
  LifeCareUnits,
  PolicyConfig,
  ProductItem,
  SubscriptionTerm,
} from '../types/domain'
import {
  calculateBenefitSimulation,
  recommendZeroCostLifeCare,
} from '../utils/calculator'
import { type MarketingAttribution, trackViewContent } from '../utils/marketingTracker'
import { InlineQuickConsultForm } from './InlineQuickConsultForm'
import { ProductThumbnail } from './ProductThumbnail'
import { SpringNumber } from './SpringNumber'

interface MetaAdShowroomHeroProps {
  products: ProductItem[]
  policy: PolicyConfig
  selectedCart: CartItem[]
  attribution?: MarketingAttribution
  onToggleSelectProduct: (productId: string, term: SubscriptionTerm) => void
  onConsultProduct: (productId: string, term: SubscriptionTerm) => void
  onSelectPresetCart?: (items: CartItem[]) => void
  onRemoveSelectedItem: (productId: string, term: SubscriptionTerm) => void
  onClearSelectedItems: () => void
  onOpenProductDetail: (product: ProductItem) => void
  onScrollToForm: () => void
}

type QuickUnitPresetKey = 'auto' | 'none' | 'one_108' | 'two_108'

const UNIT_PRESET_OPTIONS: Array<{
  key: QuickUnitPresetKey
  label: string
  sub: string
}> = [
  { key: 'auto', label: '자동 최적 맞춤', sub: '품목별 추천 구좌' },
  { key: 'one_108', label: '1구좌 결합', sub: '만기 540만 환급' },
  { key: 'two_108', label: '2구좌 최대혜택', sub: '만기 1,080만 환급' },
  { key: 'none', label: '단품 기본구독', sub: '결합 미적용' },
]

const SHOWROOM_FILTERS = [
  { id: 'all', label: '릴스 대표 모델' },
  { id: '청소', label: '로봇·무선청소기' },
  { id: '냉장', label: '냉장·김치냉장고' },
  { id: '세탁', label: '세탁·건조·의류케어' },
  { id: '에어컨', label: 'TV·에어컨' },
  { id: '주방', label: '밥솥·주방가전' },
] as const

const CURATED_REPRESENTATIVE_IDS = [
  'prod-off-s10maxvultra-wh', // 로보락 S10 MaxV Ultra
  'prod-rm70f63r2xj', // 삼성 비스포크 AI 키친핏 4도어 냉장고
  'prod-wd80h25bhy', // 삼성 비스포크 AI 콤보 세탁건조기
  'prod-oled65b6xna-akrg', // LG 올레드 AI 65형 TV
  'prod-cvc-dffem2530nw', // 무선청소기
  'prod-crp-lhtr1020fgw', // 쿠쿠 마스터셰프 10인용 IH 밥솥
] as const

const QUICK_FAQS = [
  {
    id: 'faq-safe',
    question: 'Hi구독 플러스 납입금은 법적으로 어떻게 안전하게 보호되나요?',
    answer:
      '은행 예·적금이 아닌 웅진프리드라이프 선불식 할부거래 결합상품으로, 할부거래법에 따라 선수금의 50%가 제1금융권 8개 은행(우리·신한·하나·KB국민 등) 지급보증 계약으로 안전하게 보전됩니다.',
  },
  {
    id: 'faq-refund',
    question: '120개월 만기 원금 100% 환급 조건은 정확히 어떻게 되나요?',
    answer:
      '1~90회 정상 납입 기간 동안 매월 가전 현금 지원금을 통장으로 받으시고, 이후 91~120회(30개월)는 추가 납입 0원으로 거치합니다. 상조나 전환 서비스를 이용하지 않고 120개월 만기 완료 후 해약을 신청하시면 납입원금 100%(1구좌 360만~540만 원, 2구좌 최대 1,080만 원)를 전액 돌려받습니다.',
  },
  {
    id: 'faq-call',
    question: '예약을 남기면 부담스러운 가입 권유 전화가 오나요?',
    answer:
      '전혀 아닙니다. 성함과 연락처, 관심 품목만 남겨주시면 롯데하이마트 경기광주점 전담 매니저가 고객님 조건에 맞춘 체감가·환급 비교표를 문자·카톡으로 먼저 보내드리며, 천천히 검토하신 뒤 원하실 때만 상담을 진행하시면 됩니다.',
  },
] as const

export function MetaAdShowroomHero({
  products,
  policy,
  selectedCart,
  attribution,
  onToggleSelectProduct,
  onConsultProduct,
  onSelectPresetCart,
  onRemoveSelectedItem,
  onClearSelectedItems,
  onOpenProductDetail,
  onScrollToForm,
}: MetaAdShowroomHeroProps) {
  const [unitPreset, setUnitPreset] = useState<QuickUnitPresetKey>('two_108')
  const [includeAffiliateCard, setIncludeAffiliateCard] = useState<boolean>(false)
  const [activeFilter, setActiveFilter] = useState<string>('all')
  const [showAll, setShowAll] = useState<boolean>(false)
  const [openFaqId, setOpenFaqId] = useState<string | null>('faq-safe')

  const eligibleProducts = useMemo(
    () =>
      products.filter(
        (p) => p.visible && ((p.monthly60 ?? 0) > 0 || (p.monthly36 ?? 0) > 0),
      ),
    [products],
  )

  const curatedTopSix = useMemo(() => {
    const picked: ProductItem[] = []
    const usedIds = new Set<string>()
    for (const targetId of CURATED_REPRESENTATIVE_IDS) {
      const found = eligibleProducts.find((p) => p.id === targetId)
      if (found) {
        picked.push(found)
        usedIds.add(found.id)
      }
    }
    for (const p of eligibleProducts) {
      if (picked.length >= 6) break
      if (!usedIds.has(p.id)) {
        picked.push(p)
        usedIds.add(p.id)
      }
    }
    return picked
  }, [eligibleProducts])

  // Ensure live mini-calculator always has an immediate default item to calculate even before user taps
  const effectiveCalculatorCart: CartItem[] = useMemo(() => {
    if (selectedCart.length > 0) return selectedCart
    const fallback = curatedTopSix[0] ?? eligibleProducts[0]
    if (!fallback) return []
    const term: SubscriptionTerm =
      fallback.monthly36 !== null && fallback.monthly36 > 0 ? 36 : 60
    return [{ productId: fallback.id, term, quantity: 1 }]
  }, [selectedCart, curatedTopSix, eligibleProducts])

  const resolvedLifeCareUnits: LifeCareUnits = useMemo(() => {
    if (unitPreset === 'none') return { q40: 0, q50: 0, q60: 0 }
    if (unitPreset === 'one_108') return { q40: 0, q50: 0, q60: 1 }
    if (unitPreset === 'two_108') return { q40: 0, q50: 0, q60: 2 }
    const rec = recommendZeroCostLifeCare({
      cart: effectiveCalculatorCart,
      products: eligibleProducts,
      policy,
    })
    return rec.q40 + rec.q50 + rec.q60 > 0 ? rec : { q40: 0, q50: 0, q60: 1 }
  }, [unitPreset, effectiveCalculatorCart, eligibleProducts, policy])

  const liveSim = useMemo(
    () =>
      calculateBenefitSimulation({
        cart: effectiveCalculatorCart,
        products: eligibleProducts,
        lifeCare: resolvedLifeCareUnits,
        cardEnabled: includeAffiliateCard,
        coverShortfallWithLivingSpend: true,
        policy,
      }),
    [
      effectiveCalculatorCart,
      eligibleProducts,
      resolvedLifeCareUnits,
      includeAffiliateCard,
      policy,
    ],
  )

  const filtered = useMemo(() => {
    if (activeFilter === 'all') return eligibleProducts
    return eligibleProducts.filter((p) => {
      const hay = `${p.category} ${p.name}`
      if (activeFilter === '냉장') {
        return hay.includes('냉장') || hay.includes('냉동') || hay.includes('김치')
      }
      if (activeFilter === '세탁') {
        return hay.includes('세탁') || hay.includes('건조') || hay.includes('의류')
      }
      if (activeFilter === '에어컨') {
        return hay.includes('에어컨') || hay.includes('TV') || hay.includes('올레드')
      }
      if (activeFilter === '청소') return hay.includes('청소')
      if (activeFilter === '주방') {
        return hay.includes('정수기') || hay.includes('주방') || hay.includes('밥솥')
      }
      return hay.includes(activeFilter)
    })
  }, [eligibleProducts, activeFilter])

  const displayed =
    activeFilter === 'all' && !showAll ? curatedTopSix : showAll ? filtered : filtered.slice(0, 12)

  const selectedIdSet = useMemo(
    () => new Set(effectiveCalculatorCart.map((c) => c.productId)),
    [effectiveCalculatorCart],
  )

  const scrollToCalculator = () => {
    const el = document.getElementById('mini-benefit-calculator')
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }

  const applyEpisodeScenario = (ep: 1 | 2 | 3) => {
    if (ep === 1) {
      const fridge = eligibleProducts.find((p) => p.id === 'prod-rm70f63r2xj') ?? curatedTopSix[1]
      if (fridge && onSelectPresetCart) {
        onSelectPresetCart([{ productId: fridge.id, term: 60, quantity: 1 }])
      }
      setUnitPreset('none')
      setIncludeAffiliateCard(false)
    } else if (ep === 2) {
      const robo = eligibleProducts.find((p) => p.id === 'prod-off-s10maxvultra-wh') ?? curatedTopSix[0]
      if (robo && onSelectPresetCart) {
        onSelectPresetCart([{ productId: robo.id, term: 36, quantity: 1 }])
      }
      setUnitPreset('two_108')
      setIncludeAffiliateCard(false)
    } else {
      const items: CartItem[] = []
      const fridge = eligibleProducts.find((p) => p.id === 'prod-rm70f63r2xj')
      const tv = eligibleProducts.find((p) => p.id === 'prod-oled65b6xna-akrg')
      if (fridge) items.push({ productId: fridge.id, term: 60, quantity: 1 })
      if (tv) items.push({ productId: tv.id, term: 60, quantity: 1 })
      if (items.length > 0 && onSelectPresetCart) {
        onSelectPresetCart(items)
      }
      setUnitPreset('two_108')
      setIncludeAffiliateCard(false)
    }
    scrollToCalculator()
  }

  const displayedEffectiveMonthly = includeAffiliateCard
    ? liveSim.phaseA.effectiveMonthlyPay
    : liveSim.phaseA.afterLifeCareEffective

  const displayedSurplusMonthly = includeAffiliateCard
    ? liveSim.phaseA.monthlySurplusCash
    : liveSim.phaseA.afterLifeCareSurplus

  return (
    <div className="space-y-7 sm:space-y-9">
      {/* SECTION 1: High-Trust Hero + 3-Episode Reels Core Summary */}
      <section
        aria-label="롯데하이마트 경기광주점 가전구독 3부작 핵심 요약"
        className="rounded-2xl bg-surface border border-rule-strong p-4 min-[380px]:p-5 sm:p-7 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-accent-soft border border-accent-rule text-[11px] font-extrabold text-accent">
            <span>롯데하이마트 경기광주점 공식 설계관</span>
          </span>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-positive-soft border border-positive-rule text-[11px] font-bold text-positive">
            <Landmark size={12} aria-hidden="true" />
            <span>제1금융권 8개 은행 선수금 50% 지급보증</span>
          </span>
        </div>

        <div className="space-y-2.5">
          <h2 className="text-[22px] min-[375px]:text-[25px] sm:text-[32px] font-extrabold text-ink tracking-[-0.03em] leading-[1.24] break-keep">
            통장 현금 목돈은 그대로 지키고, 새 가전 쓰면서 만기 목돈까지 마련하세요
          </h2>
          <p className="text-sm sm:text-[15px] text-ink-2 leading-relaxed break-keep">
            릴스 1~3편에서 보신 초기 목돈 0원 올케어부터 카드 실적 조건 없는 월 현금지원, 120개월 만기 원금 100% 환급까지 아래 계산기에서 직접 비교하고 15초 만에 예약하실 수 있습니다.
          </p>
        </div>

        {/* 3-Episode Interactive Summary Cards */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          <button
            type="button"
            onClick={() => applyEpisodeScenario(1)}
            className="text-left rounded-xl bg-field hover:bg-field-hover border border-rule-strong p-4 flex flex-col justify-between gap-3 transition-colors cursor-pointer"
          >
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="px-2 py-0.5 rounded bg-ink text-on-ink text-[11px] font-bold">
                  1편 핵심
                </span>
                <Sparkles size={15} aria-hidden="true" className="text-accent shrink-0" />
              </div>
              <h3 className="text-[15px] sm:text-base font-extrabold text-ink break-keep">
                초기 목돈 0원 + 5년 무상 올케어
              </h3>
              <p className="text-xs text-ink-2 leading-relaxed break-keep">
                천만 원대 일시불 현금 지출 없이 월 구독으로 시작하고, 총 5년 무상 A/S 연장보증과 전문가 완전분해 세척까지 기본으로 챙겨 드립니다.
              </p>
            </div>
            <span className="text-[11px] font-bold text-accent underline underline-offset-2">
              1편 올케어 예시 계산해보기
            </span>
          </button>

          <button
            type="button"
            onClick={() => applyEpisodeScenario(2)}
            className="text-left rounded-xl bg-field hover:bg-field-hover border border-rule-strong p-4 flex flex-col justify-between gap-3 transition-colors cursor-pointer"
          >
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="px-2 py-0.5 rounded bg-accent text-accent-ink text-[11px] font-bold">
                  2편 핵심
                </span>
                <CreditCard size={15} aria-hidden="true" className="text-accent shrink-0" />
              </div>
              <h3 className="text-[15px] sm:text-base font-extrabold text-ink break-keep">
                카드 실적 없이 월 최대 6만 원 지원
              </h3>
              <p className="text-xs text-ink-2 leading-relaxed break-keep">
                전월 카드 실적 30만 원 압박 없이 Hi구독 플러스를 1~2구좌 묶으면 매월 2만~최대 6만 원씩 고객님 통장으로 현금 지원금이 입금됩니다.
              </p>
            </div>
            <span className="text-[11px] font-bold text-accent underline underline-offset-2">
              2편 로보락 체감가 계산해보기
            </span>
          </button>

          <button
            type="button"
            onClick={() => applyEpisodeScenario(3)}
            className="text-left rounded-xl bg-field hover:bg-field-hover border border-rule-strong p-4 flex flex-col justify-between gap-3 transition-colors cursor-pointer"
          >
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="px-2 py-0.5 rounded bg-positive text-on-ink text-[11px] font-bold">
                  3편 핵심
                </span>
                <Wallet size={15} aria-hidden="true" className="text-positive shrink-0" />
              </div>
              <h3 className="text-[15px] sm:text-base font-extrabold text-ink break-keep">
                120개월 만기 원금 100% 환급
              </h3>
              <p className="text-xs text-ink-2 leading-relaxed break-keep">
                1~90회 납입 후 30개월은 0원으로 편하게 거치하고, 상조 미이용 만기 해약 시 납입원금 100%(2구좌 최대 1,080만 원)를 그대로 돌려받습니다.
              </p>
            </div>
            <span className="text-[11px] font-bold text-positive underline underline-offset-2">
              3편 1,080만 원 환급 계산해보기
            </span>
          </button>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={onScrollToForm}
            className="h-12 sm:h-13 px-5 sm:px-6 rounded-xl bg-accent hover:bg-accent-hover text-accent-ink text-sm sm:text-[15px] font-extrabold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
          >
            <span>15초 간편 상담 예약 바로가기</span>
            <ArrowDown size={16} aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={scrollToCalculator}
            className="h-11 sm:h-13 px-4 rounded-xl bg-surface hover:bg-field border border-rule-strong text-xs sm:text-sm font-bold text-ink-2 hover:text-ink inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Calculator size={15} aria-hidden="true" />
            <span>원터치 체감가·환급액 계산해보기</span>
          </button>
        </div>
      </section>

      {/* SECTION 2: One-Tap Effective Price & Maturity Refund Mini Calculator */}
      <section
        id="mini-benefit-calculator"
        aria-labelledby="mini-calc-heading"
        className="scroll-mt-18 rounded-2xl bg-surface border-2 border-ink p-4 min-[380px]:p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-rule">
          <div className="flex items-center gap-2">
            <Calculator size={18} aria-hidden="true" className="text-accent shrink-0" />
            <h3
              id="mini-calc-heading"
              className="text-[17px] sm:text-xl font-extrabold text-ink tracking-tight"
            >
              원터치 월 체감가 · 만기환급 미니 계산기
            </h3>
          </div>
          <span className="text-[11px] font-semibold text-muted">
            품목과 구좌를 누르면 실시간으로 계산됩니다
          </span>
        </div>

        {/* Step A: LifeCare Unit Preset Selector */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs sm:text-[13px] font-bold text-ink">
              결합 구좌 선택 (Hi구독 플러스 108 기준)
            </span>
            <button
              type="button"
              aria-pressed={includeAffiliateCard}
              onClick={() => setIncludeAffiliateCard((v) => !v)}
              className={`h-8 px-3 rounded-full border text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                includeAffiliateCard
                  ? 'bg-ink border-ink text-on-ink'
                  : 'bg-field hover:bg-field-hover border-rule-strong text-ink-2'
              }`}
            >
              {includeAffiliateCard && <Check size={12} strokeWidth={2.6} aria-hidden="true" />}
              <span>제휴카드 캐시백(전월 실적 조건 충족 시) -18,000원 추가</span>
            </button>
          </div>

          <div
            role="group"
            aria-label="Hi구독 플러스 구좌 선택"
            className="grid grid-cols-2 sm:grid-cols-4 gap-2"
          >
            {UNIT_PRESET_OPTIONS.map((opt) => {
              const active = unitPreset === opt.key
              return (
                <button
                  key={opt.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setUnitPreset(opt.key)}
                  className={`rounded-xl border px-3 py-2.5 text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-ink border-ink text-on-ink'
                      : 'bg-field hover:bg-field-hover border-rule text-ink'
                  }`}
                >
                  <strong className="block text-xs sm:text-[13px] font-extrabold">
                    {opt.label}
                  </strong>
                  <span
                    className={`block text-[11px] mt-0.5 ${
                      active ? 'text-accent-soft' : 'text-muted'
                    }`}
                  >
                    {opt.sub}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Live Spring-Animated Receipt Banner */}
        <div className="rounded-2xl bg-ink text-on-ink p-4 sm:p-5 space-y-4 tabular-nums">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-on-ink/15">
            <div className="text-xs text-on-ink/80">
              선택 가전:{' '}
              <strong className="font-bold text-on-ink">
                {liveSim.lines.map((l) => `${l.product.brand} ${l.product.name}`).join(', ')}
              </strong>
              {selectedCart.length === 0 && (
                <span className="ml-1.5 text-[11px] text-accent-soft">(대표 예시 · 아래에서 변경 가능)</span>
              )}
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-on-ink/14 text-[11px] font-bold text-on-ink whitespace-nowrap">
              {liveSim.durationMonths || 36}개월 구독 기준
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 items-center">
            <div className="rounded-xl bg-on-ink/8 px-3.5 py-3 space-y-1">
              <span className="block text-[11px] text-on-ink/75">
                일반 기본 구독료 ({liveSim.totalQuantity}대)
              </span>
              <div className="text-lg sm:text-xl font-bold text-on-ink">
                월 <SpringNumber value={liveSim.phaseA.grossSubscription} suffix="원" />
              </div>
              <span className="block text-[11px] text-accent-soft">
                매월 현금지원 -{liveSim.lifeCareMonthlyCashback.toLocaleString('ko-KR')}원
                {includeAffiliateCard && liveSim.cardMonthlyCashback > 0
                  ? ` / 카드 -${liveSim.cardMonthlyCashback.toLocaleString('ko-KR')}원`
                  : ' (카드 실적 불필요)'}
              </span>
            </div>

            <div className="rounded-xl bg-surface text-ink px-3.5 py-3 space-y-1 border-2 border-accent">
              <span className="block text-[11px] font-extrabold text-accent">
                {includeAffiliateCard ? '결합 + 제휴카드 반영 월 체감가' : '카드 실적 없이 월 체감 부담'}
              </span>
              <div className="text-2xl sm:text-[26px] font-black text-accent tracking-tight">
                월 <SpringNumber value={displayedEffectiveMonthly} suffix="원" />
              </div>
              <span className="block text-[11px] font-semibold text-ink-2">
                {displayedSurplusMonthly > 0
                  ? `구독료 0원 + 매월 ${displayedSurplusMonthly.toLocaleString('ko-KR')}원 초과 입금`
                  : '초기 구매 목돈 지출 0원'}
              </span>
            </div>

            <div className="rounded-xl bg-positive-soft text-ink px-3.5 py-3 space-y-1 border border-positive-rule">
              <span className="block text-[11px] font-extrabold text-positive">
                120개월 만기 시 돌려받는 원금
              </span>
              <div className="text-xl sm:text-2xl font-black text-positive tracking-tight">
                <SpringNumber value={liveSim.lifeCareMaturityRefundTotal} suffix="원" />
              </div>
              <span className="block text-[11px] text-ink-2">
                {liveSim.totalLifeCareUnits > 0
                  ? `${liveSim.totalLifeCareUnits}구좌 (90회 납입·30개월 0원 거치·상조 미이용 해약 시 100%)`
                  : '구좌 결합 선택 시 만기 원금 100% 환급'}
              </span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-1">
            <p className="text-[11px] text-on-ink/75 leading-snug break-keep">
              별도 납입되는 Hi구독 플러스 월 부금({liveSim.lifeCareMonthlyDues.toLocaleString('ko-KR')}원/월, 1~90회)은 120개월 만기 상조 미이용 해약 시 전액 원금으로 환급됩니다.
            </p>
            <button
              type="button"
              onClick={() => {
                if (selectedCart.length === 0 && effectiveCalculatorCart.length > 0 && onSelectPresetCart) {
                  onSelectPresetCart(effectiveCalculatorCart)
                }
                onScrollToForm()
              }}
              className="h-11 px-4 rounded-xl bg-accent hover:bg-accent-hover text-accent-ink text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
            >
              <span>이 설계 그대로 간편 예약하기</span>
              <ArrowDown size={14} aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Step B: Popular Appliances Touch Selector Grid */}
        <div id="meta-best-grid" className="space-y-3 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs sm:text-sm font-extrabold text-ink">
              가전 모델 터치해서 계산기에 담아보기 (여러 대 합산 가능)
            </span>
            {selectedCart.length > 0 && (
              <button
                type="button"
                onClick={onClearSelectedItems}
                className="text-xs font-semibold text-muted hover:text-ink underline underline-offset-2 cursor-pointer"
              >
                선택 초기화 ({selectedCart.length}대)
              </button>
            )}
          </div>

          <div
            role="group"
            aria-label="가전 종류 필터"
            className="-mx-3 px-3 pr-6 sm:mx-0 sm:px-0 flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5"
          >
            {SHOWROOM_FILTERS.map((f) => {
              const active = activeFilter === f.id
              return (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setActiveFilter(f.id)}
                  className={`h-8.5 px-3 rounded-full text-xs font-bold whitespace-nowrap transition-colors cursor-pointer border ${
                    active
                      ? 'bg-ink border-ink text-on-ink'
                      : 'bg-field border-rule text-ink-2 hover:border-rule-strong'
                  }`}
                >
                  {f.label}
                </button>
              )
            })}
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-3 gap-2 min-[380px]:gap-2.5 sm:gap-3.5">
            {displayed.map((product, idx) => {
              const term: SubscriptionTerm =
                product.monthly60 !== null && product.monthly60 > 0 ? 60 : 36
              const singleCart = [{ productId: product.id, term, quantity: 1 }]
              const singleSim = calculateBenefitSimulation({
                cart: singleCart,
                products: [product],
                lifeCare: resolvedLifeCareUnits,
                cardEnabled: false,
                coverShortfallWithLivingSpend: false,
                policy,
              })
              const isExplicitlyInCart = selectedCart.some((c) => c.productId === product.id)
              const isHighlighted = selectedIdSet.has(product.id)

              return (
                <article
                  key={product.id}
                  className={`min-w-0 flex flex-col rounded-xl bg-surface border transition-colors overflow-hidden ${
                    isHighlighted
                      ? 'border-2 border-ink'
                      : 'border-rule hover:border-rule-strong'
                  }`}
                >
                  <div
                    onClick={() => onOpenProductDetail(product)}
                    className="relative cursor-pointer"
                  >
                    <ProductThumbnail
                      src={product.imageUrl}
                      alt={product.name}
                      category={product.category}
                      brand={product.brand}
                      priority={idx < 4}
                      className="aspect-[4/3] w-full border-b border-rule"
                    />
                    <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-surface/95 border border-rule text-[10px] font-bold text-ink">
                      {product.brand}
                    </span>
                    {isHighlighted && (
                      <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-ink text-on-ink text-[10px] font-bold">
                        {isExplicitlyInCart ? '담김' : '계산중'}
                      </span>
                    )}
                  </div>

                  <div className="p-2.5 sm:p-3.5 flex flex-col flex-1 gap-2 min-w-0">
                    <div className="space-y-0.5 min-w-0">
                      <h4
                        onClick={() => onOpenProductDetail(product)}
                        className="text-[12.5px] sm:text-sm font-bold text-ink leading-[1.34] line-clamp-2 min-h-[2.68em] break-keep cursor-pointer hover:underline"
                      >
                        {product.name}
                      </h4>
                      <span className="block text-[10.5px] text-muted truncate">
                        {product.careTags[1] ?? product.careTags[0] ?? '총 5년 무상 A/S 포함'}
                      </span>
                    </div>

                    <div className="mt-auto pt-2 border-t border-rule space-y-1 tabular-nums min-w-0">
                      <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-0.5">
                        <span className="text-[10.5px] text-muted">
                          {term}개월 기본 구독료
                        </span>
                        <span className="text-xs font-bold text-ink-2 line-through">
                          월 {singleSim.phaseA.grossSubscription.toLocaleString('ko-KR')}원
                        </span>
                      </div>
                      <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-0.5">
                        <span className="text-[10.5px] font-bold text-accent">
                          무실적 결합 체감가
                        </span>
                        <strong className="text-sm sm:text-base font-black text-accent">
                          월 {singleSim.phaseA.afterLifeCareEffective.toLocaleString('ko-KR')}원
                        </strong>
                      </div>
                    </div>

                    <div className="mt-0.5 grid grid-cols-[minmax(0,1fr)_minmax(0,1.12fr)] sm:grid-cols-2 gap-1 sm:gap-1.5">
                      <button
                        type="button"
                        aria-pressed={isExplicitlyInCart}
                        onClick={() => {
                          if (!isExplicitlyInCart) {
                            trackViewContent({
                              productId: product.id,
                              productName: `${product.brand} ${product.name}`,
                              category: product.category,
                              monthlyValue:
                                term === 60
                                  ? (product.monthly60 ?? 0)
                                  : (product.monthly36 ?? 0),
                            })
                          }
                          onToggleSelectProduct(product.id, term)
                        }}
                        className={`h-9 px-1.5 rounded-lg text-[11.5px] sm:text-xs font-bold inline-flex items-center justify-center gap-0.5 transition-colors cursor-pointer whitespace-nowrap border ${
                          isExplicitlyInCart
                            ? 'bg-ink border-ink text-on-ink'
                            : 'bg-field hover:bg-field-hover border-rule-strong text-ink'
                        }`}
                      >
                        {isExplicitlyInCart ? (
                          <>
                            <Check size={12} strokeWidth={2.6} aria-hidden="true" className="shrink-0" />
                            <span>담김</span>
                          </>
                        ) : (
                          <>
                            <Plus size={12} strokeWidth={2.4} aria-hidden="true" className="shrink-0" />
                            <span>담기</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          trackViewContent({
                            productId: product.id,
                            productName: `${product.brand} ${product.name}`,
                            category: product.category,
                            monthlyValue:
                              term === 60
                                ? (product.monthly60 ?? 0)
                                : (product.monthly36 ?? 0),
                          })
                          onConsultProduct(product.id, term)
                        }}
                        className="h-9 px-1.5 rounded-lg bg-accent hover:bg-accent-hover text-accent-ink text-[11.5px] sm:text-xs font-bold inline-flex items-center justify-center transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <span>바로 예약</span>
                      </button>
                    </div>
                  </div>
                </article>
              )
            })}
          </div>

          {!showAll && filtered.length > displayed.length && (
            <button
              type="button"
              onClick={() => setShowAll(true)}
              className="w-full h-11 rounded-xl bg-field hover:bg-field-hover border border-rule-strong text-xs sm:text-sm font-bold text-ink flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>전체 구독 가전 더 펼쳐보기 ({filtered.length}개)</span>
              <ChevronDown size={15} aria-hidden="true" />
            </button>
          )}
        </div>
      </section>

      {/* SECTION 3: 3-Field Frictionless Reservation Form */}
      <InlineQuickConsultForm
        selectedCart={selectedCart}
        products={eligibleProducts}
        policy={policy}
        lifeCareOverride={resolvedLifeCareUnits}
        cardEnabledOverride={includeAffiliateCard}
        attribution={attribution}
        onRemoveSelectedItem={onRemoveSelectedItem}
        onClearSelectedItems={onClearSelectedItems}
        onScrollToProducts={scrollToCalculator}
      />

      {/* SECTION 4: Trust & Transparency FAQ */}
      <section
        aria-label="자주 묻는 질문"
        className="rounded-xl bg-surface border border-rule p-4 sm:p-5 space-y-4"
      >
        <div className="flex items-center gap-1.5">
          <ShieldCheck size={16} aria-hidden="true" className="text-positive" />
          <h3 className="text-sm font-bold text-ink">예약 전 가장 많이 묻는 질문</h3>
        </div>

        <div className="divide-y divide-rule border-t border-rule">
          {QUICK_FAQS.map((faq) => {
            const isOpen = openFaqId === faq.id
            return (
              <div key={faq.id} className="py-3 last:pb-0">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenFaqId(isOpen ? null : faq.id)}
                  className="w-full flex items-center justify-between gap-2 text-left text-xs sm:text-[13px] font-bold text-ink cursor-pointer"
                >
                  <span className="break-keep">{faq.question}</span>
                  <ChevronDown
                    size={15}
                    aria-hidden="true"
                    className={`shrink-0 text-muted transition-transform ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <p className="mt-2 text-xs text-ink-2 leading-relaxed break-keep">
                    {faq.answer}
                  </p>
                )}
              </div>
            )
          })}
        </div>
      </section>
    </div>
  )
}
