const MAC_ADDRESS_PATTERN = /^([0-9A-F]{2}:){5}[0-9A-F]{2}$/

export function normalizeMacAddress(value: string) {
  return value.trim().replaceAll('-', ':').toUpperCase()
}

export function isValidMacAddress(value: string) {
  return MAC_ADDRESS_PATTERN.test(value)
}
