// Shared wire formats. Keep case and prefix rules distinct at validation boundaries.
export const ADDRESS_HEX_PATTERN = /^0x[0-9a-fA-F]{40}$/;
export const ADDRESS_IGNORE_CASE_PATTERN = /^0x[0-9a-f]{40}$/i;
export const CANONICAL_UINT_PATTERN = /^(0|[1-9]\d*)$/;
export const DIGITS_PATTERN = /^\d+$/;
export const HASH_32_PATTERN = /^0x[0-9a-fA-F]{64}$/;
export const HASH_IGNORE_CASE_PATTERN = /^0x[0-9a-f]{64}$/i;
export const HEX_BYTES_PATTERN = /^0x(?:[0-9a-fA-F]{2})*$/;
export const LOWERCASE_ADDRESS_PATTERN = /^0x[0-9a-f]{40}$/;
export const LOWERCASE_HASH_PATTERN = /^0x[0-9a-f]{64}$/;
export const NONEMPTY_HEX_BYTES_PATTERN = /^0x(?:[0-9a-fA-F]{2})+$/;
export const TRAILING_ZEROS_PATTERN = /0+$/;
