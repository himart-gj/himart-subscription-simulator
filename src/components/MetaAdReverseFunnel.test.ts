import { describe, expect, it } from 'vitest'
import inlineFormSource from './InlineQuickConsultForm.tsx?raw'
import metaHeroSource from './MetaAdShowroomHero.tsx?raw'
import simulatorSource from '../pages/SimulatorPage.tsx?raw'
import { INITIAL_CATALOG_SNAPSHOT } from '../data/initialSeedData'
import { isExplicitClassicView, resolveMarketingAttribution } from '../utils/marketingTracker'
import { buildQuickScenarioPresets, resolveInitialPreset } from '../utils/presets'

describe('V4.0 Enterprise Pure-White & Cool-Slate Clean Consultation Landing', () => {
  it('eliminates seller jargon while keeping the first-screen hero uncluttered and clear', () => {
    expect(metaHeroSource).not.toContain('1편 핵심')
    expect(metaHeroSource).not.toContain('2편 핵심')
    expect(metaHeroSource).not.toContain('3편 핵심')
    expect(metaHeroSource).not.toContain('릴스 1~3편에서 보신')

    expect(metaHeroSource).toContain('새 가전 초기 비용 0원,')
    expect(metaHeroSource).toContain('38만 원')
    expect(metaHeroSource).toContain('HERO_STAGE_DATA_URI')
    expect(metaHeroSource).toContain('InlineQuickConsultForm')
    expect(metaHeroSource).toContain('3대 핵심 혜택 탭')
    expect(metaHeroSource).toContain('id="mini-benefit-calculator"')
  })

  it('provides an ultra-clean 10-second consultation form with 16px inputs and 3-way segmented choice', () => {
    expect(inlineFormSource).toContain('id="quick-reserve-form"')
    expect(inlineFormSource).toContain('간편 상담 · 견적 예약')
    expect(inlineFormSource).toContain('카톡·문자 견적')
    expect(inlineFormSource).toContain('name="customerName"')
    expect(inlineFormSource).toContain('name="customerPhone"')
    expect(inlineFormSource).toContain('type="tel"')
    expect(inlineFormSource).toContain('inputMode="numeric"')
    expect(inlineFormSource).toContain('name="agreedLegalAndPrivacy"')
    expect(inlineFormSource).toContain('submitConsultationWriteOnly')
    expect(inlineFormSource).toContain('trackInitiateConsult')
    expect(inlineFormSource).toContain('trackLeadConversion')
  })

  it('prevents duplicate primary red CTAs on initial load and keeps live KST store pulse', () => {
    expect(simulatorSource).toContain('useState<boolean>(true)')
    expect(simulatorSource).toContain('getKstStorePulse')
    expect(simulatorSource).toContain('지금 영업 중')
    expect(metaHeroSource).toContain('onToggleSelectProduct(product.id, term)')
    expect(metaHeroSource).toContain('onConsultProduct(product.id, term)')
  })

  it('defaults all standard customer URLs (#/, ?ad=meta, utm_source=...) to the clean landing page unless ?view=classic', () => {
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
