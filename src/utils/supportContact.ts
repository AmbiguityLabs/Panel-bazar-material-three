export const DEFAULT_SUPPORT_PHONE = '01832538739';

export interface SupportContactLinks {
  displayPhone: string;
  telHref: string;
  whatsappUrl: string;
  telegramUrl: string;
}

export function buildSupportContactLinks(rawPhone?: string | null): SupportContactLinks {
  const cleaned = String(rawPhone || '').trim() || DEFAULT_SUPPORT_PHONE;
  const digitsOnly = cleaned.replace(/\D+/g, '');

  let intlDigits = digitsOnly;
  if (digitsOnly.startsWith('01') && digitsOnly.length === 11) {
    intlDigits = `88${digitsOnly}`;
  } else if (digitsOnly.startsWith('8801') && digitsOnly.length === 13) {
    intlDigits = digitsOnly;
  }

  const telTarget = cleaned.startsWith('+') ? `+${digitsOnly}` : digitsOnly || DEFAULT_SUPPORT_PHONE;

  return {
    displayPhone: cleaned,
    telHref: `tel:${telTarget}`,
    whatsappUrl: `https://wa.me/${intlDigits || `88${DEFAULT_SUPPORT_PHONE}`}`,
    telegramUrl: `https://t.me/+${intlDigits || `88${DEFAULT_SUPPORT_PHONE}`}`,
  };
}
