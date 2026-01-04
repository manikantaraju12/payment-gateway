import crypto from 'crypto';

export function generateId(prefix) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = crypto.randomBytes(16);
  let id = '';
  for (let i = 0; i < 16; i += 1) {
    id += alphabet[bytes[i] % alphabet.length];
  }
  return `${prefix}_${id}`;
}

export function validateVPA(vpa) {
  const regex = /^[a-zA-Z0-9._-]+@[a-zA-Z0-9]+$/;
  return regex.test(vpa || '');
}

export function luhnCheck(cardNumberRaw) {
  const number = (cardNumberRaw || '').replace(/\s|-/g, '');
  if (!/^\d{13,19}$/.test(number)) return false;
  let sum = 0;
  let shouldDouble = false;
  for (let i = number.length - 1; i >= 0; i -= 1) {
    let digit = parseInt(number[i], 10);
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

export function detectNetwork(cardNumberRaw) {
  const number = (cardNumberRaw || '').replace(/\s|-/g, '');
  if (number.startsWith('4')) return 'visa';
  if (/^(51|52|53|54|55)/.test(number)) return 'mastercard';
  if (/^(34|37)/.test(number)) return 'amex';
  if (/^(60|65|8[1-9])/.test(number)) return 'rupay';
  return 'unknown';
}

export function validateExpiry(monthStr, yearStr) {
  const month = parseInt(monthStr, 10);
  if (!month || month < 1 || month > 12) return false;
  let year = parseInt(yearStr, 10);
  if (yearStr && yearStr.length === 2) {
    year += 2000;
  }
  const now = new Date();
  const currentMonth = now.getMonth() + 1;
  const currentYear = now.getFullYear();
  if (!year || year < currentYear) return false;
  if (year === currentYear && month < currentMonth) return false;
  return true;
}

export function parseCurrencyAmount(amount) {
  if (typeof amount === 'number' && Number.isInteger(amount)) return amount;
  if (typeof amount === 'string' && /^\d+$/.test(amount)) return parseInt(amount, 10);
  return null;
}
