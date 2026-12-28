"use client";
import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { IconType } from "react-icons";
import { FiChevronDown, FiKey, FiLogOut, FiMenu, FiX } from "react-icons/fi";
import SamamLogo from "@/components/SamamLogo";
import ChangePassword from "@/app/components/ChangePassword";
import { useMobileSidebar } from "@/lib/hooks/useMobileSidebar";
import { isNavActive } from "@/lib/navActive";
import { cn } from "@/lib/utils";

export interface StaffNavItem { name: string; href: string; icon: IconType }

export interface StaffNavGroup {
  /** Heading above the items. Leave out for the first, untitled group. */
  title?: string;
  /** Folded until clicked, or until one of its pages is open. */
  collapsible?: boolean;
  items: StaffNavItem[];
}

interface StaffShellProps {
  roleLabel: string;
  homeHref: string;
  userId: string;
  /** Second line under the ID, e.g. the domains a council member covers. */
  userNote?: string;
  /** Set while signed in on someone else's behalf. */
  proxyLabel?: string;
  logoutLabel?: string;
  onLogout: () => void;
  groups: StaffNavGroup[];
  /** True until the signed-in user is known, so no wrong menu flashes up. */
  loading?: boolean;
  /** Extra header button, e.g. switching to the student view. */
  action?: { label: string; icon: IconType; onClick: () => void };
  children: React.ReactNode;
}

/**
 * Frame shared by the admin, council, faculty, lead and analytics dashboards.
 * Each layout keeps its own menu, session and logout logic and passes it in.
 */
