// The caller supplies the same filtered channels and amount check as the checkout UI.
export function resolveCheckoutChannel<T extends { id: number }>(options: {
  channels: readonly T[]
  current: number | null
  manual: boolean
  defaultId?: number
  selectFirstWhenUnset?: boolean
  online: boolean
  disabled: (channel: T) => boolean
}): number | null {
  const { channels, current, manual, defaultId, online, disabled } = options
  if (!online) return null
  // Only opt in when no default was configured. A blocked default or expired manual
  // choice must never silently switch the customer to another payment provider.
  if (options.selectFirstWhenUnset && !manual && !defaultId) {
    const first = channels.find(item => Number(item.id) > 0 && !disabled(item))
    return first ? Number(first.id) : null
  }
  const id = manual ? current : defaultId
  if (!id) return null
  const channel = channels.find(item => Number(item.id) === id)
  return channel && !disabled(channel) ? id : null
}
