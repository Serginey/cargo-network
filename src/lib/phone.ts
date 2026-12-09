// Phone numbers: we only accept Rwanda, Tanzania, Kenya, Uganda and DRC.
export const COUNTRIES = [
  { code: "RW", dial: "250", nationalLength: [9] },
  { code: "TZ", dial: "255", nationalLength: [9] },
  { code: "KE", dial: "254", nationalLength: [9] },
  { code: "UG", dial: "256", nationalLength: [9] },
  { code: "CD", dial: "243", nationalLength: [9] },
] as const;

export type CountryCode = (typeof COUNTRIES)[number]["code"];

/**
 * Normalise what a person types into +E.164, or return null.
 * `defaultDial` is used when the number is typed locally (e.g. 0788123456).
 */
export function normalizePhone(input: string, defaultDial: string): string | null {
  let digits = input.replace(/[\s\-().]/g, "");
  if (digits.startsWith("00")) digits = "+" + digits.slice(2);
  if (!/^\+?\d+$/.test(digits)) return null;

  let full: string;
  if (digits.startsWith("+")) {
    full = digits.slice(1);
  } else if (digits.startsWith("0")) {
    full = defaultDial + digits.slice(1);
  } else if (digits.length === 9) {
    // typed without the leading 0 or country code, e.g. 788123456
    full = defaultDial + digits;
  } else {
    full = digits;
  }

  const country = COUNTRIES.find((c) => full.startsWith(c.dial));
  if (!country) return null;
  const national = full.slice(country.dial.length);
  if (!/^[1-9]\d+$/.test(national)) return null;
  if (!(country.nationalLength as readonly number[]).includes(national.length)) return null;
  return "+" + full;
}

/** Digits only, as wa.me wants it. */
export function toWaDigits(e164: string): string {
  return e164.replace(/\D/g, "");
}
