// @ts-nocheck
// Pure helpers for Room on Glass.
// Status comes only from the official public Hyperliquid info API.
// If the API is down or a needed field is missing, we do not invent a number.

export const INFO_URL = 'https://api.hyperliquid.xyz/info'

export function normalizeAddress(input) {
  if (typeof input !== 'string') return { ok: false, reason: 'missing' }
  const value = input.trim()
  if (!value) return { ok: false, reason: 'missing' }
  if (!/^0x[0-9a-fA-F]{40}$/.test(value)) return { ok: false, reason: 'invalid' }
  return { ok: true, address: '0x' + value.slice(2).toLowerCase() }
}

export function signedSize(szi) {
  const n = Number(szi)
  if (!Number.isFinite(n) || n === 0) return null
  return n
}

export function sideFromSize(szi) {
  const n = signedSize(szi)
  if (n == null) return null
  return n > 0 ? 'up' : 'down'
}

/**
 * Remaining room as a fraction of the current public price.
 * Long (needs price to stay up): (mark - liq) / mark
 * Short (needs price to stay down): (liq - mark) / mark
 * Returns null if the public record does not give enough to compute.
 */
export function roomFraction({ markPx, liquidationPx, side }) {
  const mark = Number(markPx)
  const liq = Number(liquidationPx)
  if (!Number.isFinite(mark) || mark <= 0) return null
  if (!Number.isFinite(liq) || liq <= 0) return null
  if (side === 'up') return (mark - liq) / mark
  if (side === 'down') return (liq - mark) / mark
  return null
}

export function formatPercent(fraction) {
  if (fraction == null || !Number.isFinite(fraction)) return null
  const pct = fraction * 100
  if (pct <= 0) return 'none left'
  if (pct < 0.1) return 'less than 0.1%'
  if (pct < 1) return `about ${pct.toFixed(2)}%`
  if (pct < 10) {
    const rounded = Math.round(pct * 10) / 10
    return Number.isInteger(rounded) ? `about ${rounded}%` : `about ${rounded.toFixed(1)}%`
  }
  return `about ${Math.round(pct)}%`
}

export function formatPrice(px) {
  const n = Number(px)
  if (!Number.isFinite(n) || n <= 0) return null
  if (n >= 1000) return n.toLocaleString('en-US', { maximumFractionDigits: 0 })
  if (n >= 1) return n.toLocaleString('en-US', { maximumFractionDigits: 2 })
  return n.toLocaleString('en-US', { maximumFractionDigits: 6 })
}

export function pickTightestPosition(positions) {
  if (!Array.isArray(positions) || positions.length === 0) return null
  const scored = positions
    .map((p) => ({ position: p, room: p.room }))
    .filter((x) => x.room != null && Number.isFinite(x.room))
  if (scored.length === 0) return null
  scored.sort((a, b) => a.room - b.room)
  return scored[0].position
}

export function positionsFromState(clearinghouseState, mids) {
  const rows = clearinghouseState && Array.isArray(clearinghouseState.assetPositions)
    ? clearinghouseState.assetPositions
    : []
  const out = []
  for (const row of rows) {
    const pos = row && row.position ? row.position : null
    if (!pos) continue
    const coin = typeof pos.coin === 'string' ? pos.coin : null
    const side = sideFromSize(pos.szi)
    if (!coin || !side) continue
    const markPx = mids && mids[coin] != null ? mids[coin] : null
    const liquidationPx = pos.liquidationPx
    const room = roomFraction({ markPx, liquidationPx, side })
    out.push({
      coin,
      side,
      size: pos.szi,
      entryPx: pos.entryPx,
      markPx,
      liquidationPx,
      room,
    })
  }
  return out
}

export function explain(result) {
  if (result.status === 'unavailable') {
    return {
      headline: 'The public number is not available right now.',
      detail: 'Nothing was guessed.',
    }
  }
  if (result.status === 'invalid-address') {
    return {
      headline: 'That address is not a valid public wallet address.',
      detail: 'Enter a 42-character address starting with 0x.',
    }
  }
  if (result.status === 'no-address') {
    return {
      headline: 'No address is set yet.',
      detail: 'Paste a public wallet address on the phone page.',
    }
  }
  if (result.status === 'empty') {
    return {
      headline: 'The public record shows no open trade for this address.',
      detail: 'Nothing was guessed.',
    }
  }
  if (result.status === 'incomplete') {
    return {
      headline: `The public record shows an open ${result.coin} trade, but not enough to measure the room left.`,
      detail: 'A needed public number was missing. Nothing was guessed.',
    }
  }
  const roomWords = formatPercent(result.position.room)
  const closeAt = formatPrice(result.position.liquidationPx)
  const direction = result.position.side === 'up'
    ? 'It would be closed out if the price falls'
    : 'It would be closed out if the price rises'
  const closeLine = closeAt ? `${direction} to about $${closeAt}.` : `${direction}.`
  return {
    headline: `This open ${result.position.coin} trade still has ${roomWords} of room, according to the public record.`,
    detail: closeLine,
  }
}

export async function fetchInfo(type, extra = {}) {
  const response = await fetch(INFO_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ type, ...extra }),
  })
  if (!response.ok) {
    throw new Error(`info ${type} failed: ${response.status}`)
  }
  return response.json()
}

export async function lookupRoom(addressInput, fetcher = fetchInfo) {
  const parsed = normalizeAddress(addressInput)
  if (!parsed.ok && parsed.reason === 'missing') {
    return { status: 'no-address' }
  }
  if (!parsed.ok) {
    return { status: 'invalid-address' }
  }
  try {
    const [state, mids] = await Promise.all([
      fetcher('clearinghouseState', { user: parsed.address }),
      fetcher('allMids'),
    ])
    const positions = positionsFromState(state, mids)
    if (positions.length === 0) {
      return { status: 'empty', address: parsed.address }
    }
    const tightest = pickTightestPosition(positions)
    if (!tightest) {
      const first = positions[0]
      return { status: 'incomplete', address: parsed.address, coin: first.coin, positions }
    }
    return {
      status: 'ok',
      address: parsed.address,
      position: tightest,
      positionCount: positions.length,
      positions,
    }
  } catch {
    return { status: 'unavailable' }
  }
}

export function glassesText(result) {
  if (result.status === 'ok') {
    const roomWords = formatPercent(result.position.room)
    const closeAt = formatPrice(result.position.liquidationPx)
    const direction = result.position.side === 'up' ? 'if the price falls' : 'if the price rises'
    const closeLine = closeAt ? `Would close near $${closeAt}` : 'Close-out price is in the public record'
    const extra = result.positionCount > 1 ? `Tightest of ${result.positionCount} open trades.\n` : ''
    return [
      'Room on Glass',
      '',
      `${result.position.coin} · ${roomWords} room left`,
      closeLine,
      direction + '.',
      extra + 'Public record only.',
      'Not a trade. Not advice.',
      '',
      'Tap refresh · double-tap leave',
    ].filter((line, i, arr) => !(line === '' && arr[i-1] === '')).join('\n')
  }
  const explained = explain(result)
  return [
    'Room on Glass',
    '',
    explained.headline,
    explained.detail,
    '',
    'Public record only.',
    'Not a trade. Not advice.',
    '',
    'Tap refresh · double-tap leave',
  ].join('\n')
}
