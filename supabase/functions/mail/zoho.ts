export type ZohoConfig = {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
  accountId: string;
  accountsBase: string;
  mailBase: string;
  fromAddress: string;
};

type Token = { accessToken: string; expiresAt: number };
let tokenCache: Token | null = null;

type FetchLike = typeof fetch;

export async function getZohoAccessToken(config: ZohoConfig, fetcher: FetchLike = fetch): Promise<string> {
  if (tokenCache && tokenCache.expiresAt > Date.now() + 60_000) return tokenCache.accessToken;
  const url = new URL(`${config.accountsBase.replace(/\/$/, "")}/oauth/v2/token`);
  for (const [key, value] of Object.entries({
    grant_type: "refresh_token",
    client_id: config.clientId,
    client_secret: config.clientSecret,
    refresh_token: config.refreshToken,
  })) url.searchParams.set(key, value);
  const response = await fetcher(url, { method: "POST", signal: AbortSignal.timeout(15_000) });
  const data = await response.json().catch(() => null) as { access_token?: string; expires_in?: number; error?: string } | null;
  if (!response.ok || !data?.access_token) throw new Error(`Zoho token HTTP ${response.status}${data?.error ? `: ${data.error}` : ""}`);
  tokenCache = { accessToken: data.access_token, expiresAt: Date.now() + Math.max(60, data.expires_in ?? 3600) * 1000 };
  return tokenCache.accessToken;
}

export function clearZohoTokenCache() {
  tokenCache = null;
}

export async function sendZohoMail(
  config: ZohoConfig,
  message: { to: string; cc?: string[]; subject: string; html: string },
  fetcher: FetchLike = fetch,
): Promise<string | null> {
  async function send(token: string) {
    return fetcher(`${config.mailBase.replace(/\/$/, "")}/api/accounts/${encodeURIComponent(config.accountId)}/messages`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        Authorization: `Zoho-oauthtoken ${token}`,
      },
      body: JSON.stringify({
        fromAddress: config.fromAddress,
        toAddress: message.to,
        ...(message.cc?.length ? { ccAddress: message.cc.join(",") } : {}),
        subject: message.subject,
        content: message.html,
        mailFormat: "html",
        encoding: "UTF-8",
      }),
      signal: AbortSignal.timeout(20_000),
    });
  }

  let response = await send(await getZohoAccessToken(config, fetcher));
  if (response.status === 401) {
    clearZohoTokenCache();
    response = await send(await getZohoAccessToken(config, fetcher));
  }
  const data = await response.json().catch(() => null) as { status?: { code?: number; description?: string }; data?: { messageId?: string } } | null;
  if (!response.ok || Number(data?.status?.code) !== 200) {
    throw new Error(`Zoho send HTTP ${response.status}${data?.status?.description ? `: ${data.status.description}` : ""}`);
  }
  return data?.data?.messageId ?? null;
}
