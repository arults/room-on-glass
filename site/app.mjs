import { lookupRoom, glassesView } from './room.mjs'

// A real public Hyperliquid address that had an open, measurable trade
// when this page was prepared. It is only pasted when someone asks for
// the example. The glasses stay empty until a lookup runs against the
// official public API.
export const PUBLIC_EXAMPLE = '0x1f0cc30049d07868a33deb21b2531d321867ae89'

const form = document.getElementById('lookup')
const input = document.getElementById('address')
const example = document.getElementById('example')
const submit = form.querySelector('button[type="submit"]')
const glasses = document.getElementById('glasses')
const coinEl = document.getElementById('coin')
const heroEl = document.getElementById('hero')
const barEl = document.getElementById('bar')
const fillEl = document.getElementById('fill')
const closeEl = document.getElementById('close')
const hintEl = document.getElementById('hint')

function render(view, loading = false) {
  glasses.dataset.state = loading ? 'loading' : view.state
  coinEl.textContent = view.coin || ''
  heroEl.textContent = view.hero || '—'
  closeEl.textContent = view.close || ''
  hintEl.textContent = loading ? '' : (view.hint || '')
  const showBar = !loading && view.state === 'ok' && typeof view.bar === 'number'
  barEl.hidden = !showBar
  fillEl.style.width = showBar ? `${Math.round(view.bar * 1000) / 10}%` : '0%'
}

render({ state: 'idle', hero: '—', hint: '' })

form.addEventListener('submit', async (event) => {
  event.preventDefault()
  submit.disabled = true
  render({ state: 'idle', hero: '—', hint: '' }, true)
  try {
    const result = await lookupRoom(input.value)
    render(glassesView(result))
  } catch {
    render({ state: 'unavailable', hero: '—', hint: 'no number' })
  } finally {
    submit.disabled = false
  }
})

example.addEventListener('click', () => {
  input.value = PUBLIC_EXAMPLE
  input.focus()
  form.requestSubmit()
})
