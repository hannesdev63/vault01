import { NextResponse } from "next/server";
import { listSecrets, writeSecret, VaultSealedError } from "@/lib/vault";

function errorResponse(e: unknown) {
  if (e instanceof VaultSealedError) {
    return NextResponse.json({ error: "Vault is sealed", sealed: true }, { status: 503 });
  }
  const message = e instanceof Error ? e.message : "Unknown error";
  return NextResponse.json({ error: message }, { status: 500 });
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const path = searchParams.get("path") ?? "";
  try {
    const keys = await listSecrets(path);
    return NextResponse.json({ keys });
  } catch (e: unknown) {
    return errorResponse(e);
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
    return errorResponse(e);
  }
}
