import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = 'gemini-4-hydrogen';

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

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      lastErr = err;
      const errMsg = err instanceof Error ? err.message : String(err);
      const isNonRetryable =
        errMsg.includes('API_KEY_INVALID') ||
        errMsg.includes('PERMISSION_DENIED') ||
        errMsg.includes('NOT_FOUND') ||
        errMsg.includes('400') ||
        errMsg.includes('403') ||
        errMsg.includes('404');
      if (isNonRetryable || attempt === maxRetries) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 500 * Math.pow(2, attempt)));
    }
  }
  throw lastErr;
}

function mapGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const customStatus = (err as { status?: number })?.status;

  if (raw.includes('GEMINI_API_KEY belum dikonfigurasi')) {
    return { status: 500, message: raw };
  }
  if (raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID') || customStatus === 400 || customStatus === 403) {
    return {
      status: customStatus === 403 ? 403 : 400,
      message: 'API key Gemini tidak valid atau belum memiliki izin. Periksa pengaturan key di panel Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || customStatus === 429) {
    return {
      status: 429,
      message: 'Batas kuota permintaan Gemini API tercapai sementara. Silakan tunggu beberapa saat lalu coba lagi, atau gunakan API key berbayar di Settings > Secrets.',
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
    message: `Gagal memproses analisis Gemini API: ${raw}`,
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

interface AdvisorMonthPayload {
  key: string;
  label: string;
  netWorth: number;
  inflow: number;
  inflowNote: string;
  outflow: number;
  margin: number;
  balances: {
    sleman: number;
    bpd: number;
    mandiri: number;
    dompet: number;
  };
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
  const formatRp = (n: number) => `Rp ${Math.round(n).toLocaleString('id-ID')}`;

  const historyText = history
    .map(
      (h) =>
        `- ${h.label}: Net Worth ${formatRp(h.netWorth)} | Inflow ${formatRp(h.inflow)} | Outflow ${formatRp(h.outflow)} | Margin ${h.margin >= 0 ? '+' : '-'}${formatRp(Math.abs(h.margin))}`
    )
    .join('\n');

  const categoriesText = activeMonth.categories
    .map(
      (c) =>
        `- ${c.name}: ${formatRp(c.val)} (${c.pct})${c.budget ? ` [Anggaran: ${formatRp(c.budget)}]` : ''}`
    )
    .join('\n');

  const txText = activeMonth.transactions
    .slice(0, 45)
    .map(
      (t) =>
        `- ${t.date} | ${t.title} | ${t.tag} | ${t.isIncome ? '+' : '-'}${formatRp(t.amt)} (${t.meta})`
    )
    .join('\n');

  return `DATA KEUANGAN AKTIF (${activeMonth.label}):
- Total Net Worth: ${formatRp(activeMonth.netWorth)}
- Inflow: ${formatRp(activeMonth.inflow)} (${activeMonth.inflowNote})
- Outflow: ${formatRp(activeMonth.outflow)}
- Margin Bersih: ${activeMonth.margin >= 0 ? '+' : '-'}${formatRp(Math.abs(activeMonth.margin))}
- Sebaran Rekening: Bank Sleman ${formatRp(activeMonth.balances.sleman)}, Bank BPD ${formatRp(activeMonth.balances.bpd)}, Bank Mandiri ${formatRp(activeMonth.balances.mandiri)}, Dompet Tunai ${formatRp(activeMonth.balances.dompet)}

RINGKASAN TREN MULTI-BULAN:
${historyText}

RINCIAN KATEGORI PENGELUARAN (${activeMonth.label}):
${categoriesText || '- Belum ada kategori pengeluaran'}

MUTASI TRANSAKSI (${activeMonth.label}):
${txText || '- Belum ada transaksi'}`;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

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
          ? 'Fokus utama: jaga likuiditas antar rekening (Sleman, BPD, Mandiri, Dompet) dan stabilkan margin kas bulanan.'
          : 'Fokus utama: evaluasi menyeluruh pola pengeluaran bulanan, tren lintas bulan, dan rencana penghematan personal.';

      const contextText = formatMonthContext(activeMonthData, history || []);

      const response = await withRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: `${contextText}\n\n${focusInstruction}\n\nAnalisis pola pengeluaran periode ${activeMonthData.label} serta tren multi-bulan di atas, lalu berikan saran penghematan yang realistis, personal, dan berbasis angka nyata.`,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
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
                  description: 'Saran konkret 1-2 kalimat penempatan/pengaturan kas di Bank Sleman, BPD, Mandiri, dan Dompet Tunai.',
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
        })
      );

      const rawText = (response.text ?? '').trim();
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
      const { activeMonthData, history, question, chatHistory } = req.body as {
        activeMonthData?: AdvisorMonthPayload;
        history?: MonthOverviewPayload[];
        question?: string;
        chatHistory?: { role: 'user' | 'advisor'; text: string }[];
      };

      if (!activeMonthData || !question || !question.trim()) {
        res.status(400).json({ error: 'Pertanyaan dan data keuangan diperlukan.' });
        return;
      }

      const ai = getAiClient();
      const contextText = formatMonthContext(activeMonthData, history || []);
      const priorDialogue = (chatHistory || [])
        .slice(-6)
        .map((m) => `${m.role === 'user' ? 'Pengguna' : 'Penasihat'}: ${m.text}`)
        .join('\n');

      const prompt = `${contextText}

${priorDialogue ? `RIWAYAT PERCAKAPAN SEBELUMNYA:\n${priorDialogue}\n` : ''}PERTANYAAN PENGGUNA:
${question.trim()}`;

      const response = await withRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: prompt,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            systemInstruction:
              'Anda adalah AI Financial Advisor pribadi untuk dashboard keuangan keluarga Indonesia. Jawab pertanyaan pengguna secara ringkas, terstruktur, hangat, dan berbasis angka nyata dari data rekening/transaksi pengguna (sebutkan nominal Rupiah yang relevan). Gunakan poin-poin singkat yang mudah dipindai, maksimal sekitar 180 kata.',
          },
        })
      );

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
