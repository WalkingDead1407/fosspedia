import { NextResponse, type NextRequest } from "next/server";

import { SESSION_COOKIE, createSessionToken } from "@/lib/auth";
import { SESSION_MAX_AGE_SECONDS } from "@/lib/jwt";
import {
  exchangeCodeForToken,
  getOAuthProvider,
  oauthConfig,
  parseOAuthStateCookie,
} from "@/lib/oauth";
import { resolveOAuthUser } from "@/lib/oauth-signin";
import { prisma } from "@/lib/prisma";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ provider: string }> }
) {
  const { provider } = await params;
  const spec = getOAuthProvider(provider);
  if (!spec) return new NextResponse("Not found", { status: 404 });

  const url = new URL(request.url);
  const stateCookie = `${provider}_oauth_state`;
  const oauthState = parseOAuthStateCookie(
    request.cookies.get(stateCookie)?.value
  );

  const errorRedirect = (code: string) => {
    const target = new URL(oauthState?.from ?? "/login", url.origin);
    target.searchParams.set("error", code);
    const response = NextResponse.redirect(target, 303);
    response.cookies.delete(stateCookie);
    return response;
  };

  // The provider reports a user-cancelled or failed authorization this way.
  if (url.searchParams.get("error")) return errorRedirect(`${provider}_denied`);

  const returnedState = url.searchParams.get("state");
  if (!oauthState || !returnedState || returnedState !== oauthState.state) {
    return errorRedirect(`${provider}_state`);
  }

  const config = oauthConfig(provider);
  if (!config) return errorRedirect(`${provider}_unconfigured`);

  const code = url.searchParams.get("code");
  if (!code) return errorRedirect(`${provider}_failed`);

  try {
    const redirectUri = new URL(
      `/api/auth/${provider}/callback`,
      url.origin
    ).toString();
    const accessToken = await exchangeCodeForToken(
      spec,
      code,
      redirectUri,
      config
    );
    const profile = await spec.fetchProfile(accessToken);

    const result = await resolveOAuthUser(prisma, provider, profile);
    if (!result.ok) return errorRedirect(`${provider}_email_missing`);

    const user = await prisma.user.findUnique({
      where: { id: result.userId },
      select: { id: true, name: true, email: true, role: true },
    });
    if (!user) return errorRedirect(`${provider}_failed`);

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
    response.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: SESSION_MAX_AGE_SECONDS,
    });
    response.cookies.delete(stateCookie);
    return response;
  } catch {
    return errorRedirect(`${provider}_failed`);
  }
}
