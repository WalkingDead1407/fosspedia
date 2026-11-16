import { afterEach, describe, expect, it, mock } from "bun:test";

import {
  buildAuthorizeUrl,
  exchangeCodeForToken,
  getOAuthProvider,
  oauthConfig,
  parseOAuthStateCookie,
  safeRedirectPath,
} from "@/lib/oauth";

const originalFetch = globalThis.fetch;

function stubFetch(response: Response) {
  const fetchMock = mock(
    async (_url: string | URL | Request, _init?: RequestInit) => response
  );
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  return fetchMock;
}

function stubFetchByUrl(responses: Record<string, Response>) {
  const fetchMock = mock(async (input: string | URL | Request) => {
    const response = responses[String(input)];
    if (!response) throw new Error(`unexpected request to ${String(input)}`);
    return response;
  });
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  return fetchMock;
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status });
}

afterEach(() => {
  globalThis.fetch = originalFetch;
  for (const key of Object.keys(process.env)) {
    if (key.startsWith("AUTH_GITHUB_") || key.startsWith("AUTH_GOOGLE_")) {
      delete process.env[key];
    }
  }
});

describe("safeRedirectPath", () => {
  it("keeps relative paths and rejects everything else", () => {
    expect(safeRedirectPath("/dashboard")).toBe("/dashboard");
    expect(safeRedirectPath("/quiz/abc?x=1")).toBe("/quiz/abc?x=1");
    expect(safeRedirectPath("https://evil.example")).toBe("/");
    expect(safeRedirectPath("//evil.example")).toBe("/");
    expect(safeRedirectPath("/\\evil.example")).toBe("/");
    expect(safeRedirectPath("javascript:alert(1)")).toBe("/");
    expect(safeRedirectPath(null)).toBe("/");
    expect(safeRedirectPath("")).toBe("/");
  });
});

describe("parseOAuthStateCookie", () => {
  it("reads a valid cookie and rejects crafted or broken ones", () => {
    const valid = { state: "abc123", nextPath: "/dashboard", from: "/login" };
    expect(parseOAuthStateCookie(JSON.stringify(valid))).toEqual(valid);
    expect(
      parseOAuthStateCookie(
        JSON.stringify({ ...valid, nextPath: "https://evil.example" })
      )?.nextPath
    ).toBe("/");
    expect(parseOAuthStateCookie(undefined)).toBeNull();
    expect(parseOAuthStateCookie("not-json")).toBeNull();
    expect(parseOAuthStateCookie(JSON.stringify({ state: "abc" }))).toBeNull();
    expect(
      parseOAuthStateCookie(
        JSON.stringify({ state: "abc", nextPath: "/", from: "/evil" })
      )
    ).toBeNull();
  });
});

describe("oauthConfig", () => {
  it("needs both credentials of the provider", () => {
    expect(oauthConfig("github")).toBeNull();
    process.env.AUTH_GITHUB_ID = "id";
    expect(oauthConfig("github")).toBeNull();
    process.env.AUTH_GITHUB_SECRET = "secret";
    process.env.AUTH_GOOGLE_ID = "google-id";
    process.env.AUTH_GOOGLE_SECRET = "google-secret";
    expect(oauthConfig("github")).toEqual({
      clientId: "id",
      clientSecret: "secret",
    });
    expect(oauthConfig("google")).toEqual({
      clientId: "google-id",
      clientSecret: "google-secret",
    });
  });
});

describe("buildAuthorizeUrl", () => {
  it("builds the GitHub authorize url", () => {
    const url = new URL(
      buildAuthorizeUrl(getOAuthProvider("github")!, {
        clientId: "client-id",
        redirectUri: "http://localhost:3000/api/auth/github/callback",
        state: "abc123",
      })
    );
    expect(url.origin + url.pathname).toBe(
      "https://github.com/login/oauth/authorize"
    );
    expect(url.searchParams.get("client_id")).toBe("client-id");
    expect(url.searchParams.get("redirect_uri")).toBe(
      "http://localhost:3000/api/auth/github/callback"
    );
    expect(url.searchParams.get("response_type")).toBe("code");
    expect(url.searchParams.get("scope")).toBe("user:email");
    expect(url.searchParams.get("state")).toBe("abc123");
  });

  it("builds the Google authorize url with account selection", () => {
    const url = new URL(
      buildAuthorizeUrl(getOAuthProvider("google")!, {
        clientId: "client-id",
        redirectUri: "http://localhost:3000/api/auth/google/callback",
        state: "abc123",
      })
    );
    expect(url.origin + url.pathname).toBe(
      "https://accounts.google.com/o/oauth2/v2/auth"
    );
    expect(url.searchParams.get("scope")).toBe("openid email profile");
    expect(url.searchParams.get("state")).toBe("abc123");
    expect(url.searchParams.get("prompt")).toBe("select_account");
    expect(url.searchParams.get("access_type")).toBe("offline");
  });
});

