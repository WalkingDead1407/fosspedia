import { Suspense } from "react";
import { redirect } from "next/navigation";

import { AuthForm } from "@/components/AuthForm";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function RegisterPage() {
  if (await getSession()) redirect("/dashboard");

  return (
    <Suspense
      fallback={
        <div className="mx-auto h-72 w-full max-w-md animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
      }
    >
      <AuthForm mode="register" />
    </Suspense>
  );
}
