import { test } from 'node:test'
import assert from 'node:assert/strict'
import { setupOptionsPopover } from '../shared/options-popover.ts'

test('options open with focus and dismiss on outside pointer or Escape', () => {
  const docListeners = new Map<string, EventListener>()
  const oldDocument = globalThis.document
  const oldNode = globalThis.Node
  class FakeNode {
    hidden = true
    attrs: Record<string, string> = {}
    listeners = new Map<string, () => void>()
    focused = false
    child: FakeNode | null = null
    setAttribute(name: string, value: string) { this.attrs[name] = value }
    addEventListener(name: string, listener: () => void) { this.listeners.set(name, listener) }
    querySelector() { return this.child }
    contains(target: FakeNode) { return target === this || target === this.child }
    focus() { this.focused = true }
  }
  Object.assign(globalThis, { Node: FakeNode, document: { addEventListener(name: string, listener: EventListener) { docListeners.set(name, listener) } } })
  try {
    const button = new FakeNode(), panel = new FakeNode(), control = new FakeNode()
    panel.child = control
    setupOptionsPopover(button as unknown as HTMLButtonElement, panel as unknown as HTMLElement)
    button.listeners.get('click')!()
    assert.equal(panel.hidden, false)
    assert.equal(button.attrs['aria-expanded'], 'true')
    assert.equal(control.focused, true)
    docListeners.get('pointerdown')!({ target: control } as unknown as Event)
    assert.equal(panel.hidden, false)
    docListeners.get('pointerdown')!({ target: new FakeNode() } as unknown as Event)
    assert.equal(panel.hidden, true)
    button.listeners.get('click')!()
    let stopped = false
    docListeners.get('keydown')!({ key: 'Escape', preventDefault() {}, stopImmediatePropagation() { stopped = true } } as unknown as Event)
    assert.equal(stopped, true)
    assert.equal(panel.hidden, true)
    assert.equal(button.attrs['aria-expanded'], 'false')
    assert.equal(button.focused, true)
  } finally {
    Object.assign(globalThis, { document: oldDocument, Node: oldNode })
  }
})
