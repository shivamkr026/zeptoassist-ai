// Removes personal details before any text leaves our server or is stored.
const PATTERNS = [
  ['email', /[\w.+-]+@[\w-]+\.[a-z]{2,}(?:\.[a-z]{2,})?/gi],
  ['UPI ID', /\b[\w.-]{2,}@[a-z]{2,}\b/gi],
  ['card number', /\b(?:\d[ -]?){15}\d\b/g],
  ['phone', /(?<!\d)(?:\+?91[ -]?|0)?[6-9]\d{4}[ -]?\d{5}(?!\d)/g],
  ['ID number', /(?<!\d)\d{4}[ -]?\d{4}[ -]?\d{4}(?!\d)/g],
];

export function hidePersonalData(text) {
  let out = String(text), removed = [];
  for (const [label, re] of PATTERNS) {
    out = out.replace(re, () => { removed.push(label); return `[${label} removed]`; });
  }
  return { text: out, removed };
}
