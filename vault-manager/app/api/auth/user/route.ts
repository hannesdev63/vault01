import { headers } from "next/headers";
import { NextResponse } from "next/server";

export async function GET() {
  const h = headers();
  return NextResponse.json({
    user: h.get("x-auth-request-user") ?? null,
    email: h.get("x-auth-request-email") ?? null,
    groups: h.get("x-auth-request-groups") ?? null,
  });
}
