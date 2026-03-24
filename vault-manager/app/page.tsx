import { SecretsTable } from "@/components/secrets-table";
import { CreateSecretDialog } from "@/components/create-secret-dialog";
import { UserNav } from "@/components/user-nav";

export default function Home() {
  return (
    <main className="container mx-auto max-w-4xl py-10 px-4">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Vault Manager</h1>
          <p className="text-muted-foreground mt-1">
            Manage your HashiCorp Vault KV secrets
          </p>
        </div>
        <div className="flex items-center gap-4">
          <UserNav />
          <CreateSecretDialog />
        </div>
      </div>
      <SecretsTable />
    </main>
  );
}
