import { CustomCategory, MonthCategory } from '../types/financial';

export interface CategoryRule {
  id: string;
  canonicalName: string;
  shortTag: string;
  color: string;
  tagBg: string;
  keywords: RegExp;
  matchExistingKeywords: string[];
}

export const DISTINCT_DONUT_PALETTE = [
  '#8b5cf6', // Violet
  '#3b82f6', // Royal Blue
  '#f59e0b', // Amber Gold
  '#06b6d4', // Cyan
  '#ec4899', // Hot Pink
  '#14b8a6', // Teal
  '#10b981', // Emerald
  '#ef4444', // Coral Red
  '#f97316', // Bright Orange
  '#6366f1', // Indigo
  '#84cc16', // Lime Green
  '#64748b', // Slate
  '#a855f7', // Purple
  '#0284c7', // Ocean Blue
  '#be123c', // Crimson
  '#ca8a04', // Deep Gold
];

export const CATEGORY_COLOR_PRESETS: { hex: string; tagBg: string; label: string }[] = [
  {
    hex: '#14b8a6',
    tagBg: 'bg-teal-100 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300',
    label: 'Teal',
  },
  {
    hex: '#10b981',
    tagBg: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
    label: 'Emerald',
  },
  {
    hex: '#06b6d4',
    tagBg: 'bg-cyan-100 text-cyan-700 dark:bg-cyan-950/60 dark:text-cyan-300',
    label: 'Cyan',
  },
  {
    hex: '#3b82f6',
    tagBg: 'bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300',
    label: 'Biru',
  },
  {
    hex: '#8b5cf6',
    tagBg: 'bg-violet-100 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300',
    label: 'Violet',
  },
  {
    hex: '#f59e0b',
    tagBg: 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
    label: 'Amber',
  },
  {
    hex: '#f97316',
    tagBg: 'bg-orange-100 text-orange-700 dark:bg-orange-950/60 dark:text-orange-300',
    label: 'Oranye',
  },
  {
    hex: '#ec4899',
    tagBg: 'bg-pink-100 text-pink-700 dark:bg-pink-950/60 dark:text-pink-300',
    label: 'Pink',
  },
  {
    hex: '#ef4444',
    tagBg: 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300',
    label: 'Coral',
  },
  {
    hex: '#64748b',
    tagBg: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
    label: 'Slate',
  },
];

export function getTagBgForHex(hex: string): string {
  const norm = hex.trim().toLowerCase();
  const preset = CATEGORY_COLOR_PRESETS.find((p) => p.hex.toLowerCase() === norm);
  return preset?.tagBg || 'bg-teal-100 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300';
}

export function buildCustomCategoryId(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36);
  let h = 2166136261;
  for (let i = 0; i < name.length; i++) {
    h ^= name.toLowerCase().charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const suffix = (h >>> 0).toString(36).slice(0, 6);
  return `cat-${slug || 'manual'}-${suffix}`;
}

