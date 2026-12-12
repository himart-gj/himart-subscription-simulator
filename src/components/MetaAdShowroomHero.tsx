import { useMemo, useState } from 'react'
import {
  ArrowDown,
  Calculator,
  Check,
  ChevronDown,
  CreditCard,
  Landmark,
  Layers,
  Plus,
  Receipt,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Wallet,
  X,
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
  onOpenFullCustomizer?: () => void
}

type QuickUnitPresetKey = 'auto' | 'none' | 'one_108' | 'two_108'
type BillInputMode = 'appliances' | 'custom-bill'
type WhyStoryTab = 'care' | 'cash' | 'refund'

const UNIT_PRESET_OPTIONS: Array<{
  key: QuickUnitPresetKey
  label: string
  sub: string
}> = [
  { key: 'auto', label: '자동 맞춤', sub: '추천 구좌' },
  { key: 'one_108', label: '1구좌', sub: '540만 환급' },
  { key: 'two_108', label: '2구좌 최대', sub: '1,080만 환급' },
  { key: 'none', label: '기본구독', sub: '단품 전용' },
]

const CUSTOM_BILL_PRESETS = [30000, 60000, 90000, 120000] as const

const SHOWROOM_FILTERS = [
  { id: 'all', label: '인기 베스트 TOP 6' },
  { id: '청소', label: '로봇·무선청소기' },
  { id: '냉장', label: '냉장·김치냉장고' },
  { id: '세탁', label: '세탁·건조·의류케어' },
  { id: '에어컨', label: 'TV·에어컨' },
  { id: '주방', label: '정수기·주방·생활' },
] as const

const CURATED_REPRESENTATIVE_IDS = [
  'prod-off-s10maxvultra-wh', // 로보락 S10 MaxV Ultra
  'prod-rm70f63r2xj', // 삼성 비스포크 AI 키친핏 4도어 냉장고
  'prod-wd80h25bhy', // 삼성 비스포크 AI 콤보 세탁건조기
  'prod-oled65b6xna-akrg', // LG 올레드 AI 65형 TV
  'prod-cvc-dffem2530nw', // 무선청소기
  'prod-crp-lhtr1020fgw', // 쿠쿠 마스터셰프 10인용 IH 밥솥
] as const

const HERO_QUICK_CHIP_META: Record<string, { shortLabel: string; tag: string }> = {
  'prod-off-s10maxvultra-wh': { shortLabel: '로보락 S10 로봇', tag: '품목 1위' },
  'prod-rm70f63r2xj': { shortLabel: '비스포크 4도어', tag: '키친핏' },
  'prod-wd80h25bhy': { shortLabel: 'AI 콤보 세탁건조', tag: '일체형' },
  'prod-oled65b6xna-akrg': { shortLabel: 'LG 올레드 65형', tag: '벽걸이' },
}

const QUICK_FAQS = [
  {
    id: 'faq-safe',
    question: '납입하는 부금은 법적으로 어떻게 안전하게 보호되나요?',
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
    question: '비교표 신청을 남기면 부담스러운 가입 권유 전화가 오나요?',
    answer:
      '전혀 아닙니다. 카톡·문자 수령을 선택하시면 통화 부담 없이 고객님 조건에 맞춘 체감가·만기환급 비교표를 먼저 보내드리며, 천천히 검토하신 뒤 궁금하실 때만 편하게 문의하시면 됩니다.',
  },
] as const

