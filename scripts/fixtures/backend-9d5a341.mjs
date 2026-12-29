export function makeBaseBackendSnapshot(nowIso = new Date().toISOString()) {
  return {
    timestamp: nowIso,
    spot: 25383.5,
    expiry: '2026-12-29',
    dte: 1,
    bias: 'BULLISH',
    ivRegime: 'NORMAL',
    confidence: 78,
    signalQuality: 78,
    support: { strike: 25300, peOI: 18943200 },
    resistance: { strike: 25450, ceOI: 22410000 },
    expectedMove: { points: 140, low: 25245, high: 25525 },
    alphas: [
      { strike: 25350, ceOI: 12456700, peOI: 18943200, ceDelta: 0.54, peDelta: -0.46, ceIV: 13.4, peIV: 14.1, ceTheta: -11.2, ceVega: 9.8 },
      { strike: 25400, ceOI: 22410000, peOI: 15200000, ceDelta: 0.48, peDelta: -0.52, ceIV: 13.2, peIV: 13.9, ceTheta: -10.5, ceVega: 9.5 }
    ],
    market: {
      phase: 'OPEN',
      spotPrice: 25383.5,
      expiryDate: '2026-12-29',
      daysToExpiry: 1,
      volatilityRegime: 'NORMAL',
      chartIntelligence: {
        verdict: 'BULLISH',
        previousDay: { high: 25420, low: 25240, close: 25300 },
        story: {
          headline: 'Opening range reclaimed above VWAP.',
          points: ['Buyers holding 25,365 ORB high above VWAP.']
        },
        participation: { state: 'ABOVE_RECENT_AVERAGE', relativeVolume: 1.24 }
      },
      context: {
        sessionHigh: 25410,
        sessionLow: 25305,
        sessionChangePct: 0.36
      }
    }
  };
}

