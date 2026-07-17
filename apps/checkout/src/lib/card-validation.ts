// Validação client-side do formulário de cartão — só pra dar feedback rápido
// antes de gastar um round-trip com a Cielo; a validação que importa de verdade
// continua sendo a do gateway. Nunca confiar só nisso.

export function isValidCardNumber(raw: string): boolean {
  const digits = raw.replace(/\s/g, "");
  if (!/^\d{13,19}$/.test(digits)) return false;
  return luhnCheck(digits);
}

function luhnCheck(digits: string): boolean {
  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = Number(digits[i]);
    if (shouldDouble) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

export function isValidSecurityCode(raw: string): boolean {
  return /^\d{3,4}$/.test(raw);
}

export function isValidExpirationDate(value: string): boolean {
  const [monthStr, yearStr] = value.split("/");
  const month = Number(monthStr);
  const year = Number(yearStr?.length === 2 ? `20${yearStr}` : yearStr);
  if (!month || !year || month < 1 || month > 12) return false;

  const now = new Date();
  const expiry = new Date(year, month, 0, 23, 59, 59);
  return expiry >= now;
}