const EXPENSE_RULES: CategoryRule[] = [
  {
    id: 'istri',
    canonicalName: 'Belanja & Transfer Istri',
    shortTag: 'Transfer Istri',
    color: '#8b5cf6',
    tagBg: 'bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-400',
    keywords: /\b(istri|nafkah|checkout|shopee|tokopedia|lazada)\b|(?:trf|transfer)\s+(?:ke\s+)?istri/i,
    matchExistingKeywords: ['istri', 'transfer istri', 'belanja & transfer'],
  },
  {
    id: 'kpr',
    canonicalName: 'Tagihan KPR & Hunian',
    shortTag: 'Tagihan KPR',
    color: '#3b82f6',
    tagBg: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-400',
    keywords: /\b(kpr|angsuran|cicilan|hunian|kontrakan|kost|sewa rumah|btn)\b/i,
    matchExistingKeywords: ['kpr', 'hunian'],
  },
  {
    id: 'pendidikan_kesehatan',
    canonicalName: 'Pendidikan & Kesehatan Anak',
    shortTag: 'Pendidikan & Kesehatan',
    color: '#06b6d4',
    tagBg: 'bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-400',
    keywords: /\b(spp|sekolah|anak|zhafran|nohan|buku|seragam|fotokopi|tugas|karate|origami|tabungan|nabung|cetak foto|sardjito|dokter|kontrol|apotek|obat|klinik|puskesmas|vitamin|imunisasi|rs)\b/i,
    matchExistingKeywords: ['pendidikan', 'kesehatan', 'anak'],
  },
  {
    id: 'potongan',
    canonicalName: 'Potongan Bank & Payroll',
    shortTag: 'Potongan Bank',
    color: '#ec4899',
    tagBg: 'bg-pink-100 text-pink-700 dark:bg-pink-950/60 dark:text-pink-400',
    keywords: /\b(potongan|bendahara|biaya admin|admin bank|pajak|materai|bpjs|asuransi)\b/i,
    matchExistingKeywords: ['potongan', 'payroll'],
  },
  {
    id: 'transport',
    canonicalName: 'Transportasi & Parkir',
    shortTag: 'Transportasi',
    color: '#10b981',
    tagBg: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400',
    keywords: /\b(bensin|pertalite|pertamax|solar|spbu|pom|parkir|e-money|etoll|tol|ban|tambal|bengkel|servis|oli|cuci motor|gojek|grab|maxim|ojek|ojol|kereta|krl|transjogja)\b/i,
    matchExistingKeywords: ['transport', 'bensin', 'parkir'],
  },
  {
    id: 'utilitas',
    canonicalName: 'Utilitas & Gas Bulanan',
    shortTag: 'Utilitas',
    color: '#14b8a6',
    tagBg: 'bg-teal-100 text-teal-700 dark:bg-teal-950/60 dark:text-teal-400',
    keywords: /\b(pln|token|listrik|pdam|air|gas|lpg|elpiji|indihome|wifi|internet|biznet|iconnet)\b/i,
    matchExistingKeywords: ['utilitas', 'gas', 'listrik'],
  },
  {
    id: 'komunikasi',
    canonicalName: 'Komunikasi & Data',
    shortTag: 'Komunikasi',
    color: '#6366f1',
    tagBg: 'bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-400',
    keywords: /\b(kuota|pulsa|paket data|xl|m3|im3|indosat|telkomsel|axis|tri|by\.?u)\b/i,
    matchExistingKeywords: ['komunikasi', 'data'],
  },
  {
    id: 'rumah_tangga',
    canonicalName: 'Kebutuhan Rumah Tangga & Dapur',
    shortTag: 'Rumah Tangga',
    color: '#ef4444',
    tagBg: 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-400',
    keywords: /\b(garam|gula|beras|minyak|telur|sabun|shampo|odol|ciptadent|pasta gigi|deterjen|rinso|softex|pembalut|tisu|dapur|bumbu|galon|aqua|skm|harian|rumah tangga)\b/i,
    matchExistingKeywords: ['rumah tangga', 'dapur'],
  },
  {
    id: 'hobi',
    canonicalName: 'Hobi, Game & Olahraga',
    shortTag: 'Hobi & Olahraga',
    color: '#f97316',
    tagBg: 'bg-fuchsia-100 text-fuchsia-700 dark:bg-fuchsia-950/60 dark:text-fuchsia-400',
    keywords: /\b(game|xbox|ps|playstation|steam|fc\s*27|football|koin|stick|olahraga|futsal|badminton|raket|gym|lari|sepeda|bioskop|nonton|wisata|sarsa|creative)\b/i,
    matchExistingKeywords: ['hobi', 'game', 'olahraga', 'wisata', 'sarsa'],
  },
  {
    id: 'infaq',
    canonicalName: 'Sosial & Infaq Jumat',
    shortTag: 'Infaq & Sosial',
    color: '#84cc16',
    tagBg: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400',
    keywords: /\b(infaq|infak|sedekah|zakat|wakaf|jumat|masjid|subuh|donasi|sumbangan|kondangan|takziah)\b/i,
    matchExistingKeywords: ['infaq', 'sosial'],
  },
  {
    id: 'penyesuaian',
    canonicalName: 'Penyesuaian Saldo Berjalan',
    shortTag: 'Penyesuaian',
    color: '#64748b',
    tagBg: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
    keywords: /\b(penyesuaian|selisih|koreksi saldo)\b/i,
    matchExistingKeywords: ['penyesuaian'],
  },
  {
    id: 'kuliner',
    canonicalName: 'Konsumsi, Kuliner & Jajan',
    shortTag: 'Kuliner',
    color: '#f59e0b',
    tagBg: 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400',
    keywords: /\b(makan|kuliner|jajan|pasar|angkringan|warung|bakso|mie|soto|nasi|ayam|sate|martabak|pisang|molen|roti|kopi|teh|es|minum|cafe|solaria|indomaret|alfamart|superindo|buah|rujak|sarapan|lauk|sayur|snack|gorengan|hara|chicken|chikyo|omah|ultah|ss|purworejo|jagung|tahu)\b/i,
    matchExistingKeywords: ['kuliner', 'konsumsi', 'pasar', 'jajan'],
  },
];

