"use client";

import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface KVPair {
  key: string;
  value: string;
}

interface EditSecretDialogProps {
  secretPath: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function EditSecretDialog({
  secretPath,
  open,
  onOpenChange,
}: EditSecretDialogProps) {
  const [pairs, setPairs] = useState<KVPair[]>([]);
  const [loading, setLoading] = useState(false);
  const queryClient = useQueryClient();

  useEffect(() => {
    if (open && secretPath) {
      setLoading(true);
      fetch(`/api/secrets/${secretPath}`)
        .then((r) => r.json())
        .then((json) => {
          const data = json.data || {};
          const entries = Object.entries(data).map(([key, value]) => ({
            key,
            value: String(value),
          }));
          setPairs(entries.length > 0 ? entries : [{ key: "", value: "" }]);
        })
        .catch(() => toast.error("Failed to load secret"))
        .finally(() => setLoading(false));
    }
  }, [open, secretPath]);

  const mutation = useMutation({
    mutationFn: async (body: { path: string; data: Record<string, string> }) => {
      const res = await fetch("/api/secrets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Failed to update secret");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["secrets"] });
      toast.success("Secret updated successfully");
      onOpenChange(false);
    },
    onError: (err: Error) => toast.error(err.message),
  });

  function addPair() {
    setPairs([...pairs, { key: "", value: "" }]);
  }

  function removePair(index: number) {
    setPairs(pairs.filter((_, i) => i !== index));
  }

  function updatePair(index: number, field: "key" | "value", val: string) {
    const updated = [...pairs];
    updated[index] = { ...updated[index], [field]: val };
    setPairs(updated);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!secretPath) return;
    const data: Record<string, string> = {};
    for (const p of pairs) {
      if (p.key.trim()) data[p.key.trim()] = p.value;
    }
    if (Object.keys(data).length === 0) {
      toast.error("At least one key-value pair is required");
      return;
    }
    mutation.mutate({ path: secretPath, data });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[525px]">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>Edit Secret</DialogTitle>
            <DialogDescription>
              Editing <span className="font-mono font-semibold">{secretPath}</span>
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            {loading ? (
              <p className="text-sm text-muted-foreground">Loading...</p>
            ) : (
              <div className="grid gap-2">
                <Label>Key-Value Pairs</Label>
                {pairs.map((pair, i) => (
                  <div key={i} className="flex gap-2 items-center">
                    <Input
                      placeholder="Key"
                      value={pair.key}
                      onChange={(e) => updatePair(i, "key", e.target.value)}
                    />
                    <Input
                      placeholder="Value"
                      value={pair.value}
                      onChange={(e) => updatePair(i, "value", e.target.value)}
                    />
                    {pairs.length > 1 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => removePair(i)}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                ))}
                <Button type="button" variant="outline" size="sm" onClick={addPair}>
                  <Plus className="mr-2 h-4 w-4" /> Add Pair
                </Button>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button type="submit" disabled={mutation.isPending || loading}>
              {mutation.isPending ? "Saving..." : "Save"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
