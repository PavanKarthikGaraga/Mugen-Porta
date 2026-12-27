"use client";
import { useState, useEffect } from "react";
import {
    FiFolder, FiBarChart2, FiTarget
} from "react-icons/fi";
import { toast } from "sonner";
import StaffShell, { type StaffNavGroup } from "@/app/components/dashboard/StaffShell";

export default function AnalyticsDashboardLayout({ children }) {
    const [userData, setUserData] = useState({ username: '', name: '' });

    useEffect(() => {
        const fetchUserData = async () => {
            try {
                const response = await fetch('/api/auth/me');
                if (response.ok) {
                    const data = await response.json();
                    setUserData({
                        username: data.user.username,
                        name: data.user.name
                    });
                }
            } catch (error) {
                console.error('Failed to fetch user data:', error);
            }
        };
        fetchUserData();
    }, []);

    const navigation = [
        { name: 'Analytics', href: '/dashboard/analytics', icon: FiBarChart2 },
        { name: 'SDGs Mapper', href: '/dashboard/analytics/sdgs-mapper', icon: FiTarget },
        { name: 'Clubs', href: '/dashboard/admin/clubs', icon: FiFolder }
    ];

    const handleLogout = async () => {
        try {
            const response = await fetch('/api/auth/logout', {
                method: 'POST',
            });

            if (response.ok) {
                toast.success('Logged out successfully');
                window.location.href = '/auth/login';
            }
        } catch (error) {
            console.error('Logout error:', error);
            toast.error('Failed to log out');
        }
    };

    return (
        <StaffShell
            roleLabel="Analytics"
            homeHref="/dashboard/analytics"
            userId={userData.username}
            userNote={userData.name}
            onLogout={handleLogout}
            groups={[{ items: navigation }] satisfies StaffNavGroup[]}
        >
            {children}
        </StaffShell>
    );
}
