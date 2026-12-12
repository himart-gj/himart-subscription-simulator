import { useMemo, useState } from 'react'
import {
  Calculator,
  Check,
  ChevronDown,
  Search,
  SlidersHorizontal,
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
}> = [
  { key: 'auto', label: '자동 맞춤' },
  { key: 'one_108', label: '1구좌 결합' },
  { key: 'two_108', label: '2구좌 결합' },
  { key: 'none', label: '기본 구독' },
]

const CUSTOM_BILL_PRESETS = [30000, 60000, 90000, 120000] as const

const SHOWROOM_FILTERS = [
  { id: 'all', label: '인기 베스트' },
  { id: '청소', label: '청소기' },
  { id: '냉장', label: '냉장고' },
  { id: '세탁', label: '세탁·건조기' },
  { id: '에어컨', label: 'TV·에어컨' },
  { id: '주방', label: '정수기·주방' },
] as const

const CURATED_REPRESENTATIVE_IDS = [
  'prod-crp-lhtr1020fgw', // 쿠쿠 마스터셰프 10인용 IH 밥솥 (체감 월 0원)
  'prod-off-s10maxvultra-wh', // 로보락 S10 MaxV Ultra
  'prod-rm70f63r2xj', // 삼성 비스포크 AI 키친핏 4도어 냉장고
  'prod-wd80h25bhy', // 삼성 비스포크 AI 콤보 세탁건조기
  'prod-oled65b6xna-akrg', // LG 올레드 AI 65형 TV
  'prod-cvc-dffem2530nw', // 무선청소기 (체감 월 0원)
] as const

