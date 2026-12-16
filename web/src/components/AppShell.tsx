"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import {
  Car,
  ClipboardCheck,
  LayoutDashboard,
  LogOut,
  ShieldCheck,
  Menu,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { UserRole } from "@/types/claimlens";

interface AppShellProps {
  userEmail: string;
  userName?: string | null;
  userRole: UserRole;
  children: React.ReactNode;
}

const NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/inspections", label: "Review Queue", icon: ClipboardCheck },
  { href: "/vehicles", label: "Fleet Vehicles", icon: Car },
];

const ROLE_LABELS: Record<UserRole, { label: string; className: string }> = {
  field_agent: {
    label: "Field Agent",
    className: "bg-sky-500/15 text-sky-300 border-sky-500/30",
  },
  manager: {
    label: "Manager",
    className: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  },
  admin: {
    label: "Admin",
    className: "bg-purple-500/15 text-purple-300 border-purple-500/30",
  },
};

export function AppShell({
  userEmail,
  userName,
  userRole,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  async function handleSignOut() {
    setSigningOut(true);
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/");
    router.refresh();
  }

  const roleMeta = ROLE_LABELS[userRole] ?? ROLE_LABELS.field_agent;

  return (
    <div className="min-h-screen flex flex-col bg-[#070b14] text-slate-100">
      <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#0b1120]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-8">
            <Link
              href="/dashboard"
              className="flex items-center gap-2.5 font-semibold tracking-tight text-white"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 shadow-lg shadow-emerald-500/20">
                <ShieldCheck className="h-5 w-5 text-slate-950" />
              </span>
              <span className="text-lg">
                Claim<span className="text-emerald-400">Lens</span>
              </span>
            </Link>

            <nav className="hidden md:flex items-center gap-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active =
                  pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                      active
                        ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/25"
                        : "text-slate-400 hover:bg-slate-800/70 hover:text-slate-100 border border-transparent"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-2.5 rounded-xl border border-slate-800 bg-slate-900/70 px-3 py-1.5">
              <div className="text-right">
                <p className="text-xs font-medium text-slate-200 leading-none">
                  {userName || userEmail.split("@")[0]}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-400 leading-none">
                  {userEmail}
                </p>
              </div>
              <span
                className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${roleMeta.className}`}
              >
                {roleMeta.label}
              </span>
            </div>

            <button
              onClick={handleSignOut}
              disabled={signingOut}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-slate-600 hover:bg-slate-800 hover:text-white disabled:opacity-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              {signingOut ? "Signing out..." : "Sign Out"}
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="md:hidden rounded-lg border border-slate-800 p-2 text-slate-300 hover:bg-slate-800"
              aria-label="Toggle Menu"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-800 bg-[#0b1120] px-4 py-3 space-y-2">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active =
                pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium ${
                    active
                      ? "bg-emerald-500/15 text-emerald-300"
                      : "text-slate-300 hover:bg-slate-800"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </Link>
              );
            })}
            <div className="pt-2 border-t border-slate-800 flex items-center justify-between">
              <span className="text-xs text-slate-400 truncate max-w-[200px]">
                {userEmail}
              </span>
              <button
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-2.5 py-1 text-xs text-slate-300"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            </div>
          </div>
        )}
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
        {children}
      </main>
    </div>
  );
}
