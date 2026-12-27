"use client";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
    FiHome, FiUser, FiUsers, FiActivity, FiCheckSquare, FiAward, FiUnlock, FiStar,
    FiBarChart2, FiFileText
} from "react-icons/fi";
import StaffShell, { type StaffNavGroup } from "@/app/components/dashboard/StaffShell";

const DOMAIN_LABELS: Record<string, string> = {
    TEC: "Technology",
    LCH: "Liberal Arts",
    IIE: "Innovation & Entrepreneurship",
    HWB: "Health & Wellbeing",
    ESO: "Environment & Social",
};

export default function CouncilDashboardLayout({ children }: { children: React.ReactNode }) {
    const [userData, setUserData] = useState<{ username: string; assignedDomains: string[] }>({ username: '', assignedDomains: [] });
    const router = useRouter();

    useEffect(() => {
        fetch('/api/auth/me')
            .then(r => r.ok ? r.json() : null)
            .then(d => {
                if (d?.user) {
                    const domains: string[] = Array.isArray(d.user.assignedDomains) && d.user.assignedDomains.length > 0
                        ? d.user.assignedDomains
                        : (d.user.assignedDomain ? [d.user.assignedDomain] : []);
                    setUserData({ username: d.user.username, assignedDomains: domains });
                }
            })
            .catch(() => {});
    }, []);

    const navigation = [
        { name: 'Overview',           href: '/dashboard/council',                  icon: FiHome        },
        { name: 'Students',           href: '/dashboard/council/students',          icon: FiUsers       },
        { name: 'SAMAM Access',       href: '/dashboard/council/samam-access',      icon: FiUnlock      },
        { name: 'Activity Awards',    href: '/dashboard/council/activity-awards',   icon: FiStar        },
        { name: 'Attendance Records', href: '/dashboard/council/attendance',        icon: FiCheckSquare },
        { name: 'Passport Approvals', href: '/dashboard/council/passport-approvals',icon: FiAward       },
        { name: 'Profile',            href: '/dashboard/council/profile',           icon: FiUser        },
    ];

    const samamNavigation = [
        { name: 'Overview',      href: '/dashboard/council/samam/overview',      icon: FiBarChart2 },
        { name: 'Students',      href: '/dashboard/council/samam/students',      icon: FiUsers     },
        { name: 'Activities',    href: '/dashboard/council/samam/activities',    icon: FiActivity  },
        { name: 'Submissions',   href: '/dashboard/council/samam/submissions',   icon: FiFileText  },
        { name: 'Completed',     href: '/dashboard/council/samam/completed',     icon: FiCheckSquare },
    ];

    const handleLogout = async () => {
        try {
            document.cookie = 'tck=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;';
            await fetch('/api/auth/logout', { method: 'POST' });
        } catch {}
        localStorage.clear();
        sessionStorage.clear();
        router.push('/auth/login');
    };

    const domainLabels = userData.assignedDomains.map(d => DOMAIN_LABELS[d] || d);

    return (
        <StaffShell
            roleLabel="Council"
            homeHref="/dashboard/council"
            userId={userData.username}
            userNote={domainLabels.join(' · ')}
            onLogout={handleLogout}
            groups={[
                { items: navigation.slice(0, 2) },
                { title: 'SAMAM Control', collapsible: true, items: samamNavigation },
                { title: 'Manage', items: navigation.slice(2) },
            ] satisfies StaffNavGroup[]}
        >
            {children}
        </StaffShell>
    );
}
