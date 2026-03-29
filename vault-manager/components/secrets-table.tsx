"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Eye, Pencil, Trash2, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { EditSecretDialog } from "@/components/edit-secret-dialog";

interface SecretPreview {
  path: string;
  data: Record<string, string> | null;
}

export function SecretsTable() {
  const [editPath, setEditPath] = useState<string | null>(null);
  const [deletePath, setDeletePath] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Record<string, SecretPreview>>({});
  const queryClient = useQueryClient();

  const { data, isLoading, error } = useQuery({
    queryKey: ["secrets"],
    queryFn: async (): Promise<string[]> => {
      const res = await fetch("/api/secrets");
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        if (json.sealed) throw new Error("VAULT_SEALED");
        throw new Error(json.error || "Failed to load secrets");
      }
      const json = await res.json();
      return json.keys ?? [];
    },
    retry: (failureCount, error) =>
      error.message !== "VAULT_SEALED" && failureCount < 3,
  });

  const deleteMutation = useMutation({
    mutationFn: async (path: string) => {
      const res = await fetch(`/api/secrets/${path}`, { method: "DELETE" });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Delete failed");
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["secrets"] });
      toast.success("Secret deleted");
      setDeletePath(null);
    },
    onError: (err: Error) => toast.error(err.message),
  });

  async function toggleView(path: string) {
    if (expanded[path]) {
      const next = { ...expanded };
      delete next[path];
      setExpanded(next);
      return;
    }
    try {
      const res = await fetch(`/api/secrets/${path}`);
      const json = await res.json();
      setExpanded((prev) => ({
        ...prev,
        [path]: { path, data: json.data ?? null },
      }));
    } catch {
      toast.error("Failed to fetch secret");
    }
  }

  if (isLoading) {
    return <p className="text-muted-foreground py-8 text-center">Loading secrets...</p>;
  }

  if (error) {
    if (error.message === "VAULT_SEALED") {
      return (
        <div className="py-8 text-center space-y-2">
          <p className="text-destructive font-semibold text-lg">Vault is sealed</p>
          <p className="text-muted-foreground">
            The Vault server is currently sealed and cannot serve requests.
            An administrator needs to unseal it before secrets can be accessed.
          </p>
        </div>
      );
    }
    return (
      <p className="text-destructive py-8 text-center">
        Error: {error.message}
      </p>
    );
  }

  const keys = data ?? [];

  if (keys.length === 0) {
    return (
      <p className="text-muted-foreground py-8 text-center">
        No secrets found. Create one to get started.
      </p>
    );
  }

  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Secret Path</TableHead>
            <TableHead className="w-[200px] text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {keys.map((key) => (
            <>
              <TableRow key={key}>
                <TableCell className="font-mono">{key}</TableCell>
                <TableCell className="text-right">
                  <div className="flex justify-end gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => toggleView(key)}
                      title={expanded[key] ? "Hide" : "View"}
                    >
                      {expanded[key] ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setEditPath(key)}
                      title="Edit"
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setDeletePath(key)}
                      title="Delete"
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
              {expanded[key] && (
                <TableRow key={`${key}-preview`}>
                  <TableCell colSpan={2} className="bg-muted/50">
                    <pre className="text-xs whitespace-pre-wrap font-mono">
                      {JSON.stringify(expanded[key].data, null, 2)}
                    </pre>
                  </TableCell>
                </TableRow>
              )}
            </>
          ))}
        </TableBody>
      </Table>

      <EditSecretDialog
        secretPath={editPath}
        open={!!editPath}
        onOpenChange={(open) => { if (!open) setEditPath(null); }}
      />

      <AlertDialog open={!!deletePath} onOpenChange={(open) => { if (!open) setDeletePath(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Secret</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete{" "}
              <span className="font-mono font-semibold">{deletePath}</span>?
              This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => deletePath && deleteMutation.mutate(deletePath)}
            >
              {deleteMutation.isPending ? "Deleting..." : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