function cleanShortProductName(name: string): string {
  return name.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim()
}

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
  onOpenFullCustomizer,
}: MetaAdShowroomHeroProps) {
  const [billMode, setBillMode] = useState<BillInputMode>('appliances')
  const [customMonthlyBill, setCustomMonthlyBill] = useState<number>(60000)
  const [unitPreset, setUnitPreset] = useState<QuickUnitPresetKey>('two_108')
  const [includeAffiliateCard, setIncludeAffiliateCard] = useState<boolean>(false)
  const [whyTab, setWhyTab] = useState<WhyStoryTab>('cash')
  const [activeFilter, setActiveFilter] = useState<string>('all')
  const [quickSearch, setQuickSearch] = useState<string>('')
  const [showAll, setShowAll] = useState<boolean>(false)
  const [openFaqId, setOpenFaqId] = useState<string | null>(null)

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

  const heroQuickChips = useMemo(() => curatedTopSix.slice(0, 4), [curatedTopSix])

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
    if (billMode === 'custom-bill') {
      const targetUnits = Math.min(
        4,
        Math.max(1, Math.ceil(Math.max(10000, customMonthlyBill) / policy.lifeCareCashback36.u60)),
      )
      return { q40: 0, q50: 0, q60: targetUnits }
    }
    const rec = recommendZeroCostLifeCare({
      cart: effectiveCalculatorCart,
      products: eligibleProducts,
      policy,
    })
    return rec.q40 + rec.q50 + rec.q60 > 0 ? rec : { q40: 0, q50: 0, q60: 1 }
  }, [
    unitPreset,
    billMode,
    customMonthlyBill,
    effectiveCalculatorCart,
    eligibleProducts,
    policy,
  ])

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

  const customBillSim = useMemo(() => {
    const unitsCount =
      resolvedLifeCareUnits.q40 + resolvedLifeCareUnits.q50 + resolvedLifeCareUnits.q60
    const monthlySupport =
      resolvedLifeCareUnits.q40 * policy.lifeCareCashback36.u40 +
      resolvedLifeCareUnits.q50 * policy.lifeCareCashback36.u50 +
      resolvedLifeCareUnits.q60 * policy.lifeCareCashback36.u60
    const monthlyDues =
      resolvedLifeCareUnits.q40 * policy.lifeCareUnitMonthlyDues.u40 +
      resolvedLifeCareUnits.q50 * policy.lifeCareUnitMonthlyDues.u50 +
      resolvedLifeCareUnits.q60 * policy.lifeCareUnitMonthlyDues.u60
    const cardDiscount = includeAffiliateCard ? policy.cardMonthlyCashback : 0
    const gross = Math.max(0, customMonthlyBill)
    const netSigned = gross - monthlySupport - cardDiscount
    const effectiveMonthly = Math.max(0, netSigned)
    const surplusMonthly = Math.max(0, -netSigned)
    const maturityRefund = monthlyDues * policy.lifeCarePayMonths
    return {
      unitsCount,
      gross,
      monthlySupport,
      monthlyDues,
      cardDiscount,
      effectiveMonthly,
      surplusMonthly,
      maturityRefund,
    }
  }, [resolvedLifeCareUnits, customMonthlyBill, includeAffiliateCard, policy])

  const activeGrossMonthly =
    billMode === 'custom-bill' ? customBillSim.gross : liveSim.phaseA.grossSubscription

  const activeCashSupport =
    billMode === 'custom-bill' ? customBillSim.monthlySupport : liveSim.lifeCareMonthlyCashback

  const activeCardSupport =
    billMode === 'custom-bill'
      ? customBillSim.cardDiscount
      : includeAffiliateCard
        ? liveSim.cardMonthlyCashback
        : 0

  const displayedEffectiveMonthly =
    billMode === 'custom-bill'
      ? customBillSim.effectiveMonthly
      : includeAffiliateCard
        ? liveSim.phaseA.effectiveMonthlyPay
        : liveSim.phaseA.afterLifeCareEffective

  const displayedSurplusMonthly =
    billMode === 'custom-bill'
      ? customBillSim.surplusMonthly
      : includeAffiliateCard
        ? liveSim.phaseA.monthlySurplusCash
        : liveSim.phaseA.afterLifeCareSurplus

  const activeMaturityRefund =
    billMode === 'custom-bill' ? customBillSim.maturityRefund : liveSim.lifeCareMaturityRefundTotal

  const activeTotalUnits =
    billMode === 'custom-bill' ? customBillSim.unitsCount : liveSim.totalLifeCareUnits

  const activeMonthlyDues =
    billMode === 'custom-bill' ? customBillSim.monthlyDues : liveSim.lifeCareMonthlyDues

  const dailyFeelCost = Math.max(0, Math.round(displayedEffectiveMonthly / 30))

  const filtered = useMemo(() => {
    const q = quickSearch.trim().toLowerCase()
    return eligibleProducts.filter((p) => {
      const hay = `${p.brand} ${p.category} ${p.name} ${p.modelCode}`
      if (q && !hay.toLowerCase().includes(q)) {
        return false
      }
      if (activeFilter === 'all') return true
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
        return (
          hay.includes('정수기') ||
          hay.includes('주방') ||
          hay.includes('밥솥') ||
          hay.includes('욕실') ||
          hay.includes('안마') ||
          hay.includes('생활')
        )
      }
      return hay.includes(activeFilter)
    })
  }, [eligibleProducts, activeFilter, quickSearch])

  const isSearching = quickSearch.trim().length > 0
  const displayed =
    !isSearching && activeFilter === 'all' && !showAll
      ? curatedTopSix
      : showAll
        ? filtered
        : filtered.slice(0, 12)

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
    setBillMode('appliances')
    if (ep === 1) {
      const fridge = eligibleProducts.find((p) => p.id === 'prod-rm70f63r2xj') ?? curatedTopSix[1]
      if (fridge && onSelectPresetCart) {
        onSelectPresetCart([{ productId: fridge.id, term: 60, quantity: 1 }])
      }
      setUnitPreset('one_108')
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

  return (
    <div className="space-y-5 sm:space-y-8">
      {/* ACT 1 (FIRST FOLD 100svh OPTIMIZED): Customer Hook + Complete Live Bill Inside 390x844! */}
      <section
        id="mini-benefit-calculator"
        aria-labelledby="mini-calc-heading"
        className="scroll-mt-16 rounded-2xl bg-surface border border-rule-strong p-3.5 sm:p-6 space-y-3 sm:space-y-4"
      >
        {/* Single-Line Dual Trust Seals */}
        <div className="flex items-center justify-between gap-1.5">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-full bg-accent-soft border border-accent-rule text-[10.5px] sm:text-[11px] font-extrabold text-accent whitespace-nowrap">
            <Sparkles size={11} aria-hidden="true" />
            <span>초기 목돈 0원 · 5년 케어</span>
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-full bg-positive-soft border border-positive-rule text-[10.5px] sm:text-[11px] font-bold text-positive whitespace-nowrap">
            <Landmark size={11} aria-hidden="true" />
            <span>8개 은행 50% 지급보증</span>
          </span>
        </div>

        {/* Tight 2-Line Customer Headline + 1-Line Subcopy */}
        <div className="space-y-1">
          <h2
            id="mini-calc-heading"
            className="text-[21px] min-[375px]:text-[23px] sm:text-[31px] font-black text-ink tracking-[-0.035em] leading-[1.18] break-keep"
          >
            통장 목돈은 0원 그대로, 매달 구독료는 월 0원까지 낮추세요
          </h2>
          <p className="text-xs sm:text-sm text-ink-2 leading-snug break-keep">
            가전 터치 또는 렌탈료 입력 즉시 내 체감 고지서가 계산됩니다.
          </p>
        </div>

        {/* Dual Input Mode Switcher */}
        <div className="space-y-2.5">
          <div
            role="tablist"
            aria-label="고지서 계산 방식 선택"
            className="grid grid-cols-2 p-0.5 rounded-xl bg-field border border-rule"
          >
            <button
              type="button"
              role="tab"
              aria-selected={billMode === 'appliances'}
              onClick={() => setBillMode('appliances')}
              className={`h-8.5 sm:h-9 rounded-lg text-xs sm:text-[13px] font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                billMode === 'appliances'
                  ? 'bg-surface text-ink border border-rule-strong'
                  : 'text-ink-2 hover:text-ink'
              }`}
            >
              <Calculator size={13} aria-hidden="true" />
              <span>인기 가전 눌러서 계산</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={billMode === 'custom-bill'}
              onClick={() => {
                setBillMode('custom-bill')
                setUnitPreset('auto')
              }}
              className={`h-8.5 sm:h-9 rounded-lg text-xs sm:text-[13px] font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                billMode === 'custom-bill'
                  ? 'bg-surface text-ink border border-rule-strong'
                  : 'text-ink-2 hover:text-ink'
              }`}
            >
              <Receipt size={13} aria-hidden="true" />
              <span>내 구독·렌탈료 직접 입력</span>
            </button>
          </div>

          {billMode === 'appliances' ? (
            <div className="space-y-2">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 sm:gap-2">
                {heroQuickChips.map((prod) => {
                  const term: SubscriptionTerm =
                    prod.monthly60 !== null && prod.monthly60 > 0 ? 60 : 36
                  const active = selectedIdSet.has(prod.id)
                  const chipMeta = HERO_QUICK_CHIP_META[prod.id] ?? {
                    shortLabel: cleanShortProductName(prod.name).slice(0, 11),
                    tag: prod.brand,
                  }
                  return (
                    <button
                      key={prod.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        if (selectedCart.length === 0 && active && onSelectPresetCart) {
                          onSelectPresetCart([{ productId: prod.id, term, quantity: 1 }])
                          return
                        }
                        onToggleSelectProduct(prod.id, term)
                      }}
                      className={`group rounded-xl border p-1.5 sm:p-2 flex items-center gap-2 text-left transition-colors cursor-pointer min-w-0 ${
                        active
                          ? 'bg-ink border-ink text-on-ink'
                          : 'bg-field/75 hover:bg-field border-rule text-ink'
                      }`}
                    >
                      <ProductThumbnail
                        src={prod.imageUrl}
                        alt={prod.name}
                        category={prod.category}
                        brand={prod.brand}
                        priority
                        iconSize={16}
                        className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg shrink-0 border border-rule/60 bg-surface"
                      />
                      <div className="min-w-0 flex-1">
                        <span
                          className={`block text-[9.5px] sm:text-[10px] font-bold leading-none mb-0.5 ${
                            active ? 'text-accent-soft' : 'text-accent'
                          }`}
                        >
                          {active ? '고지서 반영중' : chipMeta.tag}
                        </span>
                        <strong className="block text-[11.5px] sm:text-xs font-extrabold truncate">
                          {chipMeta.shortLabel}
                        </strong>
                      </div>
                    </button>
                  )
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => applyEpisodeScenario(3)}
                    className="h-7 px-2.5 rounded-full bg-field hover:bg-field-hover border border-rule text-[11px] font-bold text-ink-2 hover:text-ink transition-colors cursor-pointer whitespace-nowrap"
                  >
                    신혼·입주 2대 인기조합
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const cooker = eligibleProducts.find((p) => p.id === 'prod-crp-lhtr1020fgw')
                      if (cooker && onSelectPresetCart) {
                        onSelectPresetCart([{ productId: cooker.id, term: 36, quantity: 1 }])
                        setUnitPreset('one_108')
                      }
                    }}
                    className="h-7 px-2.5 rounded-full bg-field hover:bg-field-hover border border-rule text-[11px] font-bold text-ink-2 hover:text-ink transition-colors cursor-pointer whitespace-nowrap"
                  >
                    쿠쿠 밥솥 월 0원 예시
                  </button>
                </div>

                {selectedCart.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearSelectedItems}
                    className="text-[11px] font-semibold text-muted hover:text-ink underline underline-offset-2 cursor-pointer"
                  >
                    초기화 ({selectedCart.length}대)
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="rounded-xl bg-field border border-rule p-2.5 sm:p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="custom-monthly-bill-input"
                  className="text-xs font-extrabold text-ink"
                >
                  현재 내고 계신(또는 예정인) 월 구독·렌탈료
                </label>
                <span className="text-[11px] font-semibold text-accent">
                  0원 맞춤 구좌 자동 역산
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                <div className="sm:col-span-5 relative">
                  <input
                    id="custom-monthly-bill-input"
                    type="tel"
                    inputMode="numeric"
                    value={customMonthlyBill > 0 ? customMonthlyBill.toLocaleString('ko-KR') : ''}
                    onChange={(e) => {
                      const raw = e.target.value.replace(/\D/g, '')
                      const next = raw ? Math.min(500000, Number(raw)) : 0
                      setCustomMonthlyBill(next)
                    }}
                    placeholder="60,000"
                    className="w-full h-11 pl-3.5 pr-12 rounded-xl bg-surface border border-rule-strong text-base font-extrabold text-ink tabular-nums"
                  />
                  <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-muted">
                    원/월
                  </span>
                </div>

                <div className="sm:col-span-7 grid grid-cols-4 gap-1.5">
                  {CUSTOM_BILL_PRESETS.map((amt) => {
                    const active = customMonthlyBill === amt
                    return (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => {
                          setCustomMonthlyBill(amt)
                          setUnitPreset('auto')
                        }}
                        className={`h-9 rounded-lg border text-xs font-extrabold tabular-nums transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? 'bg-ink border-ink text-on-ink'
                            : 'bg-surface hover:bg-field-hover border-rule text-ink-2'
                        }`}
                      >
                        월 {amt / 10000}만
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* HIGH-CONTRAST DEEP OBSIDIAN LIVE BILL RECEIPT (Compact First-Fold Proportions!) */}
        <div className="rounded-2xl bg-obsidian text-on-ink p-3 sm:p-5 space-y-2.5 sm:space-y-3.5 tabular-nums border border-obsidian-rule">
          {/* Bill Title + Card Toggle */}
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-dashed border-obsidian-rule">
            <div className="min-w-0 flex-1">
              <span className="block text-[10px] font-bold text-on-ink/65 leading-none mb-1">
                내 맞춤 구독료 고지서
              </span>
              <strong className="block text-xs sm:text-[13.5px] font-extrabold text-on-ink truncate">
                {billMode === 'custom-bill'
                  ? `직접 입력 월 구독료 (${activeGrossMonthly.toLocaleString('ko-KR')}원)`
                  : liveSim.lines
                      .map((l) => `${l.product.brand} ${cleanShortProductName(l.product.name)}`)
                      .join(' + ')}
              </strong>
            </div>

            <button
              type="button"
              aria-pressed={includeAffiliateCard}
              onClick={() => setIncludeAffiliateCard((v) => !v)}
              className={`h-7 px-2.5 rounded-full border text-[10.5px] sm:text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                includeAffiliateCard
                  ? 'bg-accent border-accent text-accent-ink'
                  : 'bg-obsidian-card border-obsidian-rule text-on-ink/85 hover:text-on-ink'
              }`}
            >
              {includeAffiliateCard && <Check size={11} strokeWidth={2.8} aria-hidden="true" />}
              <span>제휴카드 -1.8만</span>
            </button>
          </div>

          {/* 4-Way Crisp Unit Preset Bar (Zero Edge Clipping on 390px) */}
          <div
            role="group"
            aria-label="Hi구독 플러스 구좌 선택"
            className="grid grid-cols-4 gap-1.5"
          >
            {UNIT_PRESET_OPTIONS.map((opt) => {
              const active = unitPreset === opt.key
              return (
                <button
                  key={opt.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setUnitPreset(opt.key)}
                  className={`rounded-xl border px-1 sm:px-2 py-1.5 sm:py-2 text-center transition-colors cursor-pointer ${
                    active
                      ? 'bg-surface border-surface text-ink'
                      : 'bg-obsidian-card border-obsidian-rule text-on-ink/85 hover:border-on-ink/40'
                  }`}
                >
                  <strong className="block text-[11px] sm:text-xs font-extrabold leading-tight whitespace-nowrap">
                    {opt.label}
                  </strong>
                  <span
                    className={`block text-[9.5px] sm:text-[10px] mt-0.5 leading-tight whitespace-nowrap ${
                      active ? 'text-accent font-bold' : 'text-on-ink/60'
                    }`}
                  >
                    {opt.sub}
                  </span>
                </button>
              )
            })}
          </div>

          {/* 1-Line Base vs Support Strip on Mobile / 3-Col Ledger on Desktop */}
          <div className="rounded-xl bg-obsidian-card border border-obsidian-rule px-3 py-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-xs">
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] text-on-ink/70">기존 구독료</span>
              <strong className="font-bold text-on-ink/60 line-through">
                월 <SpringNumber value={activeGrossMonthly} suffix="원" />
              </strong>
            </div>
            <span className="text-[11px] font-bold text-positive-bright">
              무실적 지원 -{activeCashSupport.toLocaleString('ko-KR')}원
              {activeCardSupport > 0
                ? ` · 카드 -${activeCardSupport.toLocaleString('ko-KR')}원`
                : ' (카드실적 불필요)'}
            </span>
          </div>

          {/* Side-by-Side Hero Net Price + 120-Month 100% Refund Seal (Both 100% visible inside 844px fold!) */}
          <div className="grid grid-cols-12 gap-2 sm:gap-3 items-stretch">
            <div className="col-span-7 rounded-xl bg-surface text-ink p-2.5 sm:p-3.5 border-2 border-accent flex flex-col justify-between gap-1">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10.5px] sm:text-[11px] font-extrabold text-accent whitespace-nowrap">
                  {includeAffiliateCard ? '결합+카드 체감가' : '무실적 월 체감가'}
                </span>
                <span className="px-1.5 py-0.5 rounded-full bg-accent-soft text-[9.5px] sm:text-[10.5px] font-extrabold text-accent whitespace-nowrap">
                  {displayedEffectiveMonthly === 0
                    ? '부담 0원'
                    : `하루 약 ${dailyFeelCost.toLocaleString('ko-KR')}원`}
                </span>
              </div>
              <div className="text-[22px] min-[375px]:text-[24px] sm:text-[30px] font-black text-accent tracking-tight leading-none py-0.5">
                월 <SpringNumber value={displayedEffectiveMonthly} suffix="원" />
              </div>
              <span className="text-[10px] sm:text-[11px] font-semibold text-ink-2 truncate">
                {displayedSurplusMonthly > 0
                  ? `매월 ${displayedSurplusMonthly.toLocaleString('ko-KR')}원 초과 입금`
                  : '초기 구매 목돈 지출 0원'}
              </span>
            </div>

            <div className="col-span-5 rounded-xl bg-positive-soft text-ink p-2.5 sm:p-3.5 border border-positive-rule flex flex-col justify-between gap-1">
              <span className="text-[10.5px] sm:text-[11px] font-extrabold text-positive whitespace-nowrap">
                만기 100% 환급금
              </span>
              <div className="text-[17px] min-[375px]:text-[19px] sm:text-[26px] font-black text-positive tracking-tight leading-none py-0.5">
                {activeMaturityRefund >= 10000 ? (
                  <>
                    <SpringNumber value={Math.round(activeMaturityRefund / 10000)} suffix="만" />
                    <span className="text-xs sm:text-base font-extrabold ml-0.5">원</span>
                  </>
                ) : (
                  <SpringNumber value={activeMaturityRefund} suffix="원" />
                )}
              </div>
              <span className="text-[10px] sm:text-[11px] font-semibold text-ink-2 truncate">
                {activeTotalUnits > 0
                  ? `${activeTotalUnits}구좌 원금 전액`
                  : '결합 시 원금 환급'}
              </span>
            </div>
          </div>

          {/* Transparent Sub-note + Instant CTA */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-0.5">
            <p className="text-[10.5px] sm:text-[11px] text-on-ink/70 leading-snug break-keep">
              {activeTotalUnits > 0
                ? `별도 적립 부금(월 ${activeMonthlyDues.toLocaleString('ko-KR')}원·90회)은 30개월 0원 거치 후 120개월 만기 상조 미이용 해약 시 원금 100% 환급됩니다.`
                : '제휴카드 캐시백(전월 실적 조건 충족 시) 또는 무실적 구좌 결합을 자유롭게 비교해 보세요.'}
            </p>
            <button
              type="button"
              onClick={() => {
                if (
                  billMode === 'appliances' &&
                  selectedCart.length === 0 &&
                  effectiveCalculatorCart.length > 0 &&
                  onSelectPresetCart
                ) {
                  onSelectPresetCart(effectiveCalculatorCart)
                }
                onScrollToForm()
              }}
              className="h-10.5 sm:h-11 px-4 sm:px-5 rounded-xl bg-accent hover:bg-accent-hover text-accent-ink text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
            >
              <span>이 고지서 그대로 카톡 비교표 받기</span>
              <ArrowDown size={15} aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>

      {/* ACT 2 (LAYER 2 PROGRESSIVE DISCLOSURE): 3-Tab Visual Principle Switcher */}
      <section
        aria-label="왜 일반 구매보다 유리한지 3가지 핵심 비교"
        className="rounded-2xl bg-surface border border-rule p-4 sm:p-6 space-y-3.5"
      >
        <div>
          <h3 className="text-[17px] sm:text-xl font-extrabold text-ink tracking-tight break-keep">
            왜 일시불·일반 렌탈 대신 이렇게 바꾸나요?
          </h3>
          <p className="text-xs text-muted mt-0.5">
            궁금한 탭만 눌러 핵심 구조를 3초 만에 확인해 보세요
          </p>
        </div>

        <div
          role="tablist"
          aria-label="3대 혜택 구조 비교 탭"
          className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-field border border-rule"
        >
          <button
            type="button"
            role="tab"
            aria-selected={whyTab === 'cash'}
            onClick={() => setWhyTab('cash')}
            className={`py-2 px-1.5 rounded-lg text-[11.5px] sm:text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap ${
              whyTab === 'cash'
                ? 'bg-ink text-on-ink'
                : 'text-ink-2 hover:text-ink'
            }`}
          >
            무실적 현금입금
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={whyTab === 'care'}
            onClick={() => setWhyTab('care')}
            className={`py-2 px-1.5 rounded-lg text-[11.5px] sm:text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap ${
              whyTab === 'care'
                ? 'bg-ink text-on-ink'
                : 'text-ink-2 hover:text-ink'
            }`}
          >
            초기 0원 · 5년케어
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={whyTab === 'refund'}
            onClick={() => setWhyTab('refund')}
            className={`py-2 px-1.5 rounded-lg text-[11.5px] sm:text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap ${
              whyTab === 'refund'
                ? 'bg-ink text-on-ink'
                : 'text-ink-2 hover:text-ink'
            }`}
          >
            원금 100% 환급
          </button>
        </div>

        {whyTab === 'cash' && (
          <div className="rounded-xl bg-field/60 border border-rule p-3.5 sm:p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 tabular-nums">
              <div className="rounded-xl bg-surface border border-rule p-3.5 space-y-1.5">
                <span className="inline-block px-2 py-0.5 rounded bg-field text-[10.5px] font-bold text-muted">
                  일반 카드할인 렌탈 명세서
                </span>
                <div className="text-sm sm:text-[15px] font-extrabold text-ink-2">
                  매달 카드 30만~70만 원 강제 사용
                </div>
                <p className="text-xs text-muted leading-snug break-keep">
                  전월 실적이 단 1원이라도 부족하면 할인이 0원으로 끊겨 생돈이 빠져나갑니다.
                </p>
              </div>

              <div className="rounded-xl bg-surface border-2 border-accent p-3.5 space-y-1.5">
                <span className="inline-block px-2 py-0.5 rounded bg-accent-soft text-[10.5px] font-extrabold text-accent">
                  경기광주점 무실적 결합 고지서
                </span>
                <div className="text-sm sm:text-[15px] font-black text-ink flex items-center gap-1.5">
                  <CreditCard size={15} aria-hidden="true" className="text-accent shrink-0" />
                  <span>카드 실적 조건 없이 월 최대 6만 원 입금</span>
                </div>
                <p className="text-xs text-ink-2 leading-snug break-keep">
                  1~2구좌 결합만으로 매달 고객님 통장에 현금 지원금이 따박따박 들어와 체감 구독료를 확 낮춥니다.
                </p>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => applyEpisodeScenario(2)}
                className="text-xs font-extrabold text-accent underline underline-offset-4 cursor-pointer whitespace-nowrap"
              >
                로보락 월 12,399원 예시 보기
              </button>
            </div>
          </div>
        )}

        {whyTab === 'care' && (
          <div className="rounded-xl bg-field/60 border border-rule p-3.5 sm:p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 tabular-nums">
              <div className="rounded-xl bg-surface border border-rule p-3.5 space-y-1.5">
                <span className="inline-block px-2 py-0.5 rounded bg-field text-[10.5px] font-bold text-muted">
                  일반 일시불 구매 시
                </span>
                <div className="text-sm sm:text-[15px] font-extrabold text-ink-2">
                  통장 목돈 수백만 원 즉시 지출
                </div>
                <p className="text-xs text-muted leading-snug break-keep">
                  무상보증 종료 후 고장 수리비와 15만~25만 원대 사설 분해세척 비용을 매번 따로 내야 합니다.
                </p>
              </div>

              <div className="rounded-xl bg-surface border-2 border-ink p-3.5 space-y-1.5">
                <span className="inline-block px-2 py-0.5 rounded bg-ink text-on-ink text-[10.5px] font-extrabold">
                  하이마트 공식 올케어 구독
                </span>
                <div className="text-sm sm:text-[15px] font-black text-ink flex items-center gap-1.5">
                  <Sparkles size={15} aria-hidden="true" className="text-accent shrink-0" />
                  <span>초기 비용 0원 + 총 5년 무상 A/S·분해세척</span>
                </div>
                <p className="text-xs text-ink-2 leading-snug break-keep">
                  목돈은 통장에 그대로 두고, 최대 83만 원 상당의 정품 소모품·전문가 분해 클리닝을 기본으로 받습니다.
                </p>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => applyEpisodeScenario(1)}
                className="text-xs font-extrabold text-ink underline underline-offset-4 cursor-pointer whitespace-nowrap"
              >
                비스포크 냉장고 올케어 예시 보기
              </button>
            </div>
          </div>
        )}

        {whyTab === 'refund' && (
          <div className="rounded-xl bg-field/60 border border-rule p-3.5 sm:p-4 space-y-3 tabular-nums">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div className="rounded-xl bg-surface border border-rule p-3 space-y-1">
                <span className="text-[10.5px] font-extrabold text-muted">STEP 01 · 1~90회차</span>
                <strong className="block text-xs sm:text-[13px] font-extrabold text-ink">
                  매월 가전 지원금 수령
                </strong>
                <p className="text-[11.5px] text-ink-2 leading-snug break-keep">
                  새 가전 구독료를 지원받으며 월 부금을 적립하듯 납입합니다.
                </p>
              </div>

              <div className="rounded-xl bg-surface border border-rule p-3 space-y-1">
                <span className="text-[10.5px] font-extrabold text-accent">STEP 02 · 91~120회차</span>
                <strong className="block text-xs sm:text-[13px] font-extrabold text-ink">
                  30개월간 추가 납입 0원
                </strong>
                <p className="text-[11.5px] text-ink-2 leading-snug break-keep">
                  납입이 끝난 뒤 30개월 동안은 단 1원도 내지 않고 편하게 거치합니다.
                </p>
              </div>

              <div className="rounded-xl bg-positive-soft border border-positive-rule p-3 space-y-1">
                <span className="text-[10.5px] font-extrabold text-positive">STEP 03 · 120개월 만기</span>
                <strong className="block text-xs sm:text-[13px] font-black text-positive flex items-center gap-1">
                  <Wallet size={13} aria-hidden="true" className="shrink-0" />
                  <span>납입원금 100% 전액 환급</span>
                </strong>
                <p className="text-[11.5px] text-ink-2 leading-snug break-keep">
                  상조 미이용 만기 해약 시 1구좌 540만·2구좌 1,080만 원 원금을 그대로 찾습니다.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <span className="text-[11px] font-bold text-positive inline-flex items-center gap-1">
                <Landmark size={12} aria-hidden="true" />
                <span>할부거래법 의거 제1금융권 8개 은행 선수금 50% 지급보증</span>
              </span>
              <button
                type="button"
                onClick={() => applyEpisodeScenario(3)}
                className="text-xs font-extrabold text-positive underline underline-offset-4 cursor-pointer whitespace-nowrap"
              >
                1,080만 원 환급 세트 보기
              </button>
            </div>
          </div>
        )}
      </section>

      {/* ACT 3: Curated Showroom Best Ranking Grid + Instant 131-Model Search */}
      <section
        id="meta-best-grid"
        aria-label="인기 구독 가전 쇼룸"
        className="rounded-2xl bg-surface border border-rule p-4 min-[380px]:p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h3 className="text-[17px] sm:text-xl font-extrabold text-ink tracking-tight break-keep">
              최근 고객님들이 가장 많이 고른 구독 모델
            </h3>
            <p className="text-xs text-muted mt-0.5">
              담기를 누르면 위 고지서에 여러 대가 실시간으로 합산됩니다
            </p>
          </div>

          {onOpenFullCustomizer && (
            <button
              type="button"
              onClick={onOpenFullCustomizer}
              className="h-8.5 px-3 rounded-lg bg-field hover:bg-field-hover border border-rule-strong text-xs font-bold text-ink inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <SlidersHorizontal size={13} aria-hidden="true" />
              <span>전체 {eligibleProducts.length}개 상세 비교함</span>
            </button>
          )}
        </div>

        {/* Category Pills + Quick Search Input */}
        <div className="space-y-2.5">
          <div
            role="group"
            aria-label="가전 종류 필터"
            className="-mx-3 px-3 pr-6 sm:mx-0 sm:px-0 flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5"
          >
            {SHOWROOM_FILTERS.map((f) => {
              const active = activeFilter === f.id && !isSearching
              return (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setActiveFilter(f.id)
                    setQuickSearch('')
                  }}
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

          <div className="relative">
            <Search
              size={15}
              aria-hidden="true"
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted"
            />
            <input
              type="search"
              value={quickSearch}
              onChange={(e) => setQuickSearch(e.target.value)}
              placeholder="모델명 · 브랜드 · 품목 빠른 검색"
              className="w-full h-10.5 pl-9.5 pr-9 rounded-xl bg-field/75 border border-rule text-base text-ink placeholder:text-muted"
            />
            {quickSearch && (
              <button
                type="button"
                aria-label="검색어 지우기"
                onClick={() => setQuickSearch('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-ink cursor-pointer"
              >
                <X size={15} aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {displayed.length === 0 ? (
          <div className="rounded-xl bg-field/60 border border-rule p-7 text-center space-y-2">
            <p className="text-sm font-bold text-ink">
              검색어와 일치하는 모델이 없습니다
            </p>
            <button
              type="button"
              onClick={() => {
                setQuickSearch('')
                setActiveFilter('all')
              }}
              className="text-xs font-extrabold text-accent underline underline-offset-2 cursor-pointer"
            >
              인기 베스트 모델 다시 보기
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3.5">
            {displayed.map((product, idx) => {
              const term: SubscriptionTerm =
                product.monthly60 !== null && product.monthly60 > 0 ? 60 : 36
              const singleCart = [{ productId: product.id, term, quantity: 1 }]
              const singleSim = calculateBenefitSimulation({
                cart: singleCart,
                products: [product],
                lifeCare:
                  resolvedLifeCareUnits.q40 +
                    resolvedLifeCareUnits.q50 +
                    resolvedLifeCareUnits.q60 >
                  0
                    ? resolvedLifeCareUnits
                    : { q40: 0, q50: 0, q60: 2 },
                cardEnabled: false,
                coverShortfallWithLivingSpend: false,
                policy,
              })
              const isExplicitlyInCart =
                billMode === 'appliances' && selectedCart.some((c) => c.productId === product.id)
              const isHighlighted = billMode === 'appliances' && selectedIdSet.has(product.id)
              const itemNetMonthly = singleSim.phaseA.afterLifeCareEffective
              const itemDailyCost = Math.max(0, Math.round(itemNetMonthly / 30))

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
                    <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-surface/95 border border-rule text-[10px] font-extrabold text-ink">
                      {product.brand}
                    </span>
                    {isHighlighted ? (
                      <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-ink text-on-ink text-[10px] font-bold">
                        {isExplicitlyInCart ? '담김' : '계산중'}
                      </span>
                    ) : activeFilter === 'all' && !isSearching && idx < 6 ? (
                      <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-accent-soft border border-accent-rule text-[10px] font-extrabold text-accent">
                        BEST {idx + 1}
                      </span>
                    ) : null}
                  </div>

                  <div className="p-2.5 sm:p-3.5 flex flex-col flex-1 gap-2 min-w-0">
                    <div className="space-y-0.5 min-w-0">
                      <h4
                        onClick={() => onOpenProductDetail(product)}
                        className="text-[12.5px] sm:text-sm font-extrabold text-ink leading-[1.32] line-clamp-2 min-h-[2.64em] break-keep cursor-pointer hover:underline"
                      >
                        {cleanShortProductName(product.name)}
                      </h4>
                      <span className="block text-[10.5px] font-semibold text-positive truncate">
                        {product.careTags[1] ?? product.careTags[0] ?? '총 5년 무상 A/S 포함'}
                      </span>
                    </div>

                    <div className="mt-auto pt-2 border-t border-rule space-y-1 tabular-nums min-w-0">
                      <div className="flex items-baseline justify-between gap-1">
                        <span className="text-[10px] text-muted whitespace-nowrap">
                          {term}개월 기본료
                        </span>
                        <span className="text-[11.5px] font-semibold text-muted line-through whitespace-nowrap">
                          월 {singleSim.phaseA.grossSubscription.toLocaleString('ko-KR')}원
                        </span>
                      </div>
                      <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-0.5">
                        <span className="text-[10px] font-bold text-accent whitespace-nowrap">
                          {itemNetMonthly === 0
                            ? '무실적 체감 부담'
                            : `하루 약 ${itemDailyCost.toLocaleString('ko-KR')}원`}
                        </span>
                        <strong className="text-[15px] sm:text-base font-black text-accent whitespace-nowrap">
                          월 {itemNetMonthly.toLocaleString('ko-KR')}원
                        </strong>
                      </div>
                    </div>

                    <div className="mt-0.5 grid grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] sm:grid-cols-2 gap-1 sm:gap-1.5">
                      <button
                        type="button"
                        aria-pressed={isExplicitlyInCart}
                        onClick={() => {
                          setBillMode('appliances')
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
                          setBillMode('appliances')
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
                        className="h-9 px-1.5 rounded-lg bg-accent hover:bg-accent-hover text-accent-ink text-[11.5px] sm:text-xs font-extrabold inline-flex items-center justify-center transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <span>바로 예약</span>
                      </button>
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        )}

        {!showAll && filtered.length > displayed.length && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowAll(true)}
              className="w-full h-11 rounded-xl bg-field hover:bg-field-hover border border-rule-strong text-xs sm:text-sm font-bold text-ink flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>전체 구독 가전 펼쳐보기 ({filtered.length}개)</span>
              <ChevronDown size={15} aria-hidden="true" />
            </button>

            {onOpenFullCustomizer && (
              <button
                type="button"
                onClick={onOpenFullCustomizer}
                className="w-full h-11 rounded-xl bg-surface hover:bg-field border border-rule-strong text-xs sm:text-sm font-bold text-ink-2 hover:text-ink flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Layers size={15} aria-hidden="true" />
                <span>인기 세트 묶음 · 장바구니 모드로 보기</span>
              </button>
            )}
          </div>
        )}
      </section>

      {/* ACT 4: VIP Pre-Reservation Ticket & 3-Way Consult Mode Choice Form */}
      <InlineQuickConsultForm
        selectedCart={selectedCart}
        products={eligibleProducts}
        policy={policy}
        lifeCareOverride={resolvedLifeCareUnits}
        cardEnabledOverride={includeAffiliateCard}
        customBillOverride={billMode === 'custom-bill' ? customBillSim : null}
        attribution={attribution}
        onRemoveSelectedItem={onRemoveSelectedItem}
        onClearSelectedItems={onClearSelectedItems}
        onScrollToProducts={scrollToCalculator}
      />

      {/* ACT 5 (LAYER 3 ON-DEMAND): Compact Collapsible FAQ */}
      <section
        aria-label="자주 묻는 질문"
        className="rounded-xl bg-surface border border-rule p-4 sm:p-5 space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <ShieldCheck size={16} aria-hidden="true" className="text-positive" />
            <h3 className="text-sm font-extrabold text-ink">신청 전 가장 많이 묻는 질문 3가지</h3>
          </div>
          <span className="text-[11px] text-muted">눌러서 답변 보기</span>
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
