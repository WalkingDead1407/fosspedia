// OAuth helpers shared by every provider: provider registry, token exchange,
// profile fetching, state cookie handling and redirect safety.

export type OAuthProfile = {
  id: string | number;
  // Display name from the provider, when it provides one.
  name: string | null;
  // Handle or username, used as a name fallback (GitHub).
  login?: string | null;
  avatarUrl: string | null;
  // Only set when the provider reports this email as verified.
  verifiedEmail: string | null;
};

export type OAuthConfig = { clientId: string; clientSecret: string };

type OAuthProvider = {
  authorizeUrl: string;
  tokenUrl: string;
  scope: string;
  authorizeParams?: Record<string, string>;
  tokenParams?: Record<string, string>;
  fetchProfile: (accessToken: string) => Promise<OAuthProfile>;
};

export const OAUTH_STATE_MAX_AGE_SECONDS = 60 * 10;

/** Only allow same-origin relative paths so a forged `next` cannot cause an open redirect. */
export function safeRedirectPath(path: string | null | undefined): string {
  if (!path) return "/";
  if (!path.startsWith("/") || path.startsWith("//") || path.startsWith("/\\"))
    return "/";
  return path;
}

export type OAuthState = { state: string; nextPath: string; from: string };

export function parseOAuthStateCookie(
  value: string | undefined
): OAuthState | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value) as Partial<OAuthState>;
    if (
      typeof parsed.state !== "string" ||
      typeof parsed.nextPath !== "string" ||
      (parsed.from !== "/login" && parsed.from !== "/register")
    ) {
      return null;
    }
    // Cookies can be crafted, so re-validate the redirect target.
    return {
      state: parsed.state,
      nextPath: safeRedirectPath(parsed.nextPath),
      from: parsed.from,
    };
  } catch {
    return null;
  }
}

/** Credentials of a provider, or null when the server is not configured for it. */
export function oauthConfig(provider: string): OAuthConfig | null {
  const prefix = `AUTH_${provider.toUpperCase()}`;
  const clientId = process.env[`${prefix}_ID`];
  const clientSecret = process.env[`${prefix}_SECRET`];
  if (!clientId || !clientSecret) return null;
  return { clientId, clientSecret };
}

export function getOAuthProvider(provider: string): OAuthProvider | null {
  return OAUTH_PROVIDERS[provider] ?? null;
}

export function buildAuthorizeUrl(
  provider: OAuthProvider,
  input: { clientId: string; redirectUri: string; state: string }
): string {
  const url = new URL(provider.authorizeUrl);
  url.searchParams.set("client_id", input.clientId);
  url.searchParams.set("redirect_uri", input.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", provider.scope);
  url.searchParams.set("state", input.state);
  for (const [key, value] of Object.entries(provider.authorizeParams ?? {})) {
    url.searchParams.set(key, value);
  }
  return url.toString();
}

export async function exchangeCodeForToken(
  provider: OAuthProvider,
  code: string,
  redirectUri: string,
  config: OAuthConfig
): Promise<string> {
  const response = await fetch(provider.tokenUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      code,
      redirect_uri: redirectUri,
      ...provider.tokenParams,
    }),
  });
  if (!response.ok) {
    throw new Error(
      `OAuth token exchange failed with status ${response.status}`
    );
  }
  const data = (await response.json()) as { access_token?: string };
  if (typeof data.access_token !== "string") {
    throw new Error("OAuth token exchange returned no access token");
  }
  return data.access_token;
}

async function fetchJson<T>(
  url: string,
  accessToken: string,
  accept = "application/json"
): Promise<T> {
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}`, Accept: accept },
  });
  if (!response.ok) {
    throw new Error(
      `OAuth provider request failed with status ${response.status}`
    );
  }
  return (await response.json()) as T;
}

async function fetchGithubProfile(accessToken: string): Promise<OAuthProfile> {
  const [user, emails] = await Promise.all([
    fetchJson<{
      id?: number;
      login?: string;
      name?: string | null;
      avatar_url?: string | null;
    }>(
      "https://api.github.com/user",
      accessToken,
      "application/vnd.github+json"
    ),
    fetchJson<Array<{ email: string; primary: boolean; verified: boolean }>>(
      "https://api.github.com/user/emails",
      accessToken,
      "application/vnd.github+json"
    ),
  ]);
  if (typeof user.id !== "number" || typeof user.login !== "string") {
    throw new Error("GitHub user response is missing id or login");
  }
  // Only a verified email may link or create an account.
  const verified = emails.filter((entry) => entry.verified);
  const email = verified.find((entry) => entry.primary) ?? verified[0];
  return {
    id: user.id,
    login: user.login,
    name: typeof user.name === "string" && user.name.trim() ? user.name : null,
    avatarUrl: typeof user.avatar_url === "string" ? user.avatar_url : null,
    verifiedEmail: email?.email ?? null,
  };
}

async function fetchGoogleProfile(accessToken: string): Promise<OAuthProfile> {
  const data = await fetchJson<{
    sub?: string;
    name?: string | null;
    email?: string | null;
    email_verified?: boolean;
    picture?: string | null;
  }>("https://openidconnect.googleapis.com/v1/userinfo", accessToken);
  if (typeof data.sub !== "string") {
    throw new Error("Google userinfo response is missing sub");
  }
  return {
    id: data.sub,
    name: typeof data.name === "string" && data.name.trim() ? data.name : null,
    avatarUrl: typeof data.picture === "string" ? data.picture : null,
    // Google only exposes the email when the account owner verified it.
    verifiedEmail:
      data.email_verified === true && typeof data.email === "string"
        ? data.email
        : null,
  };
}

export const OAUTH_PROVIDERS: Record<string, OAuthProvider> = {
  github: {
    authorizeUrl: "https://github.com/login/oauth/authorize",
    tokenUrl: "https://github.com/login/oauth/access_token",
    scope: "user:email",
    fetchProfile: fetchGithubProfile,
  },
  google: {
    authorizeUrl: "https://accounts.google.com/o/oauth2/v2/auth",
    tokenUrl: "https://oauth2.googleapis.com/token",
    scope: "openid email profile",
    authorizeParams: { access_type: "offline", prompt: "select_account" },
    tokenParams: { grant_type: "authorization_code" },
    fetchProfile: fetchGoogleProfile,
  },
};
