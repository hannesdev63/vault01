import { NextResponse } from "next/server";
import { getSecret, deleteSecret } from "@/lib/vault";

export async function GET(
  _request: Request,
  { params }: { params: { path: string[] } }
) {
  const secretPath = params.path.join("/");
  try {
    const secret = await getSecret(secretPath);
    return NextResponse.json(secret);
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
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
    const message = e instanceof Error ? e.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
