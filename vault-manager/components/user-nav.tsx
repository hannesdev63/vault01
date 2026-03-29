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
        <a href="/oauth2/sign_out?rd=https%3A%2F%2Flogin.microsoftonline.com%2Fcommon%2Foauth2%2Fv2.0%2Flogout%3Fpost_logout_redirect_uri%3Dhttps%3A%2F%2Fvault.dev.local%2F">
          <LogOut className="h-4 w-4 mr-1" />
          Sign out
        </a>
      </Button>
    </div>
  );
}
