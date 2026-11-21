/**
 * Toggles a valueless boolean HTML attribute (`data-*`) on an optional element.
 */
export function toggleBoolAttr(
  el: HTMLElement | null | undefined,
  attr: string,
  active: boolean,
): void {
  if (!el) return;
  if (active) el.setAttribute(attr, "true");
  else el.removeAttribute(attr);
}

const UNSET = Symbol("unset");

/**
 * Caches the last applied value and invokes `apply` only on transitions,
 * avoiding redundant DOM attribute/style writes on scroll ticks.
 */
export function createLatch<T>(
  apply: (value: T) => void,
  initialValue: T | typeof UNSET = UNSET,
): (next: T) => void {
  let last: T | typeof UNSET = initialValue;

  return (next: T) => {
    if (last !== UNSET && next === last) return;
    last = next;
    apply(next);
  };
}
