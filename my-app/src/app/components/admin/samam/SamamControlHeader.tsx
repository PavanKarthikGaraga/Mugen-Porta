"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { FiBarChart2, FiUsers, FiActivity, FiFileText, FiBell, FiSettings, FiCheckCircle, FiTarget } from "react-icons/fi";

const ALL_TABS = [
  { key: "overview",      label: "Overview",      icon: <FiBarChart2 size={15} /> },
  { key: "students",      label: "Students",      icon: <FiUsers size={15} />     },
  { key: "activities",    label: "Activities",    icon: <FiActivity size={15} />  },
  { key: "tasks",         label: "SAMAM Tasks",   icon: <FiTarget size={15} />    },
  { key: "submissions",   label: "Submissions",   icon: <FiFileText size={15} />  },
  { key: "completed",     label: "Completed",     icon: <FiCheckCircle size={15} /> },
  { key: "notifications", label: "Notifications", icon: <FiBell size={15} />      },
  { key: "settings",      label: "Settings",      icon: <FiSettings size={15} />  },
];

/**
 * Shared header + in-page tab strip for the SAMAM Control section, used by
 * admin/lead's (soon faculty/council's) top-level SAMAM pages. Each section
 * is its own route now (was a client-side tab that reset to Overview on
 * refresh) — this just keeps the same visual shell, with real <Link>s
 * driving navigation instead of a setTab() call.
 */
export default function SamamControlHeader({
  basePath, tabs, title = "SAMAM Control", subtitle = "Student Activity Management · Admin Console",
}: { basePath: string; tabs: string[]; title?: string; subtitle?: string }) {
  const pathname = usePathname();
  const visibleTabs = ALL_TABS.filter(t => tabs.includes(t.key));

  return (
    <>
      <div className="mb-4">
        <h1 className="text-xl font-bold text-gray-900 sm:text-2xl">{title}</h1>
        <p className="mt-0.5 text-sm text-gray-500">{subtitle}</p>
      </div>

      <nav aria-label={title} className="mb-5 overflow-x-auto border-b border-gray-200">
        <div className="flex min-w-max gap-1">
          {visibleTabs.map((t) => {
            const href = `${basePath}/${t.key}`;
            const isActive = pathname === href;
            return (
              <Link
                key={t.key}
                href={href}
                aria-current={isActive ? "page" : undefined}
                className={`-mb-px flex h-11 items-center gap-2 whitespace-nowrap border-b-2 px-3.5 text-sm font-medium transition-colors ${
                  isActive ? "border-brand font-semibold text-red-800" : "border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-900"
                }`}
              >
                <span aria-hidden>{t.icon}</span>
                {t.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
