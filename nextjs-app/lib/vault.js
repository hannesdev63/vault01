const VAULT_ADDR = process.env.VAULT_ADDR;
const VAULT_TOKEN = process.env.VAULT_TOKEN;

export async function getSecret(path) {
  const res = await fetch(`${VAULT_ADDR}/v1/${path}`, {
    headers: {
      "X-Vault-Token": VAULT_TOKEN,
    },
  });

  if (!res.ok) {
    throw new Error(`Vault error: ${res.status}`);
  }

  const data = await res.json();
  return data.data;
}