export const ALL_EXPENSE_CATEGORIES: string[] = [
  ...EXPENSE_RULES.map((r) => r.canonicalName),
  'Lainnya',
];

const INCOME_KEYWORDS = /\b(gaji|tpp|jm|jasa medis|tunjangan|bonus|thr|jual|refund|cashback|masuk|terima|dividen)\b/i;
const TRANSFER_CUE_KEYWORDS =
  /\b(transfer|trf|tf|pindah\s+dana|tarik\s+tunai|setor\s+tunai|antar\s+rekening|overbooking|pemindahbukuan)\b/i;
const SPOUSE_OR_SHOPPING_KEYWORDS =
  /\b(istri|nafkah|checkout|shopee|tokopedia|lazada)\b|(?:trf|transfer)\s+(?:ke\s+)?istri/i;

export interface AutoCategoryDetection {
  categoryName: string;
  tagBg: string;
  color: string;
  isMatched: boolean;
  suggestedIsIncome: boolean;
  suggestedIsTransfer: boolean;
  matchedLabel: string;
}

export function getCategoryVisuals(
  categoryName: string,
  isIncome = false,
  customCategories: CustomCategory[] = []
): { color: string; tagBg: string } {
  if (isIncome) {
    return {
      color: '#10b981',
      tagBg: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
    };
  }
  const lower = categoryName.trim().toLowerCase();
  const customMatch = customCategories.find((c) => c.name.trim().toLowerCase() === lower);
  if (customMatch) {
    return {
      color: customMatch.color,
      tagBg: customMatch.tagBg || getTagBgForHex(customMatch.color),
    };
  }

  const rule = EXPENSE_RULES.find(
    (r) =>
      r.canonicalName.toLowerCase() === lower ||
      r.shortTag.toLowerCase() === lower ||
      r.matchExistingKeywords.some((kw) => lower.includes(kw))
  );
  if (rule) {
    return { color: rule.color, tagBg: rule.tagBg };
  }
  return {
    color: '#be123c',
    tagBg: 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300',
  };
}

export function resolveDistinctCategoryColors(categories: MonthCategory[]): Map<string, string> {
  const used = new Set<string>();
  const colorMap = new Map<string, string>();

  categories.forEach((cat, idx) => {
    const ruleVisual = getCategoryVisuals(cat.name, false).color.toLowerCase();
    const rawColor = (cat.color || '').toLowerCase();
    const preferred = cat.color && cat.color !== '#be123c' ? rawColor : ruleVisual;
    const candidate =
      preferred && !used.has(preferred)
        ? preferred
        : rawColor && !used.has(rawColor)
        ? rawColor
        : DISTINCT_DONUT_PALETTE.find((c) => !used.has(c.toLowerCase())) ||
          DISTINCT_DONUT_PALETTE[idx % DISTINCT_DONUT_PALETTE.length];

    used.add(candidate.toLowerCase());
    colorMap.set(cat.name, candidate);
  });

  return colorMap;
}

