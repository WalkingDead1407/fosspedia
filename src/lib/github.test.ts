import { afterEach, describe, expect, it, vi } from "vitest";

import {
  buildGithubAuthorizeUrl,
  exchangeCodeForToken,
  fetchGithubEmails,
  fetchGithubUserProfile,
  githubConfig,
  pickVerifiedEmail,
  safeRedirectPath,
  type GithubEmail,
} from "@/lib/github";

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.AUTH_GITHUB_ID;
  delete process.env.AUTH_GITHUB_SECRET;
});

describe("githubConfig", () => {
  it("is null when environment variables are missing", () => {
    expect(githubConfig()).toBeNull();
  });

  it("is null when only the client id is set", () => {
    process.env.AUTH_GITHUB_ID = "id";
    expect(githubConfig()).toBeNull();
  });

  it("returns both credentials when set", () => {
    process.env.AUTH_GITHUB_ID = "id";
    process.env.AUTH_GITHUB_SECRET = "secret";
    expect(githubConfig()).toEqual({ clientId: "id", clientSecret: "secret" });
  });
});

describe("buildGithubAuthorizeUrl", () => {
  it("contains client id, redirect uri, scope and state", () => {
    const url = new URL(
      buildGithubAuthorizeUrl({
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
    expect(url.searchParams.get("scope")).toBe("user:email");
    expect(url.searchParams.get("state")).toBe("abc123");
  });
});

describe("safeRedirectPath", () => {
  it("keeps relative paths", () => {
    expect(safeRedirectPath("/dashboard")).toBe("/dashboard");
    expect(safeRedirectPath("/quiz/abc?x=1")).toBe("/quiz/abc?x=1");
  });

  it("falls back to / for absolute urls and protocol-relative paths", () => {
    expect(safeRedirectPath("https://evil.example")).toBe("/");
    expect(safeRedirectPath("//evil.example")).toBe("/");
    expect(safeRedirectPath("/\\evil.example")).toBe("/");
    expect(safeRedirectPath("javascript:alert(1)")).toBe("/");
  });

  it("falls back to / for missing values", () => {
    expect(safeRedirectPath(null)).toBe("/");
    expect(safeRedirectPath(undefined)).toBe("/");
    expect(safeRedirectPath("")).toBe("/");
  });
});

describe("pickVerifiedEmail", () => {
  const emails = (overrides: Partial<GithubEmail>): GithubEmail => ({
    email: "dev@example.com",
    primary: false,
    verified: false,
    ...overrides,
  });

  it("prefers the primary verified email", () => {
    const list = [
      emails({
        email: "secondary@example.com",
        verified: true,
        primary: false,
      }),
      emails({ email: "primary@example.com", verified: true, primary: true }),
    ];
    expect(pickVerifiedEmail(list)).toBe("primary@example.com");
  });

  it("accepts a non-primary verified email when the primary is unverified", () => {
    const list = [
      emails({ email: "primary@example.com", verified: false, primary: true }),
      emails({ email: "other@example.com", verified: true, primary: false }),
    ];
    expect(pickVerifiedEmail(list)).toBe("other@example.com");
  });

  it("returns null when no email is verified", () => {
    const list = [
      emails({ email: "primary@example.com", verified: false, primary: true }),
      emails({ email: "other@example.com", verified: false, primary: false }),
    ];
    expect(pickVerifiedEmail(list)).toBeNull();
  });

  it("returns null for an empty list", () => {
    expect(pickVerifiedEmail([])).toBeNull();
  });
});

describe("exchangeCodeForToken", () => {
  const config = { clientId: "client-id", clientSecret: "client-secret" };

  it("posts the code and credentials and returns the access token", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ access_token: "token-1" }), {
        status: 200,
      })
    );
    vi.stubGlobal("fetch", fetchMock);

    const token = await exchangeCodeForToken(
      "code-1",
      "http://localhost:3000/api/auth/github/callback",
      config
    );
    expect(token).toBe("token-1");

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://github.com/login/oauth/access_token");
    expect(init.method).toBe("POST");
    const body = JSON.parse(init.body as string);
    expect(body).toEqual({
      client_id: "client-id",
      client_secret: "client-secret",
      code: "code-1",
      redirect_uri: "http://localhost:3000/api/auth/github/callback",
    });
  });

  it("throws when GitHub responds with an http error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("nope", { status: 400 }))
    );
    await expect(
      exchangeCodeForToken(
        "bad",
        "http://localhost:3000/api/auth/github/callback",
        config
      )
    ).rejects.toThrow("status 400");
  });

  it("throws when the response contains an oauth error instead of a token", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: "bad_verification_code" }), {
          status: 200,
        })
      )
    );
    await expect(
      exchangeCodeForToken(
        "bad",
        "http://localhost:3000/api/auth/github/callback",
        config
      )
    ).rejects.toThrow("no access token");
  });
});

describe("fetchGithubUserProfile", () => {
  it("maps the GitHub user payload to the app profile", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          id: 42,
          login: "octocat",
          name: "  ",
          avatar_url: "https://avatars.example.com/octocat.png",
        }),
        { status: 200 }
      )
    );
    vi.stubGlobal("fetch", fetchMock);

    const profile = await fetchGithubUserProfile("token-1");
    expect(profile).toEqual({
      id: 42,
      login: "octocat",
      name: null,
      avatarUrl: "https://avatars.example.com/octocat.png",
    });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.github.com/user");
    expect((init.headers as Record<string, string>).Authorization).toBe(
      "Bearer token-1"
    );
  });

  it("throws when the payload is missing id or login", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          new Response(JSON.stringify({ id: 42 }), { status: 200 })
        )
    );
    await expect(fetchGithubUserProfile("token-1")).rejects.toThrow(
      "missing id or login"
    );
  });
});

describe("fetchGithubEmails", () => {
  it("returns the parsed email list", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          new Response(
            JSON.stringify([
              { email: "dev@example.com", primary: true, verified: true },
            ]),
            { status: 200 }
          )
        )
    );
    const emails = await fetchGithubEmails("token-1");
    expect(emails).toEqual([
      { email: "dev@example.com", primary: true, verified: true },
    ]);
  });

  it("throws on a non-ok response", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("", { status: 401 }))
    );
    await expect(fetchGithubEmails("token-1")).rejects.toThrow("status 401");
  });
});
