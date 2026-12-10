/**
 * Formatting utilities for Indonesian currency, numbers, and dates
 */

export function formatIDR(amount: number): string {
  const isNegative = amount < 0;
  const absVal = Math.abs(amount);
  const formatted = new Intl.NumberFormat('id-ID', {
    maximumFractionDigits: 0,
  }).format(absVal);

  return `${isNegative ? '-' : ''}Rp ${formatted}`;
}

export function formatIDRWithSign(amount: number, type?: 'income' | 'expense'): string {
  const formatted = new Intl.NumberFormat('id-ID', {
    maximumFractionDigits: 0,
  }).format(Math.abs(amount));

  if (type === 'income' || amount > 0) {
    return `+Rp ${formatted}`;
  }
  if (type === 'expense' || amount < 0) {
    return `-Rp ${formatted}`;
  }
  return `Rp ${formatted}`;
}

export function formatDateIndo(dateStr: string): string {
  try {
    const [year, month, day] = dateStr.split('-').map(Number);
    if (!year || !month || !day) return dateStr;
    const months = [
      'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
      'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
    ];
    return `${day.toString().padStart(2, '0')} ${months[month - 1]} ${year}`;
  } catch {
    return dateStr;
  }
}

export function formatShortDate(dateStr: string): string {
  try {
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      return `${parts[2]}/${parts[1]}`;
    }
    return dateStr;
  } catch {
    return dateStr;
  }
}

export function formatPercent(value: number, total: number): string {
  if (!total || total === 0) return '0,0%';
  const pct = (value / total) * 100;
  return `${pct.toFixed(1).replace('.', ',')}%`;
}
