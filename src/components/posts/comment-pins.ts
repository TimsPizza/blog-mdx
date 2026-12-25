export type PinPosition = { id: number; top: number };
export type PinGroup<T extends PinPosition> = { top: number; pins: T[] };

// Compare with the first pin rather than the previous pin. Otherwise a long
// chain of barely overlapping comments collapses into one unreachable group.
export function clusterPins<T extends PinPosition>(
  positions: T[],
  mobile: boolean,
  previous: PinGroup<PinPosition>[] = [],
) {
  const membership = new Map<number, number>();
  previous.forEach(({ pins }, i) => {
    for (const pin of pins) membership.set(pin.id, i);
  });
  const groups: PinGroup<T>[] = [];
  for (const pin of [...positions].sort((a, b) => a.top - b.top || a.id - b.id)) {
    const last = groups.at(-1);
    const together =
      last && membership.has(pin.id) && membership.get(pin.id) === membership.get(last.pins[0].id);
    const spacing = (mobile ? 48 : 40) + (together ? 8 : 0);
    if (last && pin.top - last.top < spacing) last.pins.push(pin);
    else groups.push({ top: pin.top, pins: [pin] });
  }
  return groups;
}
