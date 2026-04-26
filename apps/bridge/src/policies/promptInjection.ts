/**
 * Sensitive field detection for captured payloads.
 * Rejects payloads that contain cookies, session tokens, passwords,
 * localStorage/sessionStorage data, or other browser secrets.
 */

const SENSITIVE_PATTERNS = [
  /cookie/i,
  /session[_-]?token/i,
  /session[_-]?id/i,
  /password/i,
  /passwd/i,
  /secret/i,
  /access[_-]?token/i,
  /refresh[_-]?token/i,
  /api[_-]?key/i,
  /authorization/i,
  /localStorage/i,
  /sessionStorage/i,
  /csrf/i,
  /xsrf/i,
];

/**
 * Recursively checks if a payload object contains sensitive field names.
 */
export function containsSensitiveFields(payload: unknown, depth = 0): boolean {
  // Prevent excessive recursion
  if (depth > 10) return false;

  if (payload === null || payload === undefined) return false;

  if (typeof payload === 'string') {
    // Check if the string itself looks like it contains sensitive data patterns
    return false; // We only check field names, not values for raw text
  }

  if (Array.isArray(payload)) {
    return payload.some(item => containsSensitiveFields(item, depth + 1));
  }

  if (typeof payload === 'object') {
    for (const key of Object.keys(payload as Record<string, unknown>)) {
      if (SENSITIVE_PATTERNS.some(pattern => pattern.test(key))) {
        return true;
      }
      if (containsSensitiveFields((payload as Record<string, unknown>)[key], depth + 1)) {
        return true;
      }
    }
  }

  return false;
}
