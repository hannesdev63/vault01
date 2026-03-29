import { NextResponse } from "next/server";
import { getSecret, deleteSecret, VaultSealedError } from "@/lib/vault";

function errorResponse(e: unknown) {
  if (e instanceof VaultSealedError) {
    return NextResponse.json({ error: "Vault is sealed", sealed: true }, { status: 503 });
  }
  const message = e instanceof Error ? e.message : "Unknown error";
  return NextResponse.json({ error: message }, { status: 500 });
}

export async function GET(
  _request: Request,
  { params }: { params: { path: string[] } }
) {
  const secretPath = params.path.join("/");
  try {
    const secret = await getSecret(secretPath);
    return NextResponse.json(secret);
  } catch (e: unknown) {
    return errorResponse(e);
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: { path: string[] } }
) {
  const secretPath = params.path.join("/");
  try {
    await deleteSecret(secretPath);
    return NextResponse.json({ success: true });
  } catch (e: unknown) {
    return errorResponse(e);
  }
}
