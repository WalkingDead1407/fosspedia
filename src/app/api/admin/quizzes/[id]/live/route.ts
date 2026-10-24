import { NextResponse } from "next/server";

import { getSession } from "@/lib/auth";
import { getLiveSnapshot } from "@/lib/live";

export const dynamic = "force-dynamic";

/** Live monitoring data for a single quiz. Admins only. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json(
      { error: "You must be logged in" },
      { status: 401 }
    );
  }
  if (session.role !== "ADMIN") {
    return NextResponse.json({ error: "Admins only" }, { status: 403 });
  }

  const { id } = await params;
  const snapshot = await getLiveSnapshot(id);
  if (!snapshot) {
    return NextResponse.json({ error: "Quiz not found" }, { status: 404 });
  }

  return NextResponse.json(snapshot);
}
