export function waitForElement(
  root: ParentNode,
  selector: string,
  timeoutMs: number,
  onFound: (el: HTMLElement) => void,
): () => void {
  const deadline = performance.now() + timeoutMs
  let frame = 0
  const look = () => {
    const el = root.querySelector<HTMLElement>(selector)
    if (el) { onFound(el); return }
    if (performance.now() < deadline) frame = requestAnimationFrame(look)
  }
  frame = requestAnimationFrame(look)
  return () => cancelAnimationFrame(frame)
}
