import 'dotenv/config';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const PRIMARY_MODEL = 'gemini-4-hydrogen';
const FALLBACK_MODEL = 'gemini-3.5-flash-lite';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw Object.assign(
      new Error('GEMINI_API_KEY belum dikonfigurasi. Silakan periksa panel Settings > Secrets.'),
      { status: 500 }
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function isNonRetryableClientError(err: unknown): boolean {
  const errMsg = err instanceof Error ? err.message : String(err);
  const status = (err as { status?: number })?.status;
  return (
    status === 400 ||
    status === 401 ||
    status === 403 ||
    status === 404 ||
    errMsg.includes('API_KEY_INVALID') ||
    errMsg.includes('PERMISSION_DENIED') ||
    errMsg.includes('NOT_FOUND') ||
    errMsg.includes('INVALID_ARGUMENT')
  );
}

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 1): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      lastErr = err;
      if (isNonRetryableClientError(err) || attempt === maxRetries) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 450 * Math.pow(2, attempt)));
    }
  }
  throw lastErr;
}

type GenerateParamsBuilder = (
  model: string,
  isFallback: boolean
) => Parameters<GoogleGenAI['models']['generateContent']>[0];

async function generateContentWithFallback(
  ai: GoogleGenAI,
  buildParams: GenerateParamsBuilder
) {
  try {
    return await withRetry(
      () => ai.models.generateContent(buildParams(PRIMARY_MODEL, false)),
      1
    );
  } catch (primaryErr) {
    if (isNonRetryableClientError(primaryErr)) {
      throw primaryErr;
    }
    console.warn(
      `[Gemini Fallback] ${PRIMARY_MODEL} failed, switching to ${FALLBACK_MODEL}:`,
      primaryErr instanceof Error ? primaryErr.message : String(primaryErr)
    );
    return await withRetry(
      () => ai.models.generateContent(buildParams(FALLBACK_MODEL, true)),
      1
    );
  }
}

function mapGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const customStatus = (err as { status?: number })?.status;

  if (raw.includes('GEMINI_API_KEY belum dikonfigurasi')) {
    return { status: 500, message: raw };
  }
  if (
    raw.includes('PERMISSION_DENIED') ||
    raw.includes('API_KEY_INVALID') ||
    customStatus === 401 ||
    customStatus === 403
  ) {
    return {
      status: customStatus === 403 ? 403 : 400,
      message:
        'API key Gemini tidak valid atau belum memiliki izin. Periksa pengaturan key di panel Settings > Secrets.',
    };
  }
  if (raw.includes('INVALID_ARGUMENT') || customStatus === 400) {
    return {
      status: 400,
      message:
        'Format atau isi gambar tidak dapat diproses oleh AI. Pastikan file berupa foto JPG/PNG/WebP yang jelas.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || customStatus === 429) {
    return {
      status: 429,
      message:
        'Batas kuota permintaan Gemini API tercapai sementara. Silakan tunggu beberapa saat lalu coba lagi, atau gunakan API key berbayar di Settings > Secrets.',
    };
  }
  if (
    raw.includes('UNAVAILABLE') ||
    raw.includes('high demand') ||
    raw.includes('DEADLINE_EXCEEDED') ||
    customStatus === 503 ||
    customStatus === 504
  ) {
    return {
      status: 503,
      message:
        'Layanan AI sedang sibuk sementara akibat lonjakan permintaan. Silakan coba beberapa detik lagi.',
    };
  }
  if (raw.includes('NOT_FOUND') || customStatus === 404) {
    return {
      status: 404,
      message: 'Model Gemini yang diminta tidak ditemukan atau tidak didukung.',
    };
  }
  return {
    status: 500,
    message: `Gagal memproses analisis Gemini API. Silakan coba lagi beberapa saat lagi.`,
  };
}

interface AdvisorCategoryPayload {
  name: string;
  val: number;
  pct: string;
  budget?: number;
  items?: { title: string; meta: string; amt: string }[];
}

interface AdvisorTransactionPayload {
  title: string;
  meta: string;
  tag: string;
  amt: number;
  isIncome: boolean;
  date: string;
  accountId?: string;
}

const DEFAULT_ACCOUNT_LABELS: Record<string, string> = {
  sleman: 'Bank Sleman',
  bpd: 'Bank BPD',
  mandiri: 'Bank Mandiri',
  dompet: 'Dompet Tunai',
};

