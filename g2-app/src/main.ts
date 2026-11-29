import {
  waitForEvenAppBridge,
  TextContainerProperty,
  CreateStartUpPageContainer,
  TextContainerUpgrade,
  OsEventTypeList,
} from '@evenrealities/even_hub_sdk'
import { glassesText, lookupRoom } from './room'

const ADDRESS_KEY = 'roomonglass.address'

function addressFromPage(): string {
  try {
    const href = window.location.href
    console.log('Room on Glass location:', href)
    const params = new URLSearchParams(window.location.search)
    const hash = window.location.hash.startsWith('#') ? window.location.hash.slice(1) : window.location.hash
    const hashParams = new URLSearchParams(hash)
    const fromQuery = params.get('address') || hashParams.get('address')
    if (fromQuery) {
      try { localStorage.setItem(ADDRESS_KEY, fromQuery) } catch { /* ignore */ }
      return fromQuery
    }
  } catch {
    // ignore
  }
  try {
    return localStorage.getItem(ADDRESS_KEY) || ''
  } catch {
    return ''
  }
}

function readAddress(): string {
  return addressFromPage()
}

function writeAddress(value: string) {
  localStorage.setItem(ADDRESS_KEY, value)
}

function eventTypeOf(envelope?: { eventType?: OsEventTypeList }): OsEventTypeList | null {
  if (!envelope) return null
  return envelope.eventType ?? OsEventTypeList.CLICK_EVENT
}

async function paint(bridge: Awaited<ReturnType<typeof waitForEvenAppBridge>>, content: string) {
  await bridge.textContainerUpgrade(
    new TextContainerUpgrade({
      containerID: 1,
      containerName: 'main',
      content,
    }),
  )
}

async function refresh(bridge: Awaited<ReturnType<typeof waitForEvenAppBridge>>) {
  await paint(bridge, 'Room on Glass\n\nChecking the public record…\nNothing is being guessed.')
  const result = await lookupRoom(readAddress())
  await paint(bridge, glassesText(result))
}

function wireCompanionPage() {
  const form = document.getElementById('watch-form') as HTMLFormElement | null
  const input = document.getElementById('watch-address') as HTMLInputElement | null
  const statusEl = document.getElementById('watch-status')
  const previewEl = document.getElementById('watch-preview')
  if (!form || !input || !statusEl || !previewEl) return
  const status = statusEl
  const preview = previewEl

  input.value = readAddress()

  async function showPreview() {
    const result = await lookupRoom(readAddress())
    const text = glassesText(result)
    preview.textContent = text
    if (result.status === 'ok') {
      status.textContent = 'The public record was read. The glasses show the same words.'
    } else if (result.status === 'empty') {
      status.textContent = 'That address is valid, and the public record shows no open trade.'
    } else if (result.status === 'no-address') {
      status.textContent = 'Paste a public wallet address to watch.'
    } else if (result.status === 'invalid-address') {
      status.textContent = 'That does not look like a public wallet address.'
    } else {
      status.textContent = 'The public number is not available right now. Nothing was guessed.'
    }
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault()
    writeAddress(input.value)
    void showPreview()
  })

  void showPreview()
}

wireCompanionPage()

const bridge = await waitForEvenAppBridge()

const mainText = new TextContainerProperty({
  xPosition: 0,
  yPosition: 0,
  width: 576,
  height: 288,
  borderWidth: 0,
  borderColor: 5,
  paddingLength: 4,
  containerID: 1,
  containerName: 'main',
  content: 'Room on Glass\n\nChecking the public record…\nNothing is being guessed.',
  isEventCapture: 1,
})

const result = await bridge.createStartUpPageContainer(
  new CreateStartUpPageContainer({
    containerTotalNum: 1,
    textObject: [mainText],
  }),
)

console.log('Page created:', result === 0 ? 'success' : `failed (${result})`)
await refresh(bridge)

const unsubscribe = bridge.onEvenHubEvent((event) => {
  const sysType = eventTypeOf(event.sysEvent)
  const textType = eventTypeOf(event.textEvent)

  if (sysType === OsEventTypeList.DOUBLE_CLICK_EVENT || textType === OsEventTypeList.DOUBLE_CLICK_EVENT) {
    bridge.shutDownPageContainer(1)
    return
  }

  if (sysType === OsEventTypeList.CLICK_EVENT || textType === OsEventTypeList.CLICK_EVENT) {
    void refresh(bridge)
    return
  }

  if (sysType === OsEventTypeList.SYSTEM_EXIT_EVENT || sysType === OsEventTypeList.ABNORMAL_EXIT_EVENT) {
    unsubscribe()
  }
})
