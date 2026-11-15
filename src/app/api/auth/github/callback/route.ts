import { NextResponse, type NextRequest } from "next/server";

import {
  SESSION_COOKIE,
  createSessionToken,
  sessionCookieOptions,
} from "@/lib/auth";
import {
  GITHUB_STATE_COOKIE,
  exchangeCodeForToken,
  fetchGithubEmails,
  fetchGithubUserProfile,
  githubConfig,
  pickVerifiedEmail,
  safeRedirectPath,
} from "@/lib/github";
import { resolveGithubUser } from "@/lib/github-signin";
import { prisma } from "@/lib/prisma";

type OAuthState = { state: string; nextPath: string; from: string };

function parseStateCookie(value: string | undefined): OAuthState | null {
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

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const oauthState = parseStateCookie(
    request.cookies.get(GITHUB_STATE_COOKIE)?.value
  );

  const errorRedirect = (code: string) => {
    const target = new URL(oauthState?.from ?? "/login", url.origin);
    target.searchParams.set("error", code);
    const response = NextResponse.redirect(target, 303);
    response.cookies.delete(GITHUB_STATE_COOKIE);
    return response;
  };

  // GitHub reports a user-cancelled or failed authorization this way.
  if (url.searchParams.get("error")) return errorRedirect("github_denied");

  const returnedState = url.searchParams.get("state");
  if (!oauthState || !returnedState || returnedState !== oauthState.state) {
    return errorRedirect("github_state");
  }

  const config = githubConfig();
  if (!config) return errorRedirect("github_unconfigured");

  const code = url.searchParams.get("code");
  if (!code) return errorRedirect("github_failed");

  try {
    const redirectUri = new URL(
      "/api/auth/github/callback",
      url.origin
    ).toString();
    const accessToken = await exchangeCodeForToken(code, redirectUri, config);
    const [profile, emails] = await Promise.all([
      fetchGithubUserProfile(accessToken),
      fetchGithubEmails(accessToken),
    ]);

    const result = await resolveGithubUser(prisma, {
      ...profile,
      verifiedEmail: pickVerifiedEmail(emails),
    });
    if (!result.ok) return errorRedirect("github_email_missing");

    const user = await prisma.user.findUnique({
      where: { id: result.userId },
      select: { id: true, name: true, email: true, role: true },
    });
    if (!user) return errorRedirect("github_failed");

    const token = await createSessionToken({
      userId: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    });

    const response = NextResponse.redirect(
      new URL(oauthState.nextPath, url.origin),
      303
    );
    response.cookies.set(SESSION_COOKIE, token, sessionCookieOptions());
    response.cookies.delete(GITHUB_STATE_COOKIE);
    return response;
  } catch {
    return errorRedirect("github_failed");
  }
}