export function makeBackend9d5a341Fixtures(nowIso = new Date().toISOString()) {
  const base = (overrides = {}) => ({
    ...makeBaseBackendSnapshot(nowIso),
    ...overrides
  });

  const longCallLegs = {
    single: true,
    buyLeg: {
      contractId: 'NIFTY 29 DEC 25350 CE',
      strike: 25350,
      type: 'CE',
      ask: 112.5,
      bid: 111.5,
      premium: '112.00'
    },
    entry: '112.00',
    stopLoss: '84.20',
    target: '148.00',
    slBasis: 'ORB low 25335',
    targetBasis: 'EM high 25490',
    lotSize: 75,
    legDelta: 0.54
  };

  const longCallRisk = {
    status: 'READY',
    model: 'STRUCTURE_DELTA',
    entryPremium: 112.0,
    stop: {
      type: 'PREMIUM',
      value: 84.2,
      underlying: 25335,
      basis: 'ORB low 25335',
      rule: 'Exit if option premium reaches structural stop or underlying invalidation breaches.'
    },
    target1: {
      type: 'PREMIUM',
      value: 148.0,
      underlying: 25490,
      basis: 'EM high 25490',
      rule: 'Take partial profit at the first structural objective.'
    },
    target2: {
      type: 'PREMIUM',
      value: 175.5,
      underlying: 25560,
      basis: 'CE wall 25560',
      rule: 'Exit remaining position at the second structural objective.'
    },
    rrTarget1: 1.25,
    rrTarget2: 2.23,
    maxHoldMinutes: 90
  };

  return {
    READY_TO_EXECUTE: base({
      decision: {
        strategy: 'LONG_CALL',
        action: 'BUY',
        setupQualified: true,
        blockers: [],
        waitReason: null,
        tradeLegs: longCallLegs,
        entry: {
          status: 'READY_TO_ENTER',
          displayState: 'BUY_NOW',
          triggerStatus: 'READY_TO_ENTER',
          triggerReady: true,
          priceReady: true,
          liquidityReady: true,
          type: 'PREMIUM_ZONE',
          trigger: 'Anchored bullish trigger around ORB_HIGH 25365.',
          reason: 'Trigger, executable price, and liquidity are acceptable.',
          execution: { status: 'PRICE_OK', executable: true, current: 112.5, acceptableMax: 118.13, acceptableMin: null },
          premium: { available: true, type: 'PREMIUM_DEBIT', current: 112.5, acceptableMax: 118.13, doNotChaseAbove: 118.13 },
          liquidity: { ok: true, reason: 'LIQUID', maxSpreadPct: 0.89 },
          timing: { validForMinutes: 10, maxHoldMinutes: 90 },
          invalidation: ['Spot breaks below structural invalidation 25335'],
          evidence: {
            reclaim: true,
            momentum: true,
            triggerBasis: 'ORB_BREAKOUT',
            anchorName: 'ORB_HIGH',
            anchorLevel: 25365,
            invalidationLevel: 25335,
            extensionPoints: 18.5,
            maxExtensionPoints: 75,
            exhausted: false,
            falseBreakGuarded: false,
            vwapPullback: false
          },
          snapshot: { spot: 25383.5, support: 25300, resistance: 25450, invalidationLevel: 25335 }
        },
        risk: longCallRisk,
        position: { status: 'READY' },
        orchestration: {
          status: 'READY_TO_EXECUTE',
          executionAllowed: true,
          blockers: [],
          summary: 'All decision gates are satisfied.'
        },
        signalTier: { tier: 'A', executionAllowed: true, failedGates: [] },
        researchCandidatePlans: {
          plans: {
            A: { available: true, executionAllowed: true, backendStatus: 'READY_TO_EXECUTE', strategy: 'LONG_CALL', description: 'ORB breakout contract', legs: { buyLeg: longCallLegs.buyLeg } },
            B: { available: false, strategy: 'LONG_CALL', legs: {} },
            C: { available: false, strategy: 'LONG_CALL', legs: {} }
          }
        }
      }
    }),

    WAIT_FOR_TRIGGER: base({
      bias: 'BEARISH',
      decision: {
        strategy: 'LONG_PUT',
        action: 'SETUP_FORMING',
        setupQualified: true,
        blockers: ['ENTRY_TRIGGER_NOT_CONFIRMED'],
        waitReason: 'Recent sweep/rejection or bullish counter-trend; wait for clean bearish acceptance.',
        tradeLegs: {
          single: true,
          buyLeg: { contractId: 'NIFTY 29 DEC 25400 PE', strike: 25400, type: 'PE', ask: 105.0, bid: 104.2, premium: '104.60' },
          entry: '104.60',
          stopLoss: '72.40',
          target: '142.00',
          slBasis: 'Structure invalidation 25360',
          targetBasis: 'EM low 25245',
          lotSize: 75,
          legDelta: 0.49
        },
        entry: {
          status: 'WAIT_FOR_TRIGGER',
          displayState: 'PRICE_OK_WAITING_TRIGGER',
          triggerStatus: 'WAIT_FOR_TRIGGER',
          triggerReady: false,
          priceReady: true,
          liquidityReady: true,
          type: 'PREMIUM_ZONE',
          trigger: 'Anchored bearish trigger around ORB_LOW 25310.',
          reason: 'Wait for an anchored structure breakdown or VWAP pullback with negative momentum.',
          execution: { status: 'PRICE_OK', executable: true, current: 105.0, acceptableMax: 110.25 },
          premium: { available: true, type: 'PREMIUM_DEBIT', current: 105.0, acceptableMax: 110.25, doNotChaseAbove: 110.25 },
          liquidity: { ok: true, reason: 'LIQUID', maxSpreadPct: 0.76 },
          timing: { validForMinutes: null, maxHoldMinutes: 90 },
          invalidation: ['Spot reclaims above structural invalidation 25360'],
          evidence: {
            breakdown: false,
            momentum: false,
            triggerBasis: 'VWAP_PULLBACK',
            anchorName: 'ORB_LOW',
            anchorLevel: 25310,
            invalidationLevel: 25360,
            extensionPoints: 0,
            maxExtensionPoints: 70,
            exhausted: false,
            falseBreakGuarded: true,
            vwapPullback: true
          },
          snapshot: { spot: 25383.5, support: 25300, resistance: 25450, invalidationLevel: 25360 }
        },
        risk: {
          status: 'READY',
          model: 'STRUCTURE_DELTA',
          entryPremium: 104.6,
          stop: { type: 'PREMIUM', value: 72.4, underlying: 25360, basis: 'Structure invalidation 25360' },
          target1: { type: 'PREMIUM', value: 142.0, underlying: 25245, basis: 'EM low 25245' },
          target2: { type: 'PREMIUM', value: 168.5, underlying: 25180, basis: 'PE wall 25180' },
          rrTarget1: 1.16,
          rrTarget2: 1.98,
          maxHoldMinutes: 90
        },
        position: { status: 'READY' },
        orchestration: {
          status: 'WAIT_FOR_TRIGGER',
          executionAllowed: false,
          blockers: ['ENTRY_TRIGGER_NOT_CONFIRMED'],
          summary: 'One or more decision gates are not satisfied; no execution should occur.'
        },
        signalTier: { tier: 'B', executionAllowed: false, failedGates: ['TRIGGER'] }
      }
    }),

    WAIT_FOR_PRICE: base({
      decision: {
        strategy: 'LONG_CALL',
        action: 'SETUP_FORMING',
        setupQualified: true,
        tradeLegs: longCallLegs,
        entry: {
          status: 'WAIT_FOR_PRICE',
          displayState: 'TRIGGER_HIT_PRICE_BAD',
          triggerReady: true,
          priceReady: false,
          liquidityReady: true,
          trigger: 'Anchored bullish trigger around VWAP 25372.',
          reason: 'Premium is above the do-not-chase ceiling.',
          execution: { status: 'PRICE_TOO_HIGH', executable: false, current: 129.0, acceptableMax: 118.13 },
          premium: { available: true, type: 'PREMIUM_DEBIT', current: 129.0, acceptableMax: 118.13, doNotChaseAbove: 118.13 },
          liquidity: { ok: true, reason: 'LIQUID', maxSpreadPct: 0.9 },
          timing: { validForMinutes: 8, maxHoldMinutes: 90 },
          evidence: {
            triggerBasis: 'VWAP_PULLBACK',
            anchorName: 'VWAP',
            anchorLevel: 25372,
            invalidationLevel: 25335,
            extensionPoints: 42.5,
            maxExtensionPoints: 40,
            exhausted: true,
            falseBreakGuarded: false,
            vwapPullback: true
          }
        },
        risk: longCallRisk,
        position: { status: 'READY' },
        orchestration: {
          status: 'WAIT_FOR_PRICE',
          executionAllowed: false,
          blockers: ['ENTRY_PRICE_NOT_ACCEPTABLE'],
          summary: 'One or more decision gates are not satisfied; no execution should occur.'
        },
        signalTier: { tier: 'B', executionAllowed: false, failedGates: ['PRICE'] }
      }
    }),

    WAIT_FOR_LIQUIDITY: base({
      decision: {
        strategy: 'LONG_CALL',
        action: 'SETUP_FORMING',
        setupQualified: true,
        tradeLegs: longCallLegs,
        entry: {
          status: 'WAIT_FOR_LIQUIDITY',
          displayState: 'TRIGGER_HIT_LIQUIDITY_BAD',
          triggerReady: true,
          priceReady: true,
          liquidityReady: false,
          trigger: 'Anchored bullish trigger around ORB_HIGH 25365.',
          reason: 'Trigger and price are valid, but bid/ask liquidity is not acceptable.',
          execution: { status: 'PRICE_OK', executable: true, current: 112.5, acceptableMax: 118.13 },
          premium: { available: true, type: 'PREMIUM_DEBIT', current: 112.5, acceptableMax: 118.13, doNotChaseAbove: 118.13 },
          liquidity: { ok: false, reason: 'SPREAD_TOO_WIDE', maxSpreadPct: 14.5 },
          timing: { validForMinutes: 10, maxHoldMinutes: 90 },
          evidence: {
            triggerBasis: 'ORB_BREAKOUT',
            anchorName: 'ORB_HIGH',
            anchorLevel: 25365,
            invalidationLevel: 25335,
            extensionPoints: 18.5,
            maxExtensionPoints: 75,
            exhausted: false,
            falseBreakGuarded: false,
            vwapPullback: false
          }
        },
        risk: longCallRisk,
        position: { status: 'READY' },
        orchestration: {
          status: 'WAIT_FOR_LIQUIDITY',
          executionAllowed: false,
          blockers: ['ENTRY_LIQUIDITY_NOT_ACCEPTABLE'],
          summary: 'One or more decision gates are not satisfied; no execution should occur.'
        },
        signalTier: { tier: 'B', executionAllowed: false, failedGates: ['LIQUIDITY'] }
      }
    }),

    POSITION_BLOCKED: base({
      decision: {
        strategy: 'LONG_CALL',
        action: 'SETUP_FORMING',
        setupQualified: true,
        tradeLegs: longCallLegs,
        entry: {
          status: 'READY_TO_ENTER',
          triggerReady: true,
          priceReady: true,
          liquidityReady: true,
          trigger: 'Anchored bullish trigger around ORB_HIGH 25365.',
          reason: 'Trigger, executable price, and liquidity are acceptable.',
          execution: { status: 'PRICE_OK', executable: true, current: 112.5, acceptableMax: 118.13 },
          premium: { available: true, type: 'PREMIUM_DEBIT', current: 112.5, acceptableMax: 118.13 },
          liquidity: { ok: true, reason: 'LIQUID', maxSpreadPct: 0.89 },
          timing: { validForMinutes: 10, maxHoldMinutes: 90 },
          evidence: {
            triggerBasis: 'ORB_BREAKOUT',
            anchorName: 'ORB_HIGH',
            anchorLevel: 25365,
            invalidationLevel: 25335,
            extensionPoints: 18.5,
            maxExtensionPoints: 75,
            exhausted: false,
            falseBreakGuarded: false,
            vwapPullback: false
          }
        },
        risk: longCallRisk,
        position: {
          status: 'BLOCKED',
          reason: 'Daily loss allowance is exhausted or reserved by open trades.'
        },
        orchestration: {
          status: 'POSITION_BLOCKED',
          executionAllowed: false,
          blockers: ['POSITION_SIZE_BLOCKED'],
          summary: 'One or more decision gates are not satisfied; no execution should occur.'
        },
        signalTier: { tier: 'C', executionAllowed: false, failedGates: ['POSITION'] }
      }
    }),

    MARKET_CLOSED: base({
      spot: 25274.85,
      dte: 0,
      bias: 'BEARISH',
      ivRegime: 'HIGH',
      confidence: 39,
      signalQuality: 39,
      support: { strike: 25100, peOI: 11999065 },
      resistance: { strike: 25400, ceOI: 11197875 },
      market: {
        phase: 'CLOSED',
        spotPrice: 25274.85,
        expiryDate: '2026-12-29',
        daysToExpiry: 0,
        volatilityRegime: 'HIGH',
        chartIntelligence: { verdict: 'BEARISH', previousDay: { high: 25420, low: 25240, close: 25300 }, story: { headline: 'Session closed below VWAP.', points: [] } },
        context: { sessionHigh: 25410, sessionLow: 25250, sessionChangePct: -0.25 }
      },
      decision: {
        strategy: 'LONG_PUT',
        action: 'NO_TRADE',
        setupQualified: false,
        blockers: ['INCOMPLETE_LEGS', 'MARKET_NOT_OPEN'],
        waitReason: 'No qualified trade structure.',
        tradeLegs: null,
        entry: { status: 'NO_ENTRY', type: 'NONE', reason: 'No qualified trade structure.' },
        risk: { status: 'UNAVAILABLE', reason: 'No qualified trade structure.' },
        position: { status: 'UNAVAILABLE', reason: 'No qualified trade structure.' },
        orchestration: {
          status: 'MARKET_CLOSED',
          executionAllowed: false,
          blockers: ['INCOMPLETE_LEGS', 'MARKET_NOT_OPEN', 'ENTRY_UNAVAILABLE', 'RISK_NOT_READY', 'POSITION_SIZE_UNAVAILABLE'],
          summary: 'One or more decision gates are not satisfied; no execution should occur.'
        },
        signalTier: { tier: 'OBSERVING', executionAllowed: false, failedGates: ['SETUP', 'TRIGGER', 'PRICE', 'LIQUIDITY', 'RISK', 'POSITION', 'MARKET'] }
      }
    }),

    NO_TRADE: base({
      // Deliberately high confidence/tier A/BULLISH to prove UI never infers READY from score/tier/bias
      confidence: 96,
      signalQuality: 96,
      bias: 'BULLISH',
      decision: {
        strategy: 'WAIT',
        action: 'BUY',
        setupQualified: false,
        blockers: ['NO_STRATEGY'],
        waitReason: 'No strategy edge at current readings.',
        tradeLegs: null,
        entry: { status: 'NO_ENTRY', type: 'NONE', reason: 'No qualified trade structure.' },
        risk: { status: 'UNAVAILABLE', reason: 'No qualified trade structure.' },
        position: { status: 'UNAVAILABLE', reason: 'No qualified trade structure.' },
        orchestration: {
          status: 'NO_TRADE',
          executionAllowed: false,
          blockers: ['NO_STRATEGY'],
          summary: 'One or more decision gates are not satisfied; no execution should occur.'
        },
        signalTier: { tier: 'A', executionAllowed: false, failedGates: ['STRATEGY'] }
      }
    }),

    BULL_PUT_SPREAD: base({
      ivRegime: 'HIGH',
      decision: {
        strategy: 'BULL_PUT_SPREAD',
        action: 'BUY',
        setupQualified: true,
        tradeLegs: {
          sellLeg: { contractId: 'NIFTY 29 DEC 25300 PE', strike: 25300, type: 'PE', bid: 78.0, ask: 79.0, premium: '78.50' },
          buyLeg: { contractId: 'NIFTY 29 DEC 25200 PE', strike: 25200, type: 'PE', bid: 35.5, ask: 36.5, premium: '36.00' },
          netCredit: '42.50',
          netCreditRupees: 3188,
          maxProfit: '42.50',
          maxProfitRupees: 3188,
          maxLoss: '57.50',
          maxLossRupees: 4313,
          breakeven: '25258',
          rrr: '0.74',
          pop: 68,
          lotSize: 75
        },
        entry: {
          status: 'READY_TO_ENTER',
          triggerReady: true,
          priceReady: true,
          liquidityReady: true,
          trigger: 'Spot is holding support with bullish confirmation.',
          reason: 'Price and directional evidence are aligned.',
          execution: { status: 'PRICE_OK', executable: true, current: 41.5, acceptableMin: 39.43, acceptableMax: null },
          premium: { available: true, type: 'NET_CREDIT', current: 41.5, acceptableMin: 39.43, doNotChaseBelow: 39.43 },
          liquidity: { ok: true, reason: 'LIQUID', maxSpreadPct: 2.74 },
          timing: { validForMinutes: 15, maxHoldMinutes: 120 },
          evidence: { aboveShort: true, supportHold: true, bullishConfirmation: true }
        },
        risk: {
          status: 'READY',
          model: 'DEFINED_RISK_CREDIT',
          entryCredit: 42.5,
          maxLossPoints: 57.5,
          stop: { type: 'SPREAD_DEBIT', value: 71.25, rule: 'Exit if the spread debit reaches the defined-risk management stop.' },
          target1: { type: 'SPREAD_DEBIT', value: 21.25, profitPoints: 21.25, rule: 'Take partial profit after 50% of entry credit has been captured.' },
          target2: { type: 'SPREAD_DEBIT', value: 10.63, profitPoints: 31.88, rule: 'Exit remaining risk after 75% of entry credit has been captured.' },
          rrTarget1: 0.74,
          rrTarget2: 1.11,
          breakeven: { value: 25258 },
          maxHoldMinutes: 120
        },
        position: { status: 'READY' },
        orchestration: {
          status: 'READY_TO_EXECUTE',
          executionAllowed: true,
          blockers: [],
          summary: 'All decision gates are satisfied.'
        },
        signalTier: { tier: 'A', executionAllowed: true, failedGates: [] }
      }
    })
  };
}
