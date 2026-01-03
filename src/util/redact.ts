const DEFAULT_PATTERNS: RegExp[] = [
  /sk-[A-Za-z0-9_-]{16,}/g,
  /AIza[0-9A-Za-z_-]{35}/g,
  /(?<=Bearer\s)[A-Za-z0-9._-]+/g,
  /(?<=apikey=)[A-Za-z0-9._-]+/gi,
];

export type RedactionResult = {
  redacted: string;
  wasRedacted: boolean;
};

export function redactSecrets(input: string, patterns: RegExp[] = DEFAULT_PATTERNS): RedactionResult {
  let redacted = input;
  let wasRedacted = false;

  for (const pattern of patterns) {
    const next = redacted.replace(pattern, "[REDACTED]");
    if (next !== redacted) {
      wasRedacted = true;
      redacted = next;
    }
  }

  return { redacted, wasRedacted };
}