describe("exchangeCodeForToken", () => {
  const config = { clientId: "client-id", clientSecret: "client-secret" };

  it("posts the code and credentials and returns the access token", async () => {
    const fetchMock = stubFetch(json({ access_token: "token-1" }));

    const token = await exchangeCodeForToken(
      getOAuthProvider("github")!,
      "code-1",
      "http://localhost:3000/api/auth/github/callback",
      config
    );
    expect(token).toBe("token-1");

    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toBe("https://github.com/login/oauth/access_token");
    expect(init?.method).toBe("POST");
    expect(JSON.parse(init?.body as string)).toEqual({
      client_id: "client-id",
      client_secret: "client-secret",
      code: "code-1",
      redirect_uri: "http://localhost:3000/api/auth/github/callback",
    });
  });

  it("sends the authorization code grant for Google", async () => {
    const fetchMock = stubFetch(json({ access_token: "token-1" }));

    await exchangeCodeForToken(
      getOAuthProvider("google")!,
      "code-1",
      "http://localhost:3000/api/auth/google/callback",
      config
    );

    const [, init] = fetchMock.mock.calls[0];
    expect(JSON.parse(init?.body as string).grant_type).toBe(
      "authorization_code"
    );
  });

  it("throws on an http error or a response without a token", async () => {
    stubFetch(new Response("nope", { status: 400 }));
    await expect(
      exchangeCodeForToken(
        getOAuthProvider("github")!,
        "bad",
        "http://localhost:3000/api/auth/github/callback",
        config
      )
    ).rejects.toThrow("status 400");

    stubFetch(json({ error: "bad_verification_code" }));
    await expect(
      exchangeCodeForToken(
        getOAuthProvider("github")!,
        "bad",
        "http://localhost:3000/api/auth/github/callback",
        config
      )
    ).rejects.toThrow("no access token");
  });
});

describe("GitHub profile", () => {
  const provider = getOAuthProvider("github")!;

  it("maps the user payload and picks the primary verified email", async () => {
    stubFetchByUrl({
      "https://api.github.com/user": json({
        id: 42,
        login: "octocat",
        name: "  ",
        avatar_url: "https://avatars.example.com/octocat.png",
      }),
      "https://api.github.com/user/emails": json([
        { email: "other@example.com", primary: false, verified: true },
        { email: "primary@example.com", primary: true, verified: true },
      ]),
    });

    expect(await provider.fetchProfile("token-1")).toEqual({
      id: 42,
      login: "octocat",
      name: null,
      avatarUrl: "https://avatars.example.com/octocat.png",
      verifiedEmail: "primary@example.com",
    });
  });

  it("never trusts an unverified email", async () => {
    stubFetchByUrl({
      "https://api.github.com/user": json({ id: 42, login: "octocat" }),
      "https://api.github.com/user/emails": json([
        { email: "primary@example.com", primary: true, verified: false },
        { email: "other@example.com", primary: false, verified: true },
      ]),
    });

    expect((await provider.fetchProfile("token-1")).verifiedEmail).toBe(
      "other@example.com"
    );
  });

  it("throws on a broken payload or a non-ok response", async () => {
    stubFetchByUrl({
      "https://api.github.com/user": json({ id: 42 }),
      "https://api.github.com/user/emails": json([]),
    });
    await expect(provider.fetchProfile("token-1")).rejects.toThrow(
      "missing id or login"
    );

    stubFetch(new Response("", { status: 401 }));
    await expect(provider.fetchProfile("token-1")).rejects.toThrow(
      "status 401"
    );
  });
});

describe("Google profile", () => {
  const provider = getOAuthProvider("google")!;

  it("maps the userinfo payload to the app profile", async () => {
    const fetchMock = stubFetch(
      json({
        sub: "1234567890",
        name: "  ",
        email: "dev@example.com",
        email_verified: true,
        picture: "https://lh3.googleusercontent.com/a/g.png",
      })
    );

    expect(await provider.fetchProfile("token-1")).toEqual({
      id: "1234567890",
      name: null,
      avatarUrl: "https://lh3.googleusercontent.com/a/g.png",
      verifiedEmail: "dev@example.com",
    });
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toBe(
      "https://openidconnect.googleapis.com/v1/userinfo"
    );
    expect((init?.headers as Record<string, string>).Authorization).toBe(
      "Bearer token-1"
    );
  });

  it("reports an unverified email as missing", async () => {
    stubFetch(
      json({
        sub: "1234567890",
        email: "dev@example.com",
        email_verified: false,
      })
    );

    expect((await provider.fetchProfile("token-1")).verifiedEmail).toBeNull();
  });

  it("throws on a broken payload or a non-ok response", async () => {
    stubFetch(json({}));
    await expect(provider.fetchProfile("token-1")).rejects.toThrow(
      "missing sub"
    );

    stubFetch(new Response("", { status: 401 }));
    await expect(provider.fetchProfile("token-1")).rejects.toThrow(
      "status 401"
    );
  });
});
