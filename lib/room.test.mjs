import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  normalizeAddress,
  roomFraction,
  formatPercent,
  pickTightestPosition,
  positionsFromState,
  lookupRoom,
  glassesText,
  explain,
} from './room.mjs'

test('normalizeAddress accepts a checksum address and lowercases it', () => {
  const out = normalizeAddress('  0xAbcDef0123456789AbcDef0123456789AbcDef01  ')
  assert.equal(out.ok, true)
  assert.equal(out.address, '0xabcdef0123456789abcdef0123456789abcdef01')
})

test('normalizeAddress refuses missing or short values', () => {
  assert.equal(normalizeAddress('').ok, false)
  assert.equal(normalizeAddress('0x123').ok, false)
  assert.equal(normalizeAddress('not-an-address').ok, false)
})

test('roomFraction is fail-closed when mark or liquidation price is missing', () => {
  assert.equal(roomFraction({ markPx: '100', liquidationPx: null, side: 'up' }), null)
  assert.equal(roomFraction({ markPx: '0', liquidationPx: '90', side: 'up' }), null)
  assert.equal(roomFraction({ markPx: '100', liquidationPx: '90', side: 'sideways' }), null)
})

test('a long still has 10% room when mark is 100 and close-out is 90', () => {
  assert.equal(roomFraction({ markPx: '100', liquidationPx: '90', side: 'up' }), 0.1)
})

test('a short still has 10% room when mark is 100 and close-out is 110', () => {
  assert.equal(roomFraction({ markPx: '100', liquidationPx: '110', side: 'down' }), 0.1)
})

test('a long with the price already at or below the close-out price has no room left', () => {
  assert.equal(roomFraction({ markPx: '90', liquidationPx: '90', side: 'up' }), 0)
  assert.ok(roomFraction({ markPx: '80', liquidationPx: '90', side: 'up' }) < 0)
  assert.equal(formatPercent(0), 'none left')
})

test('pickTightestPosition returns the open trade with the least room', () => {
  const pick = pickTightestPosition([
    { coin: 'BTC', room: 0.4 },
    { coin: 'ETH', room: 0.05 },
    { coin: 'SOL', room: 0.2 },
  ])
  assert.equal(pick.coin, 'ETH')
})

test('pickTightestPosition ignores rows that cannot be measured', () => {
  assert.equal(pickTightestPosition([{ coin: 'ETH', room: null }]), null)
})

test('positionsFromState maps a long from the official clearinghouse shape', () => {
  const positions = positionsFromState(
    {
      assetPositions: [
        { position: { coin: 'ETH', szi: '1.25', entryPx: '3000', liquidationPx: '2700' } },
      ],
    },
    { ETH: '3000' },
  )
  assert.equal(positions.length, 1)
  assert.equal(positions[0].coin, 'ETH')
  assert.equal(positions[0].side, 'up')
  assert.equal(positions[0].room, 0.1)
})

test('lookupRoom is fail-closed when the fetcher throws', async () => {
  const result = await lookupRoom(
    '0xabcdef0123456789abcdef0123456789abcdef01',
    async () => {
      throw new Error('network down')
    },
  )
  assert.equal(result.status, 'unavailable')
  const text = glassesText(result)
  assert.match(text, /not available/i)
  assert.match(text, /Nothing was guessed/)
  assert.doesNotMatch(text, /about \d/)
})

test('lookupRoom reports an empty public record without inventing a trade', async () => {
  const result = await lookupRoom(
    '0xabcdef0123456789abcdef0123456789abcdef01',
    async (type) => (type === 'clearinghouseState' ? { assetPositions: [] } : {}),
  )
  assert.equal(result.status, 'empty')
  assert.match(explain(result).headline, /no open trade/)
})

test('lookupRoom returns the tightest of several open trades', async () => {
  const result = await lookupRoom(
    '0xabcdef0123456789abcdef0123456789abcdef01',
    async (type) => {
      if (type === 'allMids') return { ETH: '3000', BTC: '100000' }
      return {
        assetPositions: [
          { position: { coin: 'ETH', szi: '1', liquidationPx: '2700' } },
          { position: { coin: 'BTC', szi: '-0.2', liquidationPx: '105000' } },
        ],
      }
    },
  )
  assert.equal(result.status, 'ok')
  assert.equal(result.position.coin, 'BTC')
  assert.match(explain(result).headline, /BTC/)
  assert.match(explain(result).headline, /about 5%/)
})

test('glasses text always includes the honesty lines', () => {
  const text = glassesText({ status: 'ok', positionCount: 2, position: { coin: 'ETH', side: 'up', room: 0.12, liquidationPx: '2800' } })
  assert.match(text, /Room on Glass/)
  assert.match(text, /[Pp]ublic record/)
  assert.match(text, /Not a trade/)
  assert.match(text, /Not advice/)
  assert.match(text, /Tightest of 2/)
})
