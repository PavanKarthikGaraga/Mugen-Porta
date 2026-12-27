"use client";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
    FiHome, FiUser, FiUsers, FiCheckSquare, FiActivity, FiAward, FiMusic, FiBarChart2,
    FiFileText
} from "react-icons/fi";
import StaffShell, { type StaffNavGroup } from "@/app/components/dashboard/StaffShell";

export default function FacultyDashboardLayout({ children }) {
    const [userData, setUserData] = useState({ username: '', name: '', assignedClubs: [] });
    const router = useRouter();

    useEffect(() => {
        // Fetch user data from token
        const fetchUserData = async () => {
            try {
                const response = await fetch('/api/auth/me');
                if (response.ok) {
                    const data = await response.json();
                    setUserData({
                        username: data.user?.username || '',
                        name: data.user?.name || '',
                        assignedClubs: data.user?.assignedClubs || []
                    });
                }
            } catch (error) {
                console.error('Failed to fetch user data:', error);
            }
        };
        fetchUserData();
    }, []);

    const navigation = [
        { name: 'Overview',            href: '/dashboard/faculty',                  icon: FiHome        },
        { name: 'Profile',             href: '/dashboard/faculty/profile',           icon: FiUser        },
        { name: 'Students',            href: '/dashboard/faculty/students',          icon: FiUsers       },
        { name: 'Attendance Records',  href: '/dashboard/faculty/attendance',        icon: FiCheckSquare },
        { name: 'Passport Approvals',  href: '/dashboard/faculty/passport-approvals',icon: FiAward       },
    ];

    const samamNavigation = [
        { name: 'Overview',      href: '/dashboard/faculty/samam/overview',      icon: FiBarChart2 },
        { name: 'Students',      href: '/dashboard/faculty/samam/students',      icon: FiUsers     },
        { name: 'Activities',    href: '/dashboard/faculty/samam/activities',    icon: FiActivity  },
        { name: 'Submissions',   href: '/dashboard/faculty/samam/submissions',   icon: FiFileText  },
        { name: 'Completed',     href: '/dashboard/faculty/samam/completed',     icon: FiCheckSquare },
    ];

    if (userData.assignedClubs.includes('LCH03')) {
        navigation.push({ name: 'Music Choice', href: '/dashboard/faculty/music-roster', icon: FiMusic });
    }

    const handleLogout = async () => {
        // Clear token and redirect to login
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

    return (
        <StaffShell
            roleLabel="Faculty Mentor"
            homeHref="/dashboard/faculty"
            userId={userData.username}
            onLogout={handleLogout}
            groups={[
                { items: navigation.slice(0, 3) },
                { title: 'SAMAM Control', collapsible: true, items: samamNavigation },
                { title: 'Records', items: navigation.slice(3) },
            ] satisfies StaffNavGroup[]}
        >
            {children}
        </StaffShell>
    );
}
