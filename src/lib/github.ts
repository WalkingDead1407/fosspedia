// GitHub OAuth helpers: authorize URL, token exchange and profile fetching.
// Reused by /api/auth/github and /api/auth/github/callback.

export const GITHUB_STATE_COOKIE = "github_oauth_state";
export const GITHUB_OAUTH_STATE_MAX_AGE_SECONDS = 60 * 10;

const AUTHORIZE_URL = "https://github.com/login/oauth/authorize";
const TOKEN_URL = "https://github.com/login/oauth/access_token";
const USER_URL = "https://api.github.com/user";
const EMAILS_URL = "https://api.github.com/user/emails";
const SCOPE = "user:email";

export type GithubConfig = { clientId: string; clientSecret: string };

export function githubConfig(): GithubConfig | null {
  const clientId = process.env.AUTH_GITHUB_ID;
  const clientSecret = process.env.AUTH_GITHUB_SECRET;
  if (!clientId || !clientSecret) return null;
  return { clientId, clientSecret };
}

/** Only allow same-origin relative paths so a forged `next` cannot cause an open redirect. */
export function safeRedirectPath(path: string | null | undefined): string {
  if (!path) return "/";
  if (!path.startsWith("/") || path.startsWith("//") || path.startsWith("/\\"))
    return "/";
  return path;
}

export function buildGithubAuthorizeUrl(input: {
  clientId: string;
  redirectUri: string;
  state: string;
}): string {
  const url = new URL(AUTHORIZE_URL);
  url.searchParams.set("client_id", input.clientId);
  url.searchParams.set("redirect_uri", input.redirectUri);
  url.searchParams.set("scope", SCOPE);
  url.searchParams.set("state", input.state);
  return url.toString();
}

export type GithubEmail = {
  email: string;
  primary: boolean;
  verified: boolean;
};

export async function exchangeCodeForToken(
  code: string,
  redirectUri: string,
  config: GithubConfig
): Promise<string> {
  const response = await fetch(TOKEN_URL, {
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
    }),
  });
  if (!response.ok) {
    throw new Error(
      `GitHub token exchange failed with status ${response.status}`
    );
  }
  const data = (await response.json()) as {
    access_token?: string;
    error?: unknown;
  };
  if (typeof data.access_token !== "string") {
    throw new Error("GitHub token exchange returned no access token");
  }
  return data.access_token;
}

export type GithubUserProfile = {
  id: number;
  login: string;
  name: string | null;
  avatarUrl: string | null;
};

async function githubApi<T>(url: string, accessToken: string): Promise<T> {
  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: "application/vnd.github+json",
    },
  });
  if (!response.ok) {
    throw new Error(`GitHub API request failed with status ${response.status}`);
  }
  return (await response.json()) as T;
}

export async function fetchGithubUserProfile(
  accessToken: string
): Promise<GithubUserProfile> {
  const data = await githubApi<{
    id?: number;
    login?: string;
    name?: string | null;
    avatar_url?: string | null;
  }>(USER_URL, accessToken);
  if (typeof data.id !== "number" || typeof data.login !== "string") {
    throw new Error("GitHub user response is missing id or login");
  }
  return {
    id: data.id,
    login: data.login,
    name: typeof data.name === "string" && data.name.trim() ? data.name : null,
    avatarUrl: typeof data.avatar_url === "string" ? data.avatar_url : null,
  };
}

export async function fetchGithubEmails(
  accessToken: string
): Promise<GithubEmail[]> {
  return githubApi<GithubEmail[]>(EMAILS_URL, accessToken);
}

/** Pick the primary verified email, or any other verified one. Unverified emails never qualify. */
export function pickVerifiedEmail(emails: GithubEmail[]): string | null {
  const verified = emails.filter((entry) => entry.verified);
  if (verified.length === 0) return null;
  return (verified.find((entry) => entry.primary) ?? verified[0]).email;
}
