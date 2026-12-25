// Guardrail: an AI answer may only contain numbers that exist in the data we gave it.
// If the AI "invents" a number, we throw its answer away.

// All numbers found in a piece of text, e.g. "45 off 30 (2.5 overs)" -> ["45","30","2.5"].
export function extractNumbers(text: string): string[] {
  return text.match(/\d+(?:\.\d+)?/g) ?? [];
}

// True if every number in `answer` also appears somewhere in `data`.
export function onlyUsesKnownNumbers(answer: string, data: unknown): boolean {
  const known = new Set(extractNumbers(JSON.stringify(data)));
  return extractNumbers(answer).every((n) => known.has(n));
}
