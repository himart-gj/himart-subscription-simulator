import { describe, expect, it } from 'vitest'
import inlineFormSource from './InlineQuickConsultForm.tsx?raw'
import metaHeroSource from './MetaAdShowroomHero.tsx?raw'
import simulatorSource from '../pages/SimulatorPage.tsx?raw'
import { INITIAL_CATALOG_SNAPSHOT } from '../data/initialSeedData'
import { isExplicitClassicView, resolveMarketingAttribution } from '../utils/marketingTracker'
import { buildQuickScenarioPresets, resolveInitialPreset } from '../utils/presets'

describe('V3.0 Customer-First Live Bill Showroom & Progressive Disclosure Landing', () => {
  it('bans internal seller episode jargon and surfaces dual-mode live bill + 3-tab progressive disclosure', () => {
    expect(metaHeroSource).not.toContain('1편 핵심')
    expect(metaHeroSource).not.toContain('2편 핵심')
    expect(metaHeroSource).not.toContain('3편 핵심')
    expect(metaHeroSource).not.toContain('릴스 1~3편에서 보신')

    expect(metaHeroSource).toContain('id="mini-benefit-calculator"')
    expect(metaHeroSource).toContain('인기 가전 눌러서 계산')
    expect(metaHeroSource).toContain('내 구독·렌탈료 직접 입력')
    expect(metaHeroSource).toContain('3대 혜택 구조 비교 탭')
    expect(metaHeroSource).toContain('InlineQuickConsultForm')

    expect(inlineFormSource).toContain('id="quick-reserve-form"')
    expect(inlineFormSource).toContain('submitConsultationWriteOnly')
    expect(inlineFormSource).toContain('trackInitiateConsult')
    expect(inlineFormSource).toContain('trackLeadConversion')
  })

  it('transparently computes live effective monthly payment, daily cost anchor, and 120-month 100% principal refund via SpringNumber', () => {
    expect(metaHeroSource).toContain('activeGrossMonthly')
    expect(metaHeroSource).toContain('displayedEffectiveMonthly')
    expect(metaHeroSource).toContain('activeMaturityRefund')
    expect(metaHeroSource).toContain('dailyFeelCost')
    expect(metaHeroSource).toContain('하루 약')
  })

  it('offers low-barrier 3-way consultation method choice (카톡·문자 / 전화 상담 / 매장 방문) + 16px zero-friction fields', () => {
    expect(inlineFormSource).toContain('1. 관심 품목 · 혜택 터치 선택')
    expect(inlineFormSource).toContain('2. 어떻게 비교표를 받아보실까요?')
    expect(inlineFormSource).toContain('카톡·문자 비교표 먼저')
    expect(inlineFormSource).toContain('name="customerName"')
    expect(inlineFormSource).toContain('name="customerPhone"')
    expect(inlineFormSource).toContain('type="tel"')
    expect(inlineFormSource).toContain('inputMode="numeric"')
    expect(inlineFormSource).toContain('name="agreedLegalAndPrivacy"')
  })

  it('splits product card actions into non-scrolling 담기 toggle and 바로 예약 scroll button while adding live KST store pulse', () => {
    expect(metaHeroSource).toContain('<span>담기</span>')
    expect(metaHeroSource).toContain('<span>담김</span>')
    expect(metaHeroSource).toContain('<span>바로 예약</span>')
    expect(metaHeroSource).toContain('onToggleSelectProduct(product.id, term)')
    expect(metaHeroSource).toContain('onConsultProduct(product.id, term)')
    expect(simulatorSource).toContain('getKstStorePulse')
    expect(simulatorSource).toContain('지금 영업 중')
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
