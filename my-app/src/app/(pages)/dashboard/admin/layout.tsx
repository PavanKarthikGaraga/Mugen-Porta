"use client";
import { useState, useEffect } from "react";
import {
    FiHome, FiUser, FiTruck, FiFolder, FiDatabase, FiUnlock, FiSettings, FiUsers,
    FiAward, FiStar, FiKey, FiMap, FiCheckSquare, FiActivity, FiFileText, FiBarChart2,
    FiBell, FiClipboard, FiUserCheck, FiCpu, FiTarget, FiCalendar
} from "react-icons/fi";
import { toast } from "sonner";

import StaffShell, { type StaffNavGroup } from "@/app/components/dashboard/StaffShell";

export default function AdminDashboardLayout({ children }) {
    const [userData, setUserData] = useState({ username: '', name: '', role: '' });
    const [hasDevAccess, setHasDevAccess] = useState(false);
    const [userLoaded, setUserLoaded] = useState(false);
    const [isProxySession, setIsProxySession] = useState(false);

    useEffect(() => {
        // Fetch user data from token
        const fetchUserData = async () => {
            try {
                const response = await fetch('/api/auth/me');
                if (response.ok) {
                    const data = await response.json();
                    const user = data.user;
                    const username = user.username;

                    setUserData({
                        username,
                        name: user.name,
                        role: user.role
                    });

                    // Check if this is a proxy session
                    setIsProxySession(user.isProxy || false);

                    // Check if user has dev access (specific username from env or default)
                    const envUsers = process.env.NEXT_PUBLIC_DEV_USERNAME ? process.env.NEXT_PUBLIC_DEV_USERNAME.split(',') : [];
                    const defaultUsers = ['2300032048', '2400030188', '240030188'];
                    const devUsernames = [...new Set([...envUsers, ...defaultUsers])].map(u => u.trim());
                    setHasDevAccess(devUsernames.includes(username));
                }
            } catch (error) {
                console.error('Failed to fetch user data:', error);
            } finally {
                setUserLoaded(true);
            }
        };
        fetchUserData();
    }, []);

    const mainNavigation: StaffNavGroup[] = [
        {
            items: [
                { name: 'Overview',        href: '/dashboard/admin',                 icon: FiHome      },
                { name: 'Super Analytics', href: '/dashboard/admin/super-analytics', icon: FiBarChart2 },
                { name: 'Consolidated Monthly Sheet', href: '/dashboard/admin/consolidated-monthly', icon: FiCalendar },
            ],
        },
        {
            title: 'People',
            items: [
                { name: 'Users',        href: '/dashboard/admin/users',        icon: FiUsers  },
                { name: 'Students',     href: '/dashboard/admin/students',     icon: FiUser   },
                { name: 'Clubs',        href: '/dashboard/admin/clubs',        icon: FiFolder },
                { name: 'SAMAM Access', href: '/dashboard/admin/samam-access', icon: FiUnlock },
            ],
        },
    ];

    const moreNavigation: StaffNavGroup[] = [
        {
            title: 'Activities',
            items: [
                { name: 'Activity Approvals',   href: '/dashboard/admin/activity-approvals',    icon: FiCheckSquare },
                { name: 'Completed Activities', href: '/dashboard/admin/completed-activities',  icon: FiClipboard   },
                { name: 'Attendance Records',   href: '/dashboard/admin/attendance-records',    icon: FiActivity    },
                { name: 'Activity Awards',      href: '/dashboard/admin/samam/activity-awards', icon: FiAward       },
                { name: 'Award Badges/Points',  href: '/dashboard/admin/samam/award',           icon: FiStar        },
                { name: 'Passport Approvals',   href: '/dashboard/admin/passport-approvals',    icon: FiFileText    },
            ],
        },
        {
            title: 'Mapping',
            items: [
                { name: 'Activity Mapper',  href: '/dashboard/admin/activity-mapper', icon: FiMap    },
                { name: 'Dept-Club Mapper', href: '/dashboard/admin/dept-mapper',     icon: FiMap    },
                { name: 'SDGs Mapper',      href: '/dashboard/admin/sdgs-mapper',     icon: FiTarget },
            ],
        },
        {
            title: 'Administration',
            items: [
                // Read-only view of the IQAC workspace
                { name: 'IQAC',              href: '/dashboard/admin/iqac-reports', icon: FiFileText },
                { name: 'Transport Details', href: '/dashboard/admin/transport',    icon: FiTruck    },
                { name: 'Controls',          href: '/dashboard/admin/controls',     icon: FiSettings },
            ],
        },
    ];

    // SAMAM Control used to be one link to a page with 6 client-side tabs —
    // refreshing on any tab but Overview reset back to it, since the tab
    // was just useState, not a route. Each is its own page now, grouped here
    // instead of as a flat sidebar link.
    const samamNavigation = [
        { name: 'Overview',      href: '/dashboard/admin/samam/overview',      icon: FiBarChart2 },
        { name: 'Students',      href: '/dashboard/admin/samam/students',      icon: FiUsers     },
        { name: 'Activities',    href: '/dashboard/admin/samam/activities',    icon: FiActivity  },
        { name: 'SAMAM Tasks',   href: '/dashboard/admin/samam/tasks',         icon: FiTarget    },
        { name: 'Submissions',   href: '/dashboard/admin/samam/submissions',   icon: FiFileText  },
        { name: 'Completed',     href: '/dashboard/admin/samam/completed',     icon: FiCheckSquare },
        { name: 'Notifications', href: '/dashboard/admin/samam/notifications', icon: FiBell      },
        { name: 'Monthly Reports', href: '/dashboard/admin/samam/reports',     icon: FiFileText  },
        { name: 'Settings',      href: '/dashboard/admin/samam/settings',      icon: FiSettings  },
    ];

    const devNavigation = [
        { name: 'User Logs', href: '/dashboard/admin/dev/user-logs', icon: FiActivity },
        { name: 'Database Query', href: '/dashboard/admin/dev/db-query', icon: FiDatabase },
        { name: 'Reset Password', href: '/dashboard/admin/dev/reset-password', icon: FiKey },
        { name: 'Career Roadmap Access', href: '/dashboard/admin/dev/career-roadmap', icon: FiMap },
        { name: 'CR Access',           href: '/dashboard/admin/dev/cr-access',       icon: FiUserCheck },
        { name: 'AI Logs',             href: '/dashboard/admin/dev/ai-logs',         icon: FiCpu },
        { name: 'MHS Report',          href: '/dashboard/admin/dev/mhs-report',      icon: FiFileText },
    ];

    const iqacNavigation = [
        { name: 'IQAC Activities', href: '/dashboard/admin/iqac/activities', icon: FiActivity },
        { name: 'IQAC Reports', href: '/dashboard/admin/iqac/reports', icon: FiFileText }
    ];

    const analyticsNavigation = [
        { name: 'Overview',             href: '/dashboard/admin',                     icon: FiHome        },
        { name: 'Super Analytics',      href: '/dashboard/admin/super-analytics',     icon: FiBarChart2   },
        { name: 'Students',             href: '/dashboard/admin/students',            icon: FiFolder      },
        { name: 'Clubs',                href: '/dashboard/admin/clubs',               icon: FiFolder      },
        { name: 'SDGs Mapper',          href: '/dashboard/admin/sdgs-mapper',         icon: FiTarget      },
        { name: 'Completed Activities', href: '/dashboard/admin/completed-activities',icon: FiClipboard   },
        { name: 'Attendance Records',   href: '/dashboard/admin/attendance-records',  icon: FiActivity    },
        { name: 'Transport Details',    href: '/dashboard/admin/transport',           icon: FiMap         },
        { name: 'Controls',             href: '/dashboard/admin/controls',            icon: FiSettings    }
    ];

    const handleLogout = async () => {
        if (isProxySession) {
            // If in proxy session, logout from proxy first
            try {
                const response = await fetch('/api/auth/proxy-logout', {
                    method: 'POST',
                });
                if (response.ok) {
                    toast.success('Exited proxy session successfully');
                    // Refresh the page to return to admin session
                    window.location.reload();
                    return;
                } else {
                    const error = await response.json();
                    toast.error(`Proxy logout failed: ${error.error}`);
                }
            } catch (error) {
                toast.error('Proxy logout failed. Please try again.');
            }
        }

        // Regular logout - clear token and redirect to login
        try {
            // Clear cookie and call logout API
            document.cookie = 'tck=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;';
            await fetch('/api/auth/logout', { method: 'POST' });
        } catch (error) {
            // Continue with logout even if API fails
        }

        // Clear local storage and redirect
        localStorage.clear();
        sessionStorage.clear();
        window.location.href = '/auth/login';
    };

    // Some accounts only get part of the console.
    const groups: StaffNavGroup[] =
        userData.role === 'transport' ? [{ items: [{ name: 'Transport Details', href: '/dashboard/admin/transport', icon: FiTruck }] }]
        : userData.role === 'analytics' ? [{ items: analyticsNavigation }]
        : userData.username === 'iqac' ? [{ items: iqacNavigation }]
        : [
            ...mainNavigation,
            { title: 'SAMAM Control', collapsible: true, items: samamNavigation },
            ...moreNavigation,
            ...(hasDevAccess ? [{ title: 'Dev', collapsible: true, items: devNavigation }] : []),
        ];

    return (
        <StaffShell
            roleLabel="Admin"
            homeHref="/dashboard/admin"
            userId={userData.username}
            proxyLabel={isProxySession ? 'Proxy mode' : undefined}
            logoutLabel={isProxySession ? 'Exit proxy' : 'Log out'}
            onLogout={handleLogout}
            groups={groups}
            loading={!userLoaded}
        >
            {children}
        </StaffShell>
    );
}
