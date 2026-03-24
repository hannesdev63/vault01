"use client";

import { useQuery } from "@tanstack/react-query";
import { LogOut, User } from "lucide-react";
import { Button } from "@/components/ui/button";

interface AuthUser {
  user: string | null;
  email: string | null;
  groups: string | null;
}

export function UserNav() {
  const { data } = useQuery<AuthUser>({
    queryKey: ["auth-user"],
    queryFn: async () => {
      const res = await fetch("/api/auth/user");
      if (!res.ok) throw new Error("Failed to load user");
      return res.json();
    },
  });

  if (!data?.email) return null;

  return (
    <div className="flex items-center gap-3">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <User className="h-4 w-4" />
        <span>{data.email}</span>
      </div>
      <Button variant="ghost" size="sm" asChild>
        <a href="/oauth2/sign_out?rd=https://identity.dev.local/realms/DEV/protocol/openid-connect/logout?client_id=caddy%26post_logout_redirect_uri=https://vault.dev.local/">
          <LogOut className="h-4 w-4 mr-1" />
          Sign out
        </a>
      </Button>
    </div>
  );
}
