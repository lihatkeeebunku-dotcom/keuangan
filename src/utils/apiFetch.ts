let lastWarmAt = 0;

async function warmApiSession(): Promise<boolean> {
  try {
    const res = await fetch('/api/health', {
      method: 'GET',
      credentials: 'same-origin',
      redirect: 'follow',
      cache: 'no-store',
    });
    if (!res.ok) return false;
    const text = await res.text();
    const trimmed = text.trimStart();
    if (trimmed.startsWith('<')) return false;
    const parsed = JSON.parse(text) as { ok?: boolean };
    if (parsed?.ok) {
      lastWarmAt = Date.now();
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export async function postJsonApi<TResponse>(
  url: string,
  body: unknown,
  options?: { retriesOnWarmup?: number; retryDelayMs?: number; timeoutMs?: number }
): Promise<TResponse> {
  const maxRetries = options?.retriesOnWarmup ?? 2;
  const retryDelayMs = options?.retryDelayMs ?? 1500;
  const timeoutMs = options?.timeoutMs ?? 45_000;

  // Proactively refresh the 60s proxy auth cache via GET before sending POST body
  // so multi-turn AI chat and receipt scanning never get interrupted by 302 redirects.
  if (Date.now() - lastWarmAt > 45_000) {
    await warmApiSession();
  }

  let authRetried = false;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    let response: Response;
    try {
      response = await fetch(url, {
        method: 'POST',
        credentials: 'same-origin',
        redirect: 'manual',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
    } catch (fetchErr) {
      clearTimeout(timeoutId);
      if (fetchErr instanceof Error && fetchErr.name === 'AbortError') {
        if (attempt < maxRetries) {
          await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
          continue;
        }
        throw new Error(
          'Waktu tunggu pemrosesan habis karena koneksi lambat atau file terlalu besar. Silakan coba lagi.'
        );
      }
      if (attempt < maxRetries) {
        await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
        continue;
      }
      throw new Error(
        'Gagal terhubung ke server. Periksa koneksi internet Anda lalu coba lagi.'
      );
    } finally {
      clearTimeout(timeoutId);
    }

    if (
      response.type === 'opaqueredirect' ||
      response.status === 0 ||
      response.redirected ||
      response.status === 405
    ) {
      if (!authRetried) {
        authRetried = true;
        const warmed = await warmApiSession();
        if (warmed) {
          attempt--;
          continue;
        }
      }
      throw new Error(
        'Koneksi sesi sempat terputus dan belum bisa diperbarui otomatis. Silakan muat ulang halaman satu kali, lalu coba lagi.'
      );
    }

    const rawText = await response.text();
    const trimmed = rawText.trimStart();
    const looksLikeHtml =
      trimmed.startsWith('<!DOCTYPE') ||
      trimmed.startsWith('<!doctype') ||
      trimmed.startsWith('<html') ||
      trimmed.startsWith('<HTML');

    const isTransientGateway =
      response.status === 502 || response.status === 503 || response.status === 504;

    if ((isTransientGateway || (looksLikeHtml && response.status >= 500)) && attempt < maxRetries) {
      await new Promise((resolve) => setTimeout(resolve, retryDelayMs * (attempt + 1)));
      continue;
    }

    let parsed: Record<string, unknown> | null = null;
    if (rawText && !looksLikeHtml) {
      try {
        parsed = JSON.parse(rawText) as Record<string, unknown>;
      } catch {
        parsed = null;
      }
    }

    if (parsed !== null) {
      lastWarmAt = Date.now();
      if (!response.ok) {
        const apiError =
          typeof parsed.error === 'string' && parsed.error.trim()
            ? parsed.error
            : `Permintaan gagal diproses (HTTP ${response.status}).`;
        throw new Error(apiError);
      }
      return parsed as TResponse;
    }

    if (response.status === 413) {
      throw new Error(
        'Ukuran foto terlalu besar untuk diproses server. Silakan pilih foto beresolusi lebih kecil.'
      );
    }

    if (isTransientGateway) {
      throw new Error(
        'Server AI sedang memulai atau sibuk sementara. Silakan tunggu beberapa detik lalu coba lagi.'
      );
    }

    if (looksLikeHtml) {
      if (!authRetried) {
        authRetried = true;
        const warmed = await warmApiSession();
        if (warmed) {
          attempt--;
          continue;
        }
      }
      throw new Error(
        'Koneksi ke server sempat terganggu. Silakan muat ulang halaman lalu coba lagi.'
      );
    }

    throw new Error(
      `Respons server tidak valid (HTTP ${response.status}). Silakan coba beberapa saat lagi.`
    );
  }

  throw new Error('Server tidak merespons. Silakan coba lagi.');
}
