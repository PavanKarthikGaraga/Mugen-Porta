"use client";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
    FiHome, FiUser, FiUsers, FiFileText, FiUserCheck, FiActivity, FiAward, FiCheckSquare, FiTarget,
    FiBarChart2, FiMusic, FiClipboard
} from "react-icons/fi";
import { toast } from "sonner";
import StaffShell, { type StaffNavGroup } from "@/app/components/dashboard/StaffShell";

export default function LeadDashboardLayout({ children }) {
    const [userData, setUserData] = useState({ username: '', name: '', clubName: '', clubId: '', clubDomain: '' });
    const [isProxySession, setIsProxySession] = useState(false);
    const router = useRouter();

    useEffect(() => {
        // Fetch user data from token
        const fetchUserData = async () => {
            try {
                const response = await fetch('/api/auth/me');
                if (response.ok) {
                    const data = await response.json();
                    const user = data.user;
                    setUserData({
                        username: user?.username || '',
                        name: user?.name || '',
                        clubName: user?.clubName || '',
                        clubId: user?.clubId || '',
                        clubDomain: user?.clubDomain || ''
                    });

                    // Check if this is a proxy session
                    setIsProxySession(user?.isProxy || false);
                }
            } catch (error) {
                console.error('Failed to fetch user data:', error);
            }
        };
        fetchUserData();
    }, []);

    const navigation = [
        { name: 'Overview',            href: '/dashboard/lead',                  icon: FiHome     },
        { name: 'Profile',             href: '/dashboard/lead/profile',          icon: FiUser     },
        { name: 'Students',            href: '/dashboard/lead/students',         icon: FiUsers    },
        { name: 'Attendance Records',  href: '/dashboard/lead/attendance',       icon: FiCheckSquare },
        { name: 'Passport Approvals',  href: '/dashboard/lead/passport-approvals', icon: FiAward    },
    ];

    if (userData.clubId === 'LCH03') {
        navigation.push({ name: 'Music Choice', href: '/dashboard/lead/music-roster', icon: FiMusic });
    }

    const samamNavigation = [
        { name: 'Overview',         href: '/dashboard/lead/samam/overview',          icon: FiBarChart2 },
        { name: 'Students',         href: '/dashboard/lead/samam/students',          icon: FiUsers     },
        { name: 'Activities',       href: '/dashboard/lead/samam/activities',        icon: FiActivity  },
        { name: 'SAMAM Tasks',      href: '/dashboard/lead/samam/tasks',             icon: FiTarget    },
        { name: 'Submissions',      href: '/dashboard/lead/samam/submissions',       icon: FiFileText  },
        { name: 'Activity Reports', href: '/dashboard/lead/samam/activity-reports',  icon: FiClipboard },
    ];

    const handleLogout = async () => {
        if (isProxySession) {
            // If in proxy session, logout from proxy first
            try {
                const response = await fetch('/api/auth/proxy-logout', {
                    method: 'POST',
                });
                if (response.ok) {
                    toast.success('Exited lead dashboard successfully');
                    // Refresh the page to return to lead session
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
        router.push('/auth/login');
    };

    const handleProxyLogin = async () => {
        try {
            const response = await fetch('/api/auth/lead-proxy-login', {
                method: 'POST',
            });

            if (response.ok) {
                const data = await response.json();
                toast.success('Successfully accessed student dashboard');
                // Redirect to student dashboard
                router.push('/dashboard/student');
            } else {
                const error = await response.json();
                toast.error(`Failed to access student dashboard: ${error.error}`);
            }
        } catch (error) {
            toast.error('Failed to access student dashboard. Please try again.');
        }
    };

    return (
        <StaffShell
            roleLabel="Club Lead"
            homeHref="/dashboard/lead"
            userId={userData.username}
            userNote={userData.clubName}
            proxyLabel={isProxySession ? 'Student mode' : undefined}
            logoutLabel={isProxySession ? 'Exit lead mode' : 'Log out'}
            onLogout={handleLogout}
            groups={[
                { items: navigation.slice(0, 3) },
                { title: 'SAMAM Control', collapsible: true, items: samamNavigation },
                { title: 'Records', items: navigation.slice(3) },
            ] satisfies StaffNavGroup[]}
            action={isProxySession ? undefined : { label: 'Student Dashboard', icon: FiUserCheck, onClick: handleProxyLogin }}
        >
            {children}
        </StaffShell>
    );
}
