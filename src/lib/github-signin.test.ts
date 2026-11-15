import { describe, expect, it } from "vitest";

import type { PrismaClient } from "@prisma/client";

import {
  isUniqueConstraintError,
  resolveGithubUser,
} from "@/lib/github-signin";

type FakeUser = {
  id: string;
  email: string;
  name: string;
  passwordHash: string | null;
  image: string | null;
  role: "USER" | "ADMIN";
};

type FakeAccount = {
  provider: string;
  providerAccountId: string;
  userId: string;
};

function uniqueError() {
  return Object.assign(new Error("Unique constraint failed"), {
    code: "P2002",
  });
}

function createFakeDb(
  options: { emailRace?: boolean; accountRace?: boolean } = {}
) {
  const users = new Map<string, FakeUser>();
  const accounts = new Map<string, FakeAccount>();
  let counter = 0;
  const accountKey = (provider: string, providerAccountId: string) =>
    `${provider}:${providerAccountId}`;

  const db = {
    oAuthAccount: {
      findUnique: async ({
        where,
      }: {
        where: {
          provider_providerAccountId: {
            provider: string;
            providerAccountId: string;
          };
        };
      }) =>
        accounts.get(
          accountKey(
            where.provider_providerAccountId.provider,
            where.provider_providerAccountId.providerAccountId
          )
        ) ?? null,
      create: async ({ data }: { data: FakeAccount }) => {
        if (accounts.has(accountKey(data.provider, data.providerAccountId))) {
          throw uniqueError();
        }
        if (options.accountRace) {
          options.accountRace = false;
          accounts.set(accountKey(data.provider, data.providerAccountId), data);
          throw uniqueError();
        }
        accounts.set(accountKey(data.provider, data.providerAccountId), data);
        return data;
      },
    },
    user: {
      findUnique: async ({
        where,
      }: {
        where: { id?: string; email?: string };
      }) => {
        if (where.id) return users.get(where.id) ?? null;
        return (
          [...users.values()].find((user) => user.email === where.email) ?? null
        );
      },
      create: async ({ data }: { data: Omit<FakeUser, "id"> }) => {
        if ([...users.values()].some((user) => user.email === data.email)) {
          throw uniqueError();
        }
        if (options.emailRace) {
          options.emailRace = false;
          const raced: FakeUser = { id: `raced-user`, ...data };
          users.set(raced.id, raced);
          throw uniqueError();
        }
        const user: FakeUser = { id: `user-${++counter}`, ...data };
        users.set(user.id, user);
        return user;
      },
    },
    $transaction: async (fn: (tx: unknown) => Promise<unknown>) => fn(db),
  };

  return {
    db: db as unknown as PrismaClient,
    users,
    accounts,
    addUser(user: FakeUser) {
      users.set(user.id, user);
    },
    addAccount(account: FakeAccount) {
      accounts.set(
        accountKey(account.provider, account.providerAccountId),
        account
      );
    },
  };
}

const profile = {
  id: 42,
  login: "octocat",
  name: "The Octocat",
  avatarUrl: "https://avatars.example.com/octocat.png",
  verifiedEmail: "octocat@example.com",
};

describe("isUniqueConstraintError", () => {
  it("matches prisma P2002 errors only", () => {
    expect(isUniqueConstraintError(uniqueError())).toBe(true);
    expect(isUniqueConstraintError(new Error("P2002 as text"))).toBe(false);
    expect(isUniqueConstraintError(undefined)).toBe(false);
  });
});

describe("resolveGithubUser", () => {
  it("reuses an existing provider account without writing anything", async () => {
    const fake = createFakeDb();
    fake.addUser({
      id: "u1",
      email: "octocat@example.com",
      name: "Local Name",
      passwordHash: "hash",
      image: null,
      role: "USER",
    });
    fake.addAccount({
      provider: "github",
      providerAccountId: "42",
      userId: "u1",
    });

    const result = await resolveGithubUser(fake.db, profile);

    expect(result).toEqual({ ok: true, userId: "u1" });
    expect(fake.users.size).toBe(1);
    expect(fake.accounts.size).toBe(1);
  });

  it("links an existing local account when GitHub verified the same email", async () => {
    const fake = createFakeDb();
    fake.addUser({
      id: "u1",
      email: "octocat@example.com",
      name: "Local Name",
      passwordHash: "hash",
      image: null,
      role: "USER",
    });

    const result = await resolveGithubUser(fake.db, profile);

    expect(result).toEqual({ ok: true, userId: "u1" });
    expect(fake.users.size).toBe(1);
    expect([...fake.accounts.values()]).toEqual([
      { provider: "github", providerAccountId: "42", userId: "u1" },
    ]);
  });

  it("keeps existing profile fields when linking", async () => {
    const fake = createFakeDb();
    fake.addUser({
      id: "u1",
      email: "octocat@example.com",
      name: "Local Name",
      passwordHash: "hash",
      image: null,
      role: "USER",
    });

    await resolveGithubUser(fake.db, profile);

    const user = fake.users.get("u1");
    expect(user?.name).toBe("Local Name");
    expect(user?.passwordHash).toBe("hash");
    expect(user?.image).toBeNull();
  });

  it("creates a new user with GitHub profile data and no password", async () => {
    const fake = createFakeDb();

    const result = await resolveGithubUser(fake.db, profile);

    expect(result).toEqual({ ok: true, userId: "user-1" });
    const user = fake.users.get("user-1");
    expect(user).toEqual({
      id: "user-1",
      email: "octocat@example.com",
      name: "The Octocat",
      passwordHash: null,
      image: "https://avatars.example.com/octocat.png",
      role: "USER",
    });
    expect([...fake.accounts.values()]).toEqual([
      { provider: "github", providerAccountId: "42", userId: "user-1" },
    ]);
  });

  it("falls back to the GitHub username when the profile has no name", async () => {
    const fake = createFakeDb();

    await resolveGithubUser(fake.db, { ...profile, name: null });

    expect(fake.users.get("user-1")?.name).toBe("octocat");
  });

  it("fails safely and writes nothing without a verified email", async () => {
    const fake = createFakeDb();
    fake.addUser({
      id: "u1",
      email: "octocat@example.com",
      name: "Local Name",
      passwordHash: "hash",
      image: null,
      role: "USER",
    });

    const result = await resolveGithubUser(fake.db, {
      ...profile,
      verifiedEmail: null,
    });

    expect(result).toEqual({ ok: false, code: "email_missing" });
    expect(fake.users.size).toBe(1);
    expect(fake.accounts.size).toBe(0);
  });

  it("links to the account of a concurrent registration that claimed the email", async () => {
    const fake = createFakeDb({ emailRace: true });

    const result = await resolveGithubUser(fake.db, profile);

    expect(result).toEqual({ ok: true, userId: "raced-user" });
    expect([...fake.accounts.values()]).toEqual([
      { provider: "github", providerAccountId: "42", userId: "raced-user" },
    ]);
  });

  it("recovers when a concurrent sign-in already created the provider account", async () => {
    // accountRace: create() throws P2002 while inserting, like a parallel request winning
    const fake = createFakeDb({ accountRace: true });
    fake.addUser({
      id: "u1",
      email: "octocat@example.com",
      name: "Local Name",
      passwordHash: "hash",
      image: null,
      role: "USER",
    });

    const result = await resolveGithubUser(fake.db, profile);

    expect(result).toEqual({ ok: true, userId: "u1" });
    expect(fake.accounts.size).toBe(1);
  });
});