export default function StaffShell({
  roleLabel, homeHref, userId, userNote, proxyLabel, logoutLabel = "Log out", onLogout, groups, loading, action, children,
}: StaffShellProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);
  const pathname = usePathname();
  useMobileSidebar(sidebarOpen, setSidebarOpen, pathname);

  const headerButton = "flex h-9 items-center gap-2 rounded-lg px-2.5 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900";

  const link = (item: StaffNavItem) => {
    const active = isNavActive(pathname, item.href);
    return (
      <Link
        key={item.href}
        href={item.href}
        aria-current={active ? "page" : undefined}
        onClick={() => setSidebarOpen(false)}
        className={cn(
          "flex min-h-10 items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors lg:min-h-9",
          active ? "bg-brand-soft font-semibold text-red-800" : "text-gray-600 hover:bg-gray-100 hover:text-gray-900"
        )}
      >
        <item.icon size={16} aria-hidden className={cn("shrink-0", active ? "text-red-700" : "text-gray-400")} />
        <span className="min-w-0 break-words leading-snug">{item.name}</span>
      </Link>
    );
  };

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-gray-50">
      <a href="#main-content" className="sr-only z-50 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white focus:not-sr-only focus:absolute focus:left-3 focus:top-3">
        Skip to content
      </a>

      <header className="relative z-30 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-t-[3px] border-b-gray-200 border-t-brand bg-white px-3 sm:px-5">
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={() => setSidebarOpen(!sidebarOpen)}
            aria-label={sidebarOpen ? "Close menu" : "Open menu"}
            aria-expanded={sidebarOpen}
            className="flex h-10 w-10 items-center justify-center rounded-lg text-gray-600 transition-colors hover:bg-gray-100 lg:hidden"
          >
            {sidebarOpen ? <FiX size={20} /> : <FiMenu size={20} />}
          </button>
          <Link href={homeHref} className="flex min-w-0 items-center gap-2.5">
            <SamamLogo className="h-9 w-9" />
            <span className="text-xl font-extrabold tracking-tight text-gray-900">SAMAM</span>
            <span className="hidden truncate border-l border-gray-200 pl-2.5 text-xs font-semibold text-gray-500 min-[400px]:inline">{roleLabel}</span>
          </Link>
          {proxyLabel && (
            <span className="shrink-0 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700">{proxyLabel}</span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          {action && (
            <button type="button" onClick={action.onClick} aria-label={action.label} title={action.label} className={cn(headerButton, "border border-gray-200")}>
              <action.icon size={16} aria-hidden /> <span className="hidden md:inline">{action.label}</span>
            </button>
          )}
          {userId && (
            <div className="hidden max-w-56 px-2 text-right leading-tight sm:block">
              <span className="block truncate text-sm font-semibold text-gray-800">{userId}</span>
              {userNote && <span className="block truncate text-xs text-gray-500">{userNote}</span>}
            </div>
          )}
          <button type="button" onClick={onLogout} aria-label={logoutLabel} className={headerButton}>
            <FiLogOut size={16} aria-hidden /> <span className="hidden sm:inline">{logoutLabel}</span>
          </button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <aside
          className={cn(
            "fixed bottom-0 left-0 top-14 z-20 flex w-64 shrink-0 flex-col border-r border-gray-200 bg-white transition-transform duration-200 lg:static lg:visible lg:translate-x-0",
            // `invisible` also keeps the closed menu's links out of the tab order.
            sidebarOpen ? "translate-x-0 shadow-xl" : "invisible -translate-x-full"
          )}
        >
          <nav aria-label="Main menu" className="flex-1 space-y-4 overflow-y-auto px-3 py-4">
            {loading ? (
              <div className="space-y-2" role="status" aria-label="Loading menu">
                {Array.from({ length: 7 }).map((_, i) => <div key={i} className="h-9 animate-pulse rounded-lg bg-gray-100" />)}
              </div>
            ) : groups.map((group, i) => {
              if (!group.title) return <div key={i} className="space-y-0.5">{group.items.map(link)}</div>;
              if (!group.collapsible) {
                return (
                  <div key={group.title}>
                    <p className="mb-1 px-3 text-xs font-semibold text-gray-400">{group.title}</p>
                    <div className="space-y-0.5">{group.items.map(link)}</div>
                  </div>
                );
              }
              const inside = group.items.some(item => isNavActive(pathname, item.href));
              const open = openGroups[group.title] ?? inside;
              return (
                <div key={group.title}>
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => setOpenGroups(prev => ({ ...prev, [group.title!]: !open }))}
                    className="flex min-h-10 w-full items-center justify-between rounded-lg px-3 text-sm font-semibold text-gray-800 transition-colors hover:bg-gray-100 lg:min-h-9"
                  >
                    {group.title}
                    <FiChevronDown size={15} aria-hidden className={cn("text-gray-400 transition-transform", open && "rotate-180")} />
                  </button>
                  {open && <div className="ml-3 mt-0.5 space-y-0.5 border-l border-gray-200 pl-2">{group.items.map(link)}</div>}
                </div>
              );
            })}
          </nav>
          <div className="border-t border-gray-200 p-3">
            <button
              type="button"
              onClick={() => { setChangePasswordOpen(true); setSidebarOpen(false); }}
              className="flex min-h-10 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900 lg:min-h-9"
            >
              <FiKey size={16} className="text-gray-400" aria-hidden /> Change password
            </button>
          </div>
        </aside>

        <main id="main-content" className="relative flex min-w-0 flex-1 flex-col overflow-y-auto text-gray-900">
          <div className="flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</div>
          <footer className="flex flex-col items-center justify-between gap-1 border-t border-gray-200 px-4 py-3 text-center text-xs text-gray-500 sm:flex-row sm:px-6 lg:px-8">
            <span>© {new Date().getFullYear()} KL University SAC Activities. All Rights Reserved.</span>
            <span>
              Designed and Developed by{" "}
              <a href="https://sac.kluniversity.in/" target="_blank" rel="noopener noreferrer" className="font-semibold text-gray-700 hover:text-brand hover:underline">Student Activity Center (SAC)</a>
            </span>
          </footer>
        </main>
      </div>

      {sidebarOpen && (
        <button type="button" className="fixed inset-0 z-10 bg-black/40 lg:hidden" onClick={() => setSidebarOpen(false)} aria-label="Close menu" />
      )}

      <ChangePassword isOpen={changePasswordOpen} onClose={() => setChangePasswordOpen(false)} />
    </div>
  );
}
