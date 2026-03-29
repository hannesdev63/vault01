const VAULT_ADDR = process.env.VAULT_ADDR!;
const VAULT_TOKEN = process.env.VAULT_TOKEN!;

export class VaultSealedError extends Error {
  constructor() {
    super("Vault is sealed");
    this.name = "VaultSealedError";
  }
}

function headers() {
  return { "X-Vault-Token": VAULT_TOKEN, "Content-Type": "application/json" };
}

function checkSealed(res: Response) {
  if (res.status === 503) throw new VaultSealedError();
}

export async function listSecrets(path = ""): Promise<string[]> {
  const url = `${VAULT_ADDR}/v1/secret/metadata/${path}?list=true`;
  const res = await fetch(url, { headers: headers(), cache: "no-store" });
  checkSealed(res);
  if (res.status === 404) return [];
  if (!res.ok) throw new Error(`Vault list error: ${res.status}`);
  const json = await res.json();
  return json.data?.keys ?? [];
}

export async function getSecret(path: string) {
  const res = await fetch(`${VAULT_ADDR}/v1/secret/data/${path}`, {
    headers: headers(),
    cache: "no-store",
  });
  checkSealed(res);
  if (!res.ok) throw new Error(`Vault read error: ${res.status}`);
  const json = await res.json();
  return json.data;
}

export async function writeSecret(path: string, data: Record<string, string>) {
  const res = await fetch(`${VAULT_ADDR}/v1/secret/data/${path}`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({ data }),
    cache: "no-store",
  });
  checkSealed(res);
  if (!res.ok) throw new Error(`Vault write error: ${res.status}`);
  return res.json();
}

export async function deleteSecret(path: string) {
  const res = await fetch(`${VAULT_ADDR}/v1/secret/metadata/${path}`, {
    method: "DELETE",
    headers: headers(),
    cache: "no-store",
  });
  checkSealed(res);
  if (!res.ok) throw new Error(`Vault delete error: ${res.status}`);
}
