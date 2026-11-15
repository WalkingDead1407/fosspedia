import { randomBytes } from "crypto";
import { NextResponse, type NextRequest } from "next/server";

import {
  GITHUB_OAUTH_STATE_MAX_AGE_SECONDS,
  GITHUB_STATE_COOKIE,
  buildGithubAuthorizeUrl,
  githubConfig,
  safeRedirectPath,
} from "@/lib/github";

// Starts the GitHub OAuth flow: redirects to GitHub with a CSRF state value
// stored in a short-lived HTTP-only cookie.
export async function GET(request: NextRequest) {
  const url = new URL(request.url);

  const config = githubConfig();
  if (!config) {
    const from =
      url.searchParams.get("from") === "/register" ? "/register" : "/login";
    return NextResponse.redirect(
      new URL(`${from}?error=github_unconfigured`, url.origin),
      303
    );
  }

  const state = randomBytes(32).toString("hex");
  const nextPath = safeRedirectPath(url.searchParams.get("next"));
  const from =
    url.searchParams.get("from") === "/register" ? "/register" : "/login";

  const redirectUri = new URL(
    "/api/auth/github/callback",
    url.origin
  ).toString();
  const authorizeUrl = buildGithubAuthorizeUrl({
    clientId: config.clientId,
    redirectUri,
    state,
  });

  const response = NextResponse.redirect(authorizeUrl);
  response.cookies.set(
    GITHUB_STATE_COOKIE,
    JSON.stringify({ state, nextPath, from }),
    {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: GITHUB_OAUTH_STATE_MAX_AGE_SECONDS,
    }
  );
  return response;
}
