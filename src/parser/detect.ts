const HEADER_LENGTH = 43;
const HEADER_PREFIX = 'reMarkable .lines file, version=';
const VERSION_INDEX = 32;

/**
 * Reads the .rm file header and returns the format version (5 or 6).
 *
 * Both v5 and v6 files start with a 44-byte ASCII header:
 *   "reMarkable .lines file, version=N          "
 * where N is the version digit at index 32.
 *
 * @throws {Error} if the input is truncated, not a reMarkable file, or an unsupported version
 */
export function detectVersion(data: Uint8Array): 5 | 6 {
  if (data.length < HEADER_LENGTH) {
    throw new Error(
      `Truncated input: expected at least ${HEADER_LENGTH} bytes, got ${data.length}`,
    );
  }

  const header = new TextDecoder('ascii').decode(data.slice(0, HEADER_LENGTH));

  if (!header.startsWith(HEADER_PREFIX)) {
    throw new Error('Not a reMarkable .rm file: unrecognised header');
  }

  const versionChar = header[VERSION_INDEX];

  if (versionChar === '6') return 6;
  if (versionChar === '5') return 5;

  throw new Error(`Unsupported reMarkable file version: ${versionChar}`);
}
