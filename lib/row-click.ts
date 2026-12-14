const OWN_ACTION = 'a, button, input, select, textarea, label, summary, [role="button"]'

type RowClick = {
  target: EventTarget | null
  metaKey: boolean
  ctrlKey: boolean
  shiftKey: boolean
  altKey: boolean
}

/**
 * Whether a click on a clickable row runs the row action. It does not when the click landed on a
 * control with its own action, carries a modifier key, or ends a text selection.
 */
export function opensRow(click: RowClick, selectedText = globalThis.getSelection?.()?.toString() ?? ''): boolean {
  if (click.metaKey || click.ctrlKey || click.shiftKey || click.altKey) return false
  if (selectedText) return false
  const target = click.target as Partial<Element> | null
  return !target?.closest?.(OWN_ACTION)
}
