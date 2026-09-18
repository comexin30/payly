export function whatsappHref(phone: string, message: string) {
  const normalized = phone.replace(/[^0-9+]/g, '').replace(/^00/, '+');
  const digits = normalized.replace(/\D/g, '');
  if (!digits) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}