interface AdvisorMonthPayload {
  key: string;
  label: string;
  netWorth: number;
  inflow: number;
  inflowNote: string;
  outflow: number;
  margin: number;
  balances: Record<string, number>;
  accountLabels?: Record<string, string>;
  categories: AdvisorCategoryPayload[];
  transactions: AdvisorTransactionPayload[];
}

interface MonthOverviewPayload {
  label: string;
  netWorth: number;
  inflow: number;
  outflow: number;
  margin: number;
}

function formatMonthContext(
  activeMonth: AdvisorMonthPayload,
  history: MonthOverviewPayload[]
): string {
  const formatRp = (n: number) => `Rp ${Math.round(Number(n) || 0).toLocaleString('id-ID')}`;
  const balances = activeMonth.balances || { sleman: 0, bpd: 0, mandiri: 0, dompet: 0 };
  const labelMap: Record<string, string> = {
    ...DEFAULT_ACCOUNT_LABELS,
    ...(activeMonth.accountLabels || {}),
  };

  const accountsSummary = Object.entries(balances)
    .map(([accId, val]) => `${labelMap[accId] || accId} ${formatRp(val)}`)
    .join(', ');

  const historyText = (history || [])
    .map(
      (h) =>
        `- ${h.label}: Net Worth ${formatRp(h.netWorth)} | Inflow ${formatRp(h.inflow)} | Outflow ${formatRp(h.outflow)} | Margin ${h.margin >= 0 ? '+' : '-'}${formatRp(Math.abs(h.margin))}`
    )
    .join('\n');

  const categoriesText = (activeMonth.categories || [])
    .map(
      (c) =>
        `- ${c.name}: ${formatRp(c.val)} (${c.pct})${c.budget ? ` [Anggaran: ${formatRp(c.budget)}]` : ''}`
    )
    .join('\n');

  const txText = (activeMonth.transactions || [])
    .slice(0, 45)
    .map(
      (t) =>
        `- ${t.date} | ${t.title} | ${t.tag} | ${t.isIncome ? '+' : '-'}${formatRp(t.amt)} (${t.meta})`
    )
    .join('\n');

  return `DATA KEUANGAN AKTIF (${activeMonth.label}):
- Total Net Worth: ${formatRp(activeMonth.netWorth)}
- Inflow: ${formatRp(activeMonth.inflow)} (${activeMonth.inflowNote || '-'})
- Outflow: ${formatRp(activeMonth.outflow)}
- Margin Bersih: ${activeMonth.margin >= 0 ? '+' : '-'}${formatRp(Math.abs(activeMonth.margin))}
- Sebaran Rekening: ${accountsSummary}

RINGKASAN TREN MULTI-BULAN:
${historyText || '- Belum ada riwayat bulan'}

RINCIAN KATEGORI PENGELUARAN (${activeMonth.label}):
${categoriesText || '- Belum ada kategori pengeluaran'}

MUTASI TRANSAKSI (${activeMonth.label}):
${txText || '- Belum ada transaksi'}`;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  app.post('/api/advisor/analyze', async (req: Request, res: Response) => {
    try {
      const { activeMonthData, history, focus } = req.body as {
        activeMonthData?: AdvisorMonthPayload;
        history?: MonthOverviewPayload[];
        focus?: string;
      };

      if (!activeMonthData || !activeMonthData.label) {
        res.status(400).json({ error: 'Data bulan aktif diperlukan untuk analisis.' });
        return;
      }

      const ai = getAiClient();
      const focusInstruction =
        focus === 'savings'
          ? 'Fokus utama: optimalkan strategi penghematan harian, pangkas kebocoran kecil, dan tingkatkan tabungan aset utama.'
          : focus === 'cashflow'
          ? 'Fokus utama: jaga likuiditas antar rekening pengguna dan stabilkan margin kas bulanan.'
          : 'Fokus utama: evaluasi menyeluruh pola pengeluaran bulanan, tren lintas bulan, dan rencana penghematan personal.';

      const contextText = formatMonthContext(activeMonthData, history || []);

      const response = await generateContentWithFallback(ai, (model, isFallback) => ({
        model,
        contents: `${contextText}\n\n${focusInstruction}\n\nAnalisis pola pengeluaran periode ${activeMonthData.label} serta tren multi-bulan di atas, lalu berikan saran penghematan yang realistis, personal, dan berbasis angka nyata.`,
        config: {
          ...(isFallback ? {} : { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }),
          systemInstruction:
            'Anda adalah penasihat keuangan pribadi berbahasa Indonesia yang tajam, empatik, dan berbasis data aktual. Selalu rujuk angka Rupiah, kategori pengeluaran, dan nama rekening asli milik pengguna. Hindari saran klise umum; berikan rekomendasi konkret yang bisa langsung diterapkan bulan ini. Jawab hanya dalam format JSON sesuai skema.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              headline: {
                type: Type.STRING,
                description: 'Judul singkat kondisi keuangan bulan ini (maksimal 10 kata).',
              },
              executiveSummary: {
                type: Type.STRING,
                description: 'Ringkasan eksekutif 2-3 kalimat mengenai kondisi arus kas, rasio pengeluaran terhadap pemasukan, dan perbandingan tren bulan sebelumnya.',
              },
              spendingPatterns: {
                type: Type.ARRAY,
                description: '3 sampai 4 temuan pola pengeluaran penting berdasarkan data transaksi dan kategori.',
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING, description: 'Nama pola atau pos pengeluaran utama.' },
                    detail: { type: Type.STRING, description: 'Penjelasan singkat berbasis angka aktual.' },
                    impact: {
                      type: Type.STRING,
                      description: 'Salah satu dari: positif, perhatian, waspada',
                    },
                  },
                  required: ['title', 'detail', 'impact'],
                },
              },
              savingRecommendations: {
                type: Type.ARRAY,
                description: '3 sampai 4 langkah penghematan personal yang realistis dengan estimasi nominal penghematan per bulan.',
                items: {
                  type: Type.OBJECT,
                  properties: {
                    action: { type: Type.STRING, description: 'Langkah penghematan spesifik yang dapat dilakukan.' },
                    rationale: { type: Type.STRING, description: 'Alasan berbasis transaksi/kategori nyata pengguna.' },
                    estimatedMonthlySavings: {
                      type: Type.NUMBER,
                      description: 'Estimasi penghematan bulanan dalam Rupiah (angka bulat tanpa simbol).',
                    },
                    targetCategory: { type: Type.STRING, description: 'Kategori atau rekening terkait.' },
                  },
                  required: ['action', 'rationale', 'estimatedMonthlySavings', 'targetCategory'],
                },
              },
              cashAllocationTip: {
                type: Type.STRING,
                description: 'Saran konkret 1-2 kalimat penempatan/pengaturan kas pada daftar rekening aktif pengguna.',
              },
            },
            required: [
              'headline',
              'executiveSummary',
              'spendingPatterns',
              'savingRecommendations',
              'cashAllocationTip',
            ],
          },
        },
      }));

      const rawText = (response.text ?? '')
        .trim()
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();
      if (!rawText) {
        res.status(502).json({ error: 'Respons kosong dari model Gemini.' });
        return;
      }

      const parsed = JSON.parse(rawText);
      res.json({
        analysis: parsed,
        generatedAt: new Date().toISOString(),
        monthKey: activeMonthData.key,
      });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post('/api/advisor/ask', async (req: Request, res: Response) => {
    try {
      const { activeMonthData, history, question, chatHistory, analysisSummary } = req.body as {
        activeMonthData?: AdvisorMonthPayload;
        history?: MonthOverviewPayload[];
        question?: string;
        chatHistory?: { role: 'user' | 'advisor'; text: string }[];
        analysisSummary?: string;
      };

      if (!activeMonthData || !question || !question.trim()) {
        res.status(400).json({ error: 'Pertanyaan dan data keuangan diperlukan.' });
        return;
      }

      const ai = getAiClient();
      const contextText = formatMonthContext(activeMonthData, history || []);
      const priorDialogue = (chatHistory || [])
        .slice(-16)
        .map((m) => `${m.role === 'user' ? 'Pengguna' : 'Penasihat'}: ${m.text}`)
        .join('\n');

      const prompt = `${contextText}

${analysisSummary ? `RINGKASAN ANALISIS SESI INI:\n${analysisSummary}\n\n` : ''}${priorDialogue ? `RIWAYAT PERCAKAPAN SEBELUMNYA:\n${priorDialogue}\n\n` : ''}PERTANYAAN PENGGUNA TERBARU:
${question.trim()}`;

      const response = await generateContentWithFallback(ai, (model, isFallback) => ({
        model,
        contents: prompt,
        config: {
          ...(isFallback ? {} : { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }),
          systemInstruction:
            'Anda adalah AI Financial Advisor pribadi untuk dashboard keuangan keluarga Indonesia. Lanjutkan percakapan secara berkesinambungan dengan merujuk riwayat diskusi sebelumnya dan angka nyata dari data rekening/transaksi pengguna (sebutkan nominal Rupiah yang relevan). Jawab secara ringkas, terstruktur, hangat, dan praktis dalam poin singkat, maksimal sekitar 220 kata.',
        },
      }));

      const answer = (response.text ?? '').trim();
      if (!answer) {
        res.status(502).json({ error: 'Respons kosong dari model Gemini.' });
        return;
      }

      res.json({ answer });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post('/api/receipt/scan', async (req: Request, res: Response) => {
    try {
      const { imageBase64, mimeType, availableCategories, availableAccounts, defaultDate } = req.body as {
        imageBase64?: string;
        mimeType?: string;
        availableCategories?: string[];
        availableAccounts?: { id: string; name: string }[];
        defaultDate?: string;
      };

      if (!imageBase64 || typeof imageBase64 !== 'string') {
        res.status(400).json({ error: 'Gambar struk tidak ditemukan.' });
        return;
      }

      const dataUrlMatch = imageBase64.match(/^data:([^;]+);base64,/i);
      const inferredMime = dataUrlMatch?.[1]?.toLowerCase();
      const cleanedBase64 = imageBase64.replace(/^data:[^;]+;base64,/i, '').trim();
      if (!cleanedBase64 || cleanedBase64.length < 32) {
        res.status(400).json({ error: 'Format gambar base64 tidak valid.' });
        return;
      }

      const candidateMime = (mimeType || inferredMime || 'image/jpeg').toLowerCase();
      const safeMime = /^image\/(jpeg|jpg|png|webp|heic|heif)$/i.test(candidateMime)
        ? candidateMime === 'image/jpg'
          ? 'image/jpeg'
          : candidateMime
        : 'image/jpeg';

      const categoriesList =
        availableCategories && availableCategories.length > 0
          ? availableCategories.join(', ')
          : 'Konsumsi, Kuliner & Jajan, Kebutuhan Rumah Tangga & Dapur, Transportasi & Parkir, Utilitas & Gas Bulanan, Komunikasi & Data, Pendidikan & Kesehatan Anak, Belanja & Transfer Istri, Tagihan KPR & Hunian, Hobi, Game & Olahraga, Sosial & Infaq Jumat, Lainnya';

      const accountChoices =
        availableAccounts && availableAccounts.length > 0
          ? availableAccounts
          : [
              { id: 'mandiri', name: 'Bank Mandiri' },
              { id: 'bpd', name: 'Bank BPD' },
              { id: 'sleman', name: 'Bank Sleman' },
              { id: 'dompet', name: 'Dompet Tunai' },
            ];
      const accountGuide = accountChoices.map((a) => `"${a.id}" (${a.name})`).join(', ');
      const validAccounts = new Set(accountChoices.map((a) => a.id));

      const ai = getAiClient();
      const response = await generateContentWithFallback(ai, (model, isFallback) => ({
        model,
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: safeMime,
                data: cleanedBase64,
              },
            },
            {
              text: `Ekstrak informasi transaksi dari foto struk belanja atau bukti transfer ini dalam format JSON.
Panduan:
- title: Nama merchant atau uraian singkat transaksi (maks 60 karakter, Bahasa Indonesia/natural).
- amount: Total nominal pembayaran akhir dalam Rupiah (angka bulat positif tanpa titik/koma).
- date: Tanggal transaksi berformat YYYY-MM-DD. Jika tanggal tidak terbaca jelas pada gambar, gunakan "${defaultDate || '2026-12-01'}".
- isIncome: true hanya jika ini bukti transfer masuk/gaji/refund, false untuk struk belanja/pembayaran keluar.
- suggestedAccount: pilih salah satu ID rekening paling sesuai dari: ${accountGuide}. Jika tunai/cash pilih "dompet". Default "mandiri".
- suggestedCategory: pilih pos kategori paling cocok dari daftar berikut: ${categoriesList}.
- notes: rincian singkat item utama pada struk (maks 120 karakter).
- confidenceNote: catatan singkat jika ada angka/tanggal yang kurang jelas, atau "Terbaca jelas".`,
            },
          ],
        },
        config: {
          ...(isFallback ? {} : { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }),
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              amount: { type: Type.NUMBER },
              date: { type: Type.STRING },
              isIncome: { type: Type.BOOLEAN },
              suggestedAccount: { type: Type.STRING },
              suggestedCategory: { type: Type.STRING },
              notes: { type: Type.STRING },
              confidenceNote: { type: Type.STRING },
            },
            required: [
              'title',
              'amount',
              'date',
              'isIncome',
              'suggestedAccount',
              'suggestedCategory',
            ],
          },
        },
      }));

      const rawText = (response.text ?? '')
        .trim()
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();
      if (!rawText) {
        res.status(502).json({ error: 'Respons kosong saat membaca struk.' });
        return;
      }

      const parsed = JSON.parse(rawText);
      const acc = validAccounts.has(parsed.suggestedAccount) ? parsed.suggestedAccount : accountChoices[0]?.id || 'mandiri';
      const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(String(parsed.date || ''))
        ? String(parsed.date)
        : defaultDate || '2026-12-01';
      const rawAmount = typeof parsed.amount === 'string'
        ? Number(parsed.amount.replace(/[^0-9.-]/g, ''))
        : Number(parsed.amount);

      res.json({
        result: {
          title: String(parsed.title || 'Belanja Struk').slice(0, 120),
          amount: Math.max(0, Math.round(rawAmount || 0)),
          date: safeDate,
          isIncome: Boolean(parsed.isIncome),
          suggestedAccount: acc,
          suggestedCategory: String(parsed.suggestedCategory || 'Lainnya'),
          notes: parsed.notes ? String(parsed.notes).slice(0, 200) : undefined,
          confidenceNote: parsed.confidenceNote ? String(parsed.confidenceNote) : undefined,
        },
      });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.get('/.well-known/assetlinks.json', (_req: Request, res: Response) => {
    const rawFingerprints = process.env.TWA_ASSETLINKS_SHA256 || '';
    const fingerprints = rawFingerprints
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    if (fingerprints.length === 0) {
      res.status(404).json({ error: 'TWA asset links not configured' });
      return;
    }

    const packageName = (process.env.TWA_PACKAGE_NAME || 'app.coney.dashboard').trim();
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.json([
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: {
          namespace: 'android_app',
          package_name: packageName,
          sha256_cert_fingerprints: fingerprints,
        },
      },
    ]);
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.json({ ok: true });
  });

  app.options('/api/*', (_req: Request, res: Response) => {
    res.sendStatus(204);
  });

  app.use('/api', (req: Request, res: Response) => {
    const cleanPath = req.path.replace(/\/+$/, '') || '/';
    const knownPostPaths = new Set(['/advisor/analyze', '/advisor/ask', '/receipt/scan']);
    console.warn(`[API Unmatched] ${req.method} ${req.originalUrl}`);

    if (knownPostPaths.has(cleanPath) && req.method !== 'POST') {
      res.status(405).json({
        error:
          'Sesi halaman perlu dimuat ulang agar permintaan AI dapat diproses. Silakan refresh halaman lalu coba lagi.',
      });
      return;
    }

    res.status(404).json({
      error: `Layanan server untuk permintaan ini tidak tersedia (${req.method} ${req.originalUrl}). Silakan muat ulang halaman lalu coba lagi.`,
    });
  });

  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (req.path.startsWith('/api')) {
      const errObj = err as { status?: number; statusCode?: number; type?: string; message?: string };
      const status = errObj?.status || errObj?.statusCode || 500;
      const message =
        errObj?.type === 'entity.too.large' || status === 413
          ? 'Ukuran gambar struk terlalu besar. Silakan gunakan foto dengan resolusi lebih kecil.'
          : errObj?.type === 'entity.parse.failed'
          ? 'Format permintaan ke server tidak valid.'
          : errObj?.message || 'Terjadi kesalahan pada server.';
      res.status(status).json({ error: message });
      return;
    }
    next(err);
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
