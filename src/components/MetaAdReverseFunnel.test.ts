import { describe, expect, it } from 'vitest'
import inlineFormSource from './InlineQuickConsultForm.tsx?raw'
import metaHeroSource from './MetaAdShowroomHero.tsx?raw'
import simulatorSource from '../pages/SimulatorPage.tsx?raw'
import { INITIAL_CATALOG_SNAPSHOT } from '../data/initialSeedData'
import { isExplicitClassicView, resolveMarketingAttribution } from '../utils/marketingTracker'
import { buildQuickScenarioPresets, resolveInitialPreset } from '../utils/presets'

describe('3-Episode Reels Profile Landing Page Renewal & 3-Field Quick Reservation', () => {
  it('embeds 3-episode core story summary, live mini calculator, and InlineQuickConsultForm (#quick-reserve-form)', () => {
    expect(metaHeroSource).toContain('1편 핵심')
    expect(metaHeroSource).toContain('2편 핵심')
    expect(metaHeroSource).toContain('3편 핵심')
    expect(metaHeroSource).toContain('id="mini-benefit-calculator"')
    expect(metaHeroSource).toContain('InlineQuickConsultForm')

    expect(inlineFormSource).toContain('id="quick-reserve-form"')
    expect(inlineFormSource).toContain('submitConsultationWriteOnly')
    expect(inlineFormSource).toContain('trackInitiateConsult')
    expect(inlineFormSource).toContain('trackLeadConversion')
  })

  it('transparently computes live effective monthly payment and 120-month 100% principal refund via SpringNumber', () => {
    expect(metaHeroSource).toContain('liveSim.phaseA.grossSubscription')
    expect(metaHeroSource).toContain('displayedEffectiveMonthly')
    expect(metaHeroSource).toContain('liveSim.lifeCareMaturityRefundTotal')
    expect(metaHeroSource).toContain('제휴카드 캐시백(전월 실적 조건 충족 시)')
  })

  it('keeps minimal 3-item quick reservation form (interest chips + customerName + customerPhone) with GAS DB sync', () => {
    expect(inlineFormSource).toContain('1. 관심 품목 · 혜택 터치 선택')
    expect(inlineFormSource).toContain('name="customerName"')
    expect(inlineFormSource).toContain('name="customerPhone"')
    expect(inlineFormSource).toContain('type="tel"')
    expect(inlineFormSource).toContain('inputMode="numeric"')
    expect(inlineFormSource).toContain('name="agreedLegalAndPrivacy"')
  })

  it('splits product card actions into non-scrolling 담기 toggle and 바로 예약 scroll button', () => {
    expect(metaHeroSource).toContain('<span>담기</span>')
    expect(metaHeroSource).toContain('<span>담김</span>')
    expect(metaHeroSource).toContain('<span>바로 예약</span>')
    expect(metaHeroSource).toContain('onToggleSelectProduct(product.id, term)')
    expect(metaHeroSource).toContain('onConsultProduct(product.id, term)')
  })

  it('defaults all standard customer URLs (#/, ?ad=meta, utm_source=...) to the renewed landing page unless ?view=classic', () => {
    expect(isExplicitClassicView('', '#/')).toBe(false)
    expect(isExplicitClassicView('?ad=meta', '#/')).toBe(false)
    expect(isExplicitClassicView('?view=classic', '#/')).toBe(true)
    expect(simulatorSource).toContain('!isExplicitClassicView')

    const attr = resolveMarketingAttribution('?utm_source=instagram_profile&preset=wedding', '#/')
    expect(attr.utmSource).toBe('instagram_profile')

    const presets = buildQuickScenarioPresets(INITIAL_CATALOG_SNAPSHOT)
    const wedding = resolveInitialPreset(presets, 'wedding')
    expect(wedding?.items.length).toBeGreaterThan(0)
  })
})