const QUICK_FAQS = [
  {
    id: 'faq-call',
    question: '견적 신청을 남기면 가입을 강요하는 전화가 오나요?',
    answer:
      '전혀 아닙니다. 카톡·문자 견적을 선택하시면 통화 부담 없이 고객님께 맞는 월 체감가 비교표를 먼저 보내드리며, 천천히 보신 뒤 궁금하실 때만 편하게 문의하시면 됩니다.',
  },
  {
    id: 'faq-refund',
    question: '만기 시 원금 100% 환급은 어떤 조건인가요?',
    answer:
      '결합 구좌(1~90회 납입 후 30개월 추가 납입 0원 거치) 가입 후 상조·전환 서비스를 이용하지 않고 120개월 만기 해약을 신청하시면 납입 원금 100%(1구좌 최대 540만 원, 2구좌 최대 1,080만 원)를 전액 돌려받습니다.',
  },
  {
    id: 'faq-safe',
    question: '납입하는 적립 부금은 안전하게 보호되나요?',
    answer:
      '할부거래법에 따라 선수금의 50%가 제1금융권 8개 은행(우리·신한·하나·KB국민 등) 지급보증 계약으로 안전하게 보전됩니다.',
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
  const [whyTab, setWhyTab] = useState<WhyStoryTab>('care')
  const [calcOpen, setCalcOpen] = useState<boolean>(false)
  const [billMode, setBillMode] = useState<BillInputMode>('appliances')
  const [customMonthlyBill, setCustomMonthlyBill] = useState<number>(60000)
  const [unitPreset, setUnitPreset] = useState<QuickUnitPresetKey>('two_108')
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

  const desktopPreviewItems = useMemo(() => curatedTopSix.slice(0, 3), [curatedTopSix])

  const effectiveCalculatorCart: CartItem[] = useMemo(() => {
    if (selectedCart.length > 0) return selectedCart
    const fallback = curatedTopSix[1] ?? curatedTopSix[0] ?? eligibleProducts[0]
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
      return { q40: 0, q50: 0, q60: 2 * 0 + targetUnits }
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
        cardEnabled: false,
        coverShortfallWithLivingSpend: true,
        policy,
      }),
    [effectiveCalculatorCart, eligibleProducts, resolvedLifeCareUnits, policy],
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
    const gross = Math.max(0, customMonthlyBill)
    const netSigned = gross - monthlySupport
    const effectiveMonthly = Math.max(0, netSigned)
    const surplusMonthly = Math.max(0, -netSigned)
    const maturityRefund = monthlyDues * policy.lifeCarePayMonths
    return {
      unitsCount,
      gross,
      monthlySupport,
      monthlyDues,
      cardDiscount: 0,
      effectiveMonthly,
      surplusMonthly,
      maturityRefund,
    }
  }, [resolvedLifeCareUnits, customMonthlyBill, policy])

  const activeGrossMonthly =
    billMode === 'custom-bill' ? customBillSim.gross : liveSim.phaseA.grossSubscription
  const displayedEffectiveMonthly =
    billMode === 'custom-bill'
      ? customBillSim.effectiveMonthly
      : liveSim.phaseA.afterLifeCareEffective
  const activeMaturityRefund =
    billMode === 'custom-bill' ? customBillSim.maturityRefund : liveSim.lifeCareMaturityRefundTotal
  const dailyFeelCost = Math.max(0, Math.round(displayedEffectiveMonthly / 30))

  const filtered = useMemo(() => {
    const q = quickSearch.trim().toLowerCase()
    return eligibleProducts.filter((p) => {
      const hay = `${p.brand} ${p.category} ${p.name} ${p.modelCode}`
      if (q && !hay.toLowerCase().includes(q)) return false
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

  const scrollToProducts = () => {
    const el = document.getElementById('meta-best-grid')
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }

  return (
    <div>
      {/* SECTION 1 (PURE WHITE HERO + INSTANT CLEAN RESERVATION): Zero outer box, 1-second clarity */}
      <section className="bg-surface pt-3.5 pb-8 sm:py-12">
        <div className="max-w-[1120px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-7 lg:gap-12 items-start">
            {/* Left Editorial Value Pitch */}
            <div className="lg:col-span-6 space-y-3.5 sm:space-y-5 lg:pt-2">
              <div className="space-y-2.5">
                <p className="text-xs sm:text-[13px] font-extrabold text-accent tracking-tight">
                  롯데하이마트 경기광주점 · 공식 가전구독
                </p>
                <h2 className="text-[28px] min-[375px]:text-[31px] sm:text-[40px] lg:text-[44px] font-black text-ink tracking-[-0.035em] leading-[1.18] break-keep">
                  새 가전 초기 비용 0원,
                  <br />
                  매달 구독료도 월 0원까지
                </h2>
                <p className="text-sm sm:text-base text-ink-2 leading-relaxed break-keep">
                  목돈 부담 없이 최대 5년 무상 A/S·정기 케어를 받고, 매월 현금 지원으로 구독료 부담을 확 낮춰 드립니다.
                </p>
              </div>

              {/* 3-Point Ultra-Clean Key Figures (Single soft slate strip, zero nested borders) */}
              <div className="rounded-2xl bg-paper px-4 py-3.5 sm:px-5 sm:py-4 grid grid-cols-3 divide-x divide-rule tabular-nums">
                <div className="pr-2">
                  <span className="block text-[11px] sm:text-xs font-medium text-muted">
                    초기 구매 목돈
                  </span>
                  <strong className="mt-0.5 block text-lg sm:text-2xl font-black text-ink">
                    0원
                  </strong>
                </div>
                <div className="px-3">
                  <span className="block text-[11px] sm:text-xs font-medium text-muted">
                    무상 A/S·케어
                  </span>
                  <strong className="mt-0.5 block text-lg sm:text-2xl font-black text-ink">
                    최대 5년
                  </strong>
                </div>
                <div className="pl-3">
                  <span className="block text-[11px] sm:text-xs font-medium text-muted">
                    월 구독 지원금
                  </span>
                  <strong className="mt-0.5 block text-lg sm:text-2xl font-black text-accent">
                    최대 6만 원
                  </strong>
                </div>
              </div>

              {/* Desktop-only Clean Representative Price Preview (Keeps Mobile 100% Simple!) */}
              <div className="hidden lg:block space-y-2.5 pt-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-ink-2">대표 인기 모델 체감 구독료 예시</span>
                  <button
                    type="button"
                    onClick={scrollToProducts}
                    className="font-semibold text-muted hover:text-ink underline underline-offset-2 cursor-pointer"
                  >
                    전체 모델 보기
                  </button>
                </div>

                <div className="divide-y divide-rule rounded-2xl border border-rule bg-surface overflow-hidden">
                  {desktopPreviewItems.map((prod) => {
                    const term: SubscriptionTerm =
                      prod.monthly60 !== null && prod.monthly60 > 0 ? 60 : 36
                    const previewUnits: LifeCareUnits =
                      (term === 60 ? (prod.monthly60 ?? 0) : (prod.monthly36 ?? 0)) <= 30000
                        ? { q40: 0, q50: 0, q60: 1 }
                        : { q40: 0, q50: 0, q60: 2 }
                    const sim = calculateBenefitSimulation({
                      cart: [{ productId: prod.id, term, quantity: 1 }],
                      products: [prod],
                      lifeCare: previewUnits,
                      cardEnabled: false,
                      coverShortfallWithLivingSpend: false,
                      policy,
                    })
                    const active = selectedCart.some((c) => c.productId === prod.id)
                    return (
                      <button
                        key={prod.id}
                        type="button"
                        onClick={() => onToggleSelectProduct(prod.id, term)}
                        className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-paper transition-colors cursor-pointer tabular-nums"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <ProductThumbnail
                            src={prod.imageUrl}
                            alt={prod.name}
                            category={prod.category}
                            brand={prod.brand}
                            iconSize={16}
                            className="w-11 h-11 rounded-xl shrink-0"
                          />
                          <div className="min-w-0">
                            <span className="block text-[11px] font-semibold text-muted">
                              {prod.brand}
                            </span>
                            <strong className="block text-sm font-bold text-ink truncate">
                              {cleanShortProductName(prod.name)}
                            </strong>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="block text-[11px] text-muted line-through">
                            월 {sim.phaseA.grossSubscription.toLocaleString('ko-KR')}원
                          </span>
                          <strong className="text-sm font-black text-accent">
                            {active ? '✓ ' : ''}체감 월{' '}
                            {sim.phaseA.afterLifeCareEffective.toLocaleString('ko-KR')}원
                          </strong>
                        </div>
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>

            {/* Right Column (and Immediate Next Block on Mobile): Clean 10-Second Consultation Form */}
            <div className="lg:col-span-6">
              <InlineQuickConsultForm
                selectedCart={selectedCart}
                products={eligibleProducts}
                policy={policy}
                lifeCareOverride={calcOpen ? resolvedLifeCareUnits : null}
                cardEnabledOverride={false}
                customBillOverride={calcOpen && billMode === 'custom-bill' ? customBillSim : null}
                attribution={attribution}
                onRemoveSelectedItem={onRemoveSelectedItem}
                onClearSelectedItems={onClearSelectedItems}
                onScrollToProducts={scrollToProducts}
              />
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 2 (COOL ICE-SLATE BAND): Clean Popular Appliance Gallery */}
      <section
        id="meta-best-grid"
        aria-label="인기 구독 가전 월 체감가"
        className="bg-paper border-t border-rule py-10 sm:py-14 scroll-mt-14"
      >
        <div className="max-w-[1120px] mx-auto px-4 sm:px-6 lg:px-8 space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h3 className="text-xl sm:text-2xl font-black text-ink tracking-tight">
                인기 구독 가전 월 체감가
              </h3>
              <p className="text-xs sm:text-sm text-ink-2 mt-1">
                원하는 모델을 선택하면 위 상담 신청에 자동으로 담깁니다.
              </p>
            </div>

            {onOpenFullCustomizer && (
              <button
                type="button"
                onClick={onOpenFullCustomizer}
                className="h-9 px-3.5 rounded-full bg-surface hover:bg-field border border-rule text-xs font-bold text-ink inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <SlidersHorizontal size={13} aria-hidden="true" />
                <span>세트 묶음 · 전체 {eligibleProducts.length}개 비교</span>
              </button>
            )}
          </div>

          {/* Clean Filter Pills + Search */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div
              role="group"
              aria-label="품목 필터"
              className="-mx-4 px-4 sm:mx-0 sm:px-0 flex items-center gap-1.5 overflow-x-auto no-scrollbar"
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
                    className={`h-9 px-3.5 rounded-full text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                      active
                        ? 'bg-ink text-on-ink'
                        : 'bg-surface hover:bg-field text-ink-2 border border-rule'
                    }`}
                  >
                    {f.label}
                  </button>
                )
              })}
            </div>

            <div className="relative sm:w-64">
              <Search
                size={15}
                aria-hidden="true"
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted"
              />
              <input
                type="search"
                value={quickSearch}
                onChange={(e) => setQuickSearch(e.target.value)}
                placeholder="모델명 · 브랜드 검색"
                className="w-full h-10 pl-9.5 pr-8 rounded-full bg-surface border border-rule text-base text-ink placeholder:text-subtle"
              />
              {quickSearch && (
                <button
                  type="button"
                  aria-label="검색어 지우기"
                  onClick={() => setQuickSearch('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-ink cursor-pointer"
                >
                  <X size={14} aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          {displayed.length === 0 ? (
            <div className="rounded-2xl bg-surface border border-rule p-8 text-center space-y-2">
              <p className="text-sm font-bold text-ink">일치하는 모델이 없습니다</p>
              <button
                type="button"
                onClick={() => {
                  setQuickSearch('')
                  setActiveFilter('all')
                }}
                className="text-xs font-bold text-accent underline cursor-pointer"
              >
                인기 모델 다시 보기
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
              {displayed.map((product, idx) => {
                const term: SubscriptionTerm =
                  product.monthly60 !== null && product.monthly60 > 0 ? 60 : 36
                const baseFee =
                  term === 60 ? (product.monthly60 ?? 0) : (product.monthly36 ?? 0)
                const defaultUnits: LifeCareUnits =
                  baseFee <= 30000
                    ? { q40: 0, q50: 0, q60: 1 }
                    : { q40: 0, q50: 0, q60: 2 }
                const singleSim = calculateBenefitSimulation({
                  cart: [{ productId: product.id, term, quantity: 1 }],
                  products: [product],
                  lifeCare: defaultUnits,
                  cardEnabled: false,
                  coverShortfallWithLivingSpend: false,
                  policy,
                })
                const isSelected = selectedCart.some((c) => c.productId === product.id)
                const itemNetMonthly = singleSim.phaseA.afterLifeCareEffective

                return (
                  <article
                    key={product.id}
                    className={`flex flex-col rounded-2xl bg-surface border transition-colors overflow-hidden ${
                      isSelected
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
                        className="aspect-[4/3] w-full border-b border-rule/70"
                      />
                      {isSelected && (
                        <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-full bg-ink text-on-ink text-[10.5px] font-bold">
                          선택됨
                        </span>
                      )}
                    </div>

                    <div className="p-3.5 sm:p-4 flex flex-col flex-1 gap-2.5 min-w-0">
                      <div className="space-y-0.5 min-w-0">
                        <span className="block text-[11px] font-bold text-muted">
                          {product.brand}
                        </span>
                        <h4
                          onClick={() => onOpenProductDetail(product)}
                          className="text-[13px] sm:text-[15px] font-bold text-ink leading-snug line-clamp-2 min-h-[2.65em] break-keep cursor-pointer hover:underline"
                        >
                          {cleanShortProductName(product.name)}
                        </h4>
                      </div>

                      <div className="mt-auto pt-2 border-t border-rule/80 tabular-nums">
                        <span className="block text-[11px] text-muted line-through">
                          기본 월 {singleSim.phaseA.grossSubscription.toLocaleString('ko-KR')}원
                        </span>
                        <strong className="block text-[15.5px] sm:text-lg font-black text-accent mt-0.5">
                          체감 월 {itemNetMonthly.toLocaleString('ko-KR')}원
                        </strong>
                      </div>

                      <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                        <button
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() => {
                            if (!isSelected) {
                              trackViewContent({
                                productId: product.id,
                                productName: `${product.brand} ${product.name}`,
                                category: product.category,
                                monthlyValue: baseFee,
                              })
                            }
                            onToggleSelectProduct(product.id, term)
                          }}
                          className={`h-9 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                            isSelected
                              ? 'bg-ink text-on-ink'
                              : 'bg-field hover:bg-field-hover text-ink'
                          }`}
                        >
                          {isSelected && <Check size={12} strokeWidth={2.6} aria-hidden="true" />}
                          <span>{isSelected ? '담김' : '담기'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            trackViewContent({
                              productId: product.id,
                              productName: `${product.brand} ${product.name}`,
                              category: product.category,
                              monthlyValue: baseFee,
                            })
                            onConsultProduct(product.id, term)
                          }}
                          className="h-9 rounded-xl bg-surface hover:bg-field border border-rule-strong text-ink text-xs font-bold inline-flex items-center justify-center transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <span>바로 신청</span>
                        </button>
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          )}

          {!showAll && filtered.length > displayed.length && (
            <div className="pt-2 text-center">
              <button
                type="button"
                onClick={() => setShowAll(true)}
                className="inline-flex items-center justify-center gap-1.5 h-11 px-6 rounded-full bg-surface hover:bg-field border border-rule-strong text-xs sm:text-sm font-bold text-ink transition-colors cursor-pointer"
              >
                <span>전체 구독 모델 더보기 ({filtered.length}개)</span>
                <ChevronDown size={15} aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      </section>

      {/* SECTION 3 (PURE WHITE BAND): Simple 3-Tab Core Benefit Summary + Optional Clean Calculator Drawer */}
      <section
        aria-label="하이마트 가전구독 핵심 혜택"
        className="bg-surface border-t border-rule py-10 sm:py-14"
      >
        <div className="max-w-[1120px] mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          <div className="max-w-xl space-y-1">
            <h3 className="text-xl sm:text-2xl font-black text-ink tracking-tight">
              왜 하이마트 가전구독인가요?
            </h3>
            <p className="text-xs sm:text-sm text-ink-2">
              복잡한 조건 없이 핵심 혜택 3가지만 확인해 보세요.
            </p>
          </div>

          {/* Clean 3-Tab Benefit Switcher (1 Clean Surface at a Time — Zero Box Clutter) */}
          <div className="space-y-3">
            <div
              role="tablist"
              aria-label="3대 핵심 혜택 탭"
              className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-field max-w-lg"
            >
              <button
                type="button"
                role="tab"
                aria-selected={whyTab === 'care'}
                onClick={() => setWhyTab('care')}
                className={`h-10 rounded-xl text-xs sm:text-[13px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  whyTab === 'care'
                    ? 'bg-surface text-ink border border-rule font-extrabold'
                    : 'text-ink-2 hover:text-ink'
                }`}
              >
                초기 0원 · 5년 케어
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={whyTab === 'cash'}
                onClick={() => setWhyTab('cash')}
                className={`h-10 rounded-xl text-xs sm:text-[13px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  whyTab === 'cash'
                    ? 'bg-surface text-ink border border-rule font-extrabold'
                    : 'text-ink-2 hover:text-ink'
                }`}
              >
                월 최대 6만 원 지원
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={whyTab === 'refund'}
                onClick={() => setWhyTab('refund')}
                className={`h-10 rounded-xl text-xs sm:text-[13px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  whyTab === 'refund'
                    ? 'bg-surface text-ink border border-rule font-extrabold'
                    : 'text-ink-2 hover:text-ink'
                }`}
              >
                만기 원금 100% 환급
              </button>
            </div>

            {whyTab === 'care' && (
              <div className="rounded-2xl bg-paper p-5 sm:p-7 space-y-2 max-w-3xl">
                <strong className="block text-base sm:text-lg font-extrabold text-ink">
                  통장 목돈 지출 없이, 5년 내내 고장·세척 걱정 끝
                </strong>
                <p className="text-sm text-ink-2 leading-relaxed break-keep">
                  수백만 원대 일시불 부담 없이 월 구독으로 새 가전을 시작하고, 최대 5년 무상 A/S 연장보증과 전문가 분해세척·정품 소모품 케어를 기본으로 챙겨 드립니다.
                </p>
              </div>
            )}

            {whyTab === 'cash' && (
              <div className="rounded-2xl bg-paper p-5 sm:p-7 space-y-2 max-w-3xl">
                <strong className="block text-base sm:text-lg font-extrabold text-ink">
                  까다로운 전월 카드 실적 조건 없이 매달 현금 지원
                </strong>
                <p className="text-sm text-ink-2 leading-relaxed break-keep">
                  매달 카드를 30만~70만 원씩 강제로 쓰지 않아도 결합 구좌(1~2구좌)만으로 매월 2만~최대 6만 원씩 현금 지원금이 입금되어 체감 구독료를 월 0원까지 낮춰 드립니다.
                </p>
              </div>
            )}

            {whyTab === 'refund' && (
              <div className="rounded-2xl bg-paper p-5 sm:p-7 space-y-2 max-w-3xl">
                <strong className="block text-base sm:text-lg font-extrabold text-ink">
                  매달 지원금 받고, 만기에는 적립 원금 100% 환급
                </strong>
                <p className="text-sm text-ink-2 leading-relaxed break-keep">
                  90회 적립 납입 후 30개월은 추가 납입 0원으로 거치하며, 상조 미이용 후 120개월 만기 해약 시 납입 원금 100%(1구좌 최대 540만 원, 2구좌 최대 1,080만 원)를 전액 돌려받습니다.
                </p>
              </div>
            )}
          </div>

          {/* Optional Clean Expandable Simple Calculator (Hidden by Default -> Zero Clutter!) */}
          <div
            id="mini-benefit-calculator"
            className="max-w-3xl rounded-2xl border border-rule bg-surface overflow-hidden"
          >
            <button
              type="button"
              aria-expanded={calcOpen}
              onClick={() => setCalcOpen((v) => !v)}
              className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-paper transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Calculator size={17} aria-hidden="true" className="text-ink shrink-0" />
                <div className="min-w-0">
                  <strong className="block text-sm font-extrabold text-ink">
                    내 구독료 직접 계산해보기 (선택)
                  </strong>
                  <span className="block text-xs text-muted truncate">
                    품목 선택 또는 지금 내는 렌탈료로 월 체감가를 바로 계산합니다
                  </span>
                </div>
              </div>
              <ChevronDown
                size={18}
                aria-hidden="true"
                className={`text-muted shrink-0 transition-transform ${calcOpen ? 'rotate-180' : ''}`}
              />
            </button>

            {calcOpen && (
              <div className="px-5 pb-5 pt-2 border-t border-rule space-y-4 tabular-nums">
                <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-field">
                  <button
                    type="button"
                    onClick={() => setBillMode('appliances')}
                    className={`h-9 rounded-lg text-xs font-bold cursor-pointer ${
                      billMode === 'appliances'
                        ? 'bg-surface text-ink border border-rule font-extrabold'
                        : 'text-ink-2'
                    }`}
                  >
                    인기 가전 선택 계산
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setBillMode('custom-bill')
                      setUnitPreset('auto')
                    }}
                    className={`h-9 rounded-lg text-xs font-bold cursor-pointer ${
                      billMode === 'custom-bill'
                        ? 'bg-surface text-ink border border-rule font-extrabold'
                        : 'text-ink-2'
                    }`}
                  >
                    내 월 구독료 직접 입력
                  </button>
                </div>

                {billMode === 'custom-bill' ? (
                  <div className="space-y-2">
                    <div className="relative">
                      <input
                        id="custom-monthly-bill-input"
                        type="tel"
                        inputMode="numeric"
                        value={customMonthlyBill > 0 ? customMonthlyBill.toLocaleString('ko-KR') : ''}
                        onChange={(e) => {
                          const raw = e.target.value.replace(/\D/g, '')
                          setCustomMonthlyBill(raw ? Math.min(500000, Number(raw)) : 0)
                        }}
                        placeholder="60,000"
                        className="w-full h-11 pl-3.5 pr-12 rounded-xl bg-field text-base font-extrabold text-ink"
                      />
                      <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-muted">
                        원/월
                      </span>
                    </div>
                    <div className="grid grid-cols-4 gap-1.5">
                      {CUSTOM_BILL_PRESETS.map((amt) => (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => {
                            setCustomMonthlyBill(amt)
                            setUnitPreset('auto')
                          }}
                          className={`h-8.5 rounded-lg text-xs font-bold cursor-pointer ${
                            customMonthlyBill === amt
                              ? 'bg-ink text-on-ink'
                              : 'bg-field text-ink-2'
                          }`}
                        >
                          월 {amt / 10000}만
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {curatedTopSix.slice(0, 4).map((prod) => {
                      const term: SubscriptionTerm =
                        prod.monthly60 !== null && prod.monthly60 > 0 ? 60 : 36
                      const active = effectiveCalculatorCart.some((c) => c.productId === prod.id)
                      return (
                        <button
                          key={prod.id}
                          type="button"
                          onClick={() => {
                            if (selectedCart.length === 0 && onSelectPresetCart) {
                              onSelectPresetCart([{ productId: prod.id, term, quantity: 1 }])
                              return
                            }
                            onToggleSelectProduct(prod.id, term)
                          }}
                          className={`h-8.5 px-3 rounded-full text-xs font-bold cursor-pointer ${
                            active ? 'bg-ink text-on-ink' : 'bg-field text-ink-2'
                          }`}
                        >
                          {prod.brand} {cleanShortProductName(prod.name).slice(0, 10)}
                        </button>
                      )
                    })}
                  </div>
                )}

                <div className="grid grid-cols-4 gap-1.5">
                  {UNIT_PRESET_OPTIONS.map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setUnitPreset(opt.key)}
                      className={`h-9 rounded-lg text-xs font-bold cursor-pointer ${
                        unitPreset === opt.key
                          ? 'bg-ink text-on-ink'
                          : 'bg-field text-ink-2'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="rounded-2xl bg-paper p-4 grid grid-cols-3 gap-3 items-center">
                  <div>
                    <span className="block text-[11px] text-muted">기본 월 구독료</span>
                    <strong className="text-sm sm:text-base font-bold text-ink-2 line-through">
                      월 <SpringNumber value={activeGrossMonthly} suffix="원" />
                    </strong>
                  </div>
                  <div>
                    <span className="block text-[11px] font-bold text-accent">
                      무실적 월 체감가 {displayedEffectiveMonthly > 0 ? `(하루 약 ${dailyFeelCost.toLocaleString('ko-KR')}원)` : ''}
                    </span>
                    <strong className="text-lg sm:text-xl font-black text-accent">
                      월 <SpringNumber value={displayedEffectiveMonthly} suffix="원" />
                    </strong>
                  </div>
                  <div>
                    <span className="block text-[11px] font-bold text-ink-2">만기 원금 환급</span>
                    <strong className="text-sm sm:text-base font-extrabold text-ink">
                      {activeMaturityRefund >= 10000
                        ? `${Math.round(activeMaturityRefund / 10000).toLocaleString('ko-KR')}만 원`
                        : `${activeMaturityRefund.toLocaleString('ko-KR')}원`}
                    </strong>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onScrollToForm}
                  className="w-full h-11 rounded-xl bg-ink hover:bg-ink-hover text-on-ink text-xs sm:text-sm font-bold cursor-pointer"
                >
                  이 조건으로 위에서 견적 신청하기
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* SECTION 4 (COOL ICE-SLATE BAND): Clean 3-Item FAQ */}
      <section
        aria-label="자주 묻는 질문"
        className="bg-paper border-t border-rule pt-10 pb-4 sm:pt-12 sm:pb-6"
      >
        <div className="max-w-[1120px] mx-auto px-4 sm:px-6 lg:px-8 space-y-4">
          <h3 className="text-lg sm:text-xl font-black text-ink">자주 묻는 질문</h3>

          <div className="rounded-2xl bg-surface border border-rule divide-y divide-rule px-5">
            {QUICK_FAQS.map((faq) => {
              const isOpen = openFaqId === faq.id
              return (
                <div key={faq.id} className="py-4">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqId(isOpen ? null : faq.id)}
                    className="w-full flex items-center justify-between gap-3 text-left text-[13.5px] sm:text-sm font-bold text-ink cursor-pointer"
                  >
                    <span className="break-keep">{faq.question}</span>
                    <ChevronDown
                      size={16}
                      aria-hidden="true"
                      className={`shrink-0 text-muted transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <p className="mt-2.5 text-xs sm:text-[13px] text-ink-2 leading-relaxed break-keep">
                      {faq.answer}
                    </p>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      </section>
    </div>
  )
}
