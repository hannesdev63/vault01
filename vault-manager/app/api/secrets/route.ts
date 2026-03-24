import { NextResponse } from "next/server";
import { listSecrets, writeSecret } from "@/lib/vault";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const path = searchParams.get("path") ?? "";
  try {
    const keys = await listSecrets(path);
    return NextResponse.json({ keys });
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { path, data } = body;
    if (!path || !data) {
      return NextResponse.json(
        { error: "path and data are required" },
        { status: 400 }
      );
    }
    await writeSecret(path, data);
    return NextResponse.json({ success: true });
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
