import { randomBytes } from "crypto";
import { NextResponse, type NextRequest } from "next/server";

import {
  OAUTH_STATE_MAX_AGE_SECONDS,
  buildAuthorizeUrl,
  getOAuthProvider,
  oauthConfig,
  safeRedirectPath,
} from "@/lib/oauth";

// Starts an OAuth flow: redirects to the provider with a CSRF state value
// stored in a short-lived HTTP-only cookie.
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ provider: string }> }
) {
  const { provider } = await params;
  const spec = getOAuthProvider(provider);
  if (!spec) return new NextResponse("Not found", { status: 404 });

  const url = new URL(request.url);
  const from =
    url.searchParams.get("from") === "/register" ? "/register" : "/login";

  const config = oauthConfig(provider);
  if (!config) {
    return NextResponse.redirect(
      new URL(`${from}?error=${provider}_unconfigured`, url.origin),
      303
    );
  }

  const state = randomBytes(32).toString("hex");
  const nextPath = safeRedirectPath(url.searchParams.get("next"));
  const redirectUri = new URL(
    `/api/auth/${provider}/callback`,
    url.origin
  ).toString();

  const response = NextResponse.redirect(
    buildAuthorizeUrl(spec, {
      clientId: config.clientId,
      redirectUri,
      state,
    })
  );
  response.cookies.set(
    `${provider}_oauth_state`,
    JSON.stringify({ state, nextPath, from }),
    {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: OAUTH_STATE_MAX_AGE_SECONDS,
    }
  );
  return response;
}
