import type { UserRole } from "@prisma/client";
import type { DefaultSession } from "next-auth";
import "next-auth";
import "next-auth/jwt";

declare module "next-auth" {
  interface User {
    role: UserRole;
    rememberMe: boolean;
  }

  interface Session {
    authExpiresAt?: string;
    tokenIssuedAt?: number;
    user: {
      id: string;
      role: UserRole;
    } & DefaultSession["user"];
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id?: string;
    role?: UserRole;
    sessionExpiresAt?: number;
    tokenIssuedAt?: number;
  }
}