export function matchesCategoryName(catName: string, txTag: string): boolean {
  const cL = catName.trim().toLowerCase();
  const tL = txTag.trim().toLowerCase();
  if (!cL || !tL) return false;
  if (cL === 'transfer internal' || tL === 'transfer internal') return false;
  if (cL === tL || cL.includes(tL) || tL.includes(cL)) return true;

  for (const rule of EXPENSE_RULES) {
    const tagMatchesRule =
      tL === rule.canonicalName.toLowerCase() ||
      tL === rule.shortTag.toLowerCase() ||
      rule.matchExistingKeywords.some((kw) => tL.includes(kw));
    const catMatchesRule =
      cL === rule.canonicalName.toLowerCase() ||
      cL === rule.shortTag.toLowerCase() ||
      rule.matchExistingKeywords.some((kw) => cL.includes(kw));

    if (tagMatchesRule && catMatchesRule) return true;
  }
  return false;
}

export function detectTransactionCategory(
  title: string,
  availableCategories: MonthCategory[] = [],
  currentIsIncome = false,
  customCategories: CustomCategory[] = []
): AutoCategoryDetection {
  const trimmed = title.trim();
  const suggestedIsIncome = INCOME_KEYWORDS.test(trimmed);
  const suggestedIsTransfer =
    !currentIsIncome &&
    !suggestedIsIncome &&
    TRANSFER_CUE_KEYWORDS.test(trimmed) &&
    !SPOUSE_OR_SHOPPING_KEYWORDS.test(trimmed);

  if (currentIsIncome || (!trimmed && currentIsIncome)) {
    return {
      categoryName: 'Payroll',
      tagBg: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
      color: '#10b981',
      isMatched: suggestedIsIncome,
      suggestedIsIncome: true,
      suggestedIsTransfer: false,
      matchedLabel: 'Pemasukan / Payroll',
    };
  }

  if (!trimmed) {
    const fallbackName = availableCategories[0]?.name || 'Konsumsi, Kuliner & Jajan';
    const visuals = getCategoryVisuals(fallbackName, false, customCategories);
    return {
      categoryName: fallbackName,
      tagBg: visuals.tagBg,
      color: visuals.color,
      isMatched: false,
      suggestedIsIncome: false,
      suggestedIsTransfer: false,
      matchedLabel: fallbackName,
    };
  }

  for (const rule of EXPENSE_RULES) {
    if (rule.keywords.test(trimmed)) {
      const existingMatch = availableCategories.find((c) => {
        const cLower = c.name.toLowerCase();
        return rule.matchExistingKeywords.some((kw) => cLower.includes(kw));
      });
      const resolvedName = existingMatch ? existingMatch.name : rule.canonicalName;
      return {
        categoryName: resolvedName,
        tagBg: rule.tagBg,
        color: existingMatch?.color || rule.color,
        isMatched: true,
        suggestedIsIncome,
        suggestedIsTransfer,
        matchedLabel: resolvedName,
      };
    }
  }

  const lowerTitle = trimmed.toLowerCase();
  const matchedCustom = customCategories.find((custom) => {
    const nameL = custom.name.trim().toLowerCase();
    return nameL.length >= 3 && lowerTitle.includes(nameL);
  });
  if (matchedCustom) {
    const visuals = getCategoryVisuals(matchedCustom.name, false, customCategories);
    return {
      categoryName: matchedCustom.name,
      tagBg: visuals.tagBg,
      color: visuals.color,
      isMatched: true,
      suggestedIsIncome,
      suggestedIsTransfer,
      matchedLabel: matchedCustom.name,
    };
  }

  const fallbackName = suggestedIsTransfer
    ? 'Lainnya'
    : availableCategories.find((c) => c.name.toLowerCase().includes('konsumsi'))?.name ||
      availableCategories[0]?.name ||
      'Konsumsi, Kuliner & Jajan';
  const visuals = getCategoryVisuals(fallbackName, false, customCategories);

  return {
    categoryName: fallbackName,
    tagBg: visuals.tagBg,
    color: visuals.color,
    isMatched: false,
    suggestedIsIncome,
    suggestedIsTransfer,
    matchedLabel: fallbackName,
  };
}
