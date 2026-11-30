export interface StockSecretLike {
  item_type?: string | null;
  key_value?: string | null;
  username?: string | null;
  password?: string | null;
}

export function getRawStockSecret(item: StockSecretLike): string {
  if (item.item_type === 'key' || item.item_type === 'custom') {
    return item.key_value || '';
  }
  if (item.username || item.password) {
    return `${item.username || ''} / ${item.password || ''}`;
  }
  return item.key_value || '';
}

export function getMaskedStockSecret(item: StockSecretLike): string {
  if (item.item_type !== 'key' && item.item_type !== 'custom' && (item.username || item.password)) {
    return '•••••• / ••••••';
  }
  return '••••••••••••';
}
