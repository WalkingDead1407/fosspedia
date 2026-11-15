// Resolves a GitHub sign-in to a local user: finds an existing provider link,
// links a verified GitHub email to an existing local account, or creates a new user.

import type { PrismaClient } from "@prisma/client";

import type { GithubUserProfile } from "@/lib/github";

export const GITHUB_PROVIDER = "github";

export type GithubSigninProfile = GithubUserProfile & {
  // Only set when GitHub reports this email as verified.
  verifiedEmail: string | null;
};

export type GithubSigninResult =
  { ok: true; userId: string } | { ok: false; code: "email_missing" };

export function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    (error as { code?: unknown }).code === "P2002"
  );
}

/**
 * Resolve the local user for a GitHub sign-in. Repeated sign-ins reuse the stored
 * provider account. An existing local account is linked only when GitHub has
 * verified that the same email belongs to this GitHub user, so an unverified
 * match never grants access. New users get a regular USER profile with the
 * GitHub display name (or username) and avatar; existing profile fields are
 * never overwritten.
 */
export async function resolveGithubUser(
  db: PrismaClient,
  profile: GithubSigninProfile
): Promise<GithubSigninResult> {
  const providerAccountId = String(profile.id);

  const accountWhere = {
    provider_providerAccountId: {
      provider: GITHUB_PROVIDER,
      providerAccountId,
    },
  };
  const existingAccount = await db.oAuthAccount.findUnique({
    where: accountWhere,
    select: { userId: true },
  });
  if (existingAccount) return { ok: true, userId: existingAccount.userId };

  if (!profile.verifiedEmail) return { ok: false, code: "email_missing" };

  const accountData = { provider: GITHUB_PROVIDER, providerAccountId };

  const existingUser = await db.user.findUnique({
    where: { email: profile.verifiedEmail },
    select: { id: true },
  });
  if (existingUser) {
    try {
      await db.oAuthAccount.create({
        data: { ...accountData, userId: existingUser.id },
      });
      return { ok: true, userId: existingUser.id };
    } catch (error) {
      if (!isUniqueConstraintError(error)) throw error;
      // A concurrent sign-in already linked this GitHub account.
      const racedAccount = await db.oAuthAccount.findUnique({
        where: accountWhere,
        select: { userId: true },
      });
      if (racedAccount) return { ok: true, userId: racedAccount.userId };
      throw error;
    }
  }

  try {
    const created = await db.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: profile.verifiedEmail as string,
          name: profile.name ?? profile.login,
          passwordHash: null,
          image: profile.avatarUrl,
          role: "USER",
        },
        select: { id: true },
      });
      await tx.oAuthAccount.create({
        data: { ...accountData, userId: user.id },
      });
      return user;
    });
    return { ok: true, userId: created.id };
  } catch (error) {
    if (!isUniqueConstraintError(error)) throw error;
    // A concurrent registration claimed the email; link to that account instead.
    const racedUser = await db.user.findUnique({
      where: { email: profile.verifiedEmail },
      select: { id: true },
    });
    if (!racedUser) throw error;
    try {
      await db.oAuthAccount.create({
        data: { ...accountData, userId: racedUser.id },
      });
      return { ok: true, userId: racedUser.id };
    } catch (retry) {
      if (!isUniqueConstraintError(retry)) throw retry;
      const racedAccount = await db.oAuthAccount.findUnique({
        where: accountWhere,
        select: { userId: true },
      });
      if (racedAccount) return { ok: true, userId: racedAccount.userId };
      throw retry;
    }
  }
}
