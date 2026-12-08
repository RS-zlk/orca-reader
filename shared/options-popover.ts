/** A non-modal options panel with native tab order and predictable dismissal. */
export function setupOptionsPopover(button: HTMLButtonElement, panel: HTMLElement): void {
  const close = (restoreFocus: boolean): void => {
    if (panel.hidden) return
    panel.hidden = true
    button.setAttribute('aria-expanded', 'false')
    if (restoreFocus) button.focus()
  }
  button.addEventListener('click', () => {
    if (!panel.hidden) { close(false); return }
    panel.hidden = false
    button.setAttribute('aria-expanded', 'true')
    panel.querySelector<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled)')?.focus()
  })
  document.addEventListener('pointerdown', event => {
    const target = event.target
    if (target instanceof Node && !panel.contains(target) && !button.contains(target)) close(false)
  })
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || panel.hidden) return
    event.preventDefault()
    event.stopImmediatePropagation()
    close(true)
  }, true)
}
