"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useMobileSidebar } from "@/lib/hooks/useMobileSidebar";
import { isNavActive } from "@/lib/navActive";
import {
    FiHome, FiFolder, FiLogOut, FiMenu, FiX, FiDatabase, FiMail,
    FiTool, FiChevronDown, FiChevronUp, FiLock, FiUnlock, FiSettings, FiUsers, FiAward, FiStar, FiKey, FiMap, FiCheckSquare,
    FiActivity, FiFileText, FiBarChart2, FiBell, FiClipboard, FiUserCheck, FiCpu, FiTarget
} from "react-icons/fi";
import { BsPeopleFill } from "react-icons/bs";
import SamamLogo from "@/components/SamamLogo";
import { toast } from "sonner";

import ChangePassword from "@/app/components/ChangePassword";

export default function AdminDashboardLayout({ children }) {
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const [devDropdownOpen, setDevDropdownOpen] = useState(false);
    const [samamDropdownOpen, setSamamDropdownOpen] = useState(false);
    const [changePasswordOpen, setChangePasswordOpen] = useState(false);
    const [userData, setUserData] = useState({ username: '', name: '', role: '' });
    const [hasDevAccess, setHasDevAccess] = useState(false);
    const [isProxySession, setIsProxySession] = useState(false);
    const [proxyAdminInfo, setProxyAdminInfo] = useState(null);
    const pathname = usePathname();
    useMobileSidebar(sidebarOpen, setSidebarOpen, pathname);
    const router = useRouter();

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
                    if (user.isProxy) {
                        setProxyAdminInfo({
                            username: user.proxyAdminUsername,
                            name: user.proxyAdminName
                        });
                    } else {
                        setProxyAdminInfo(null);
                    }

                    // Check if user has dev access (specific username from env or default)
                    const envUsers = process.env.NEXT_PUBLIC_DEV_USERNAME ? process.env.NEXT_PUBLIC_DEV_USERNAME.split(',') : [];
                    const defaultUsers = ['2300032048', '2400030188', '240030188'];
                    const devUsernames = [...new Set([...envUsers, ...defaultUsers])].map(u => u.trim());
                    setHasDevAccess(devUsernames.includes(username));
                }
            } catch (error) {
                console.error('Failed to fetch user data:', error);
            }
        };
        fetchUserData();
    }, []);

    const navigation = [
        { name: 'Overview',         href: '/dashboard/admin',         icon: FiHome    },
        { name: 'Users',             href: '/dashboard/admin/users',    icon: FiUsers   },
        { name: 'Clubs',             href: '/dashboard/admin/clubs',    icon: FiFolder  },
        { name: 'Students',          href: '/dashboard/admin/students', icon: FiFolder  },
        { name: 'Super Analytics',   href: '/dashboard/admin/super-analytics', icon: FiBarChart2 },
        { name: 'Transport Details', href: '/dashboard/admin/transport', icon: FiMap },
        { name: 'Award Badges/Points', href: '/dashboard/admin/samam/award', icon: FiStar },
        { name: 'Activity Awards',    href: '/dashboard/admin/samam/activity-awards', icon: FiAward },
        { name: 'Activity Mapper',   href: '/dashboard/admin/activity-mapper', icon: FiMap },
        { name: 'SDGs Mapper',       href: '/dashboard/admin/sdgs-mapper',     icon: FiTarget },
        { name: 'Dept-Club Mapper',  href: '/dashboard/admin/dept-mapper',     icon: FiMap },
        { name: 'SAMAM Access',          href: '/dashboard/admin/samam-access',        icon: FiUnlock      },
        { name: 'Activity Approvals',    href: '/dashboard/admin/activity-approvals',     icon: FiCheckSquare },
        { name: 'Completed Activities', href: '/dashboard/admin/completed-activities',   icon: FiClipboard   },
        { name: 'Attendance Records',   href: '/dashboard/admin/attendance-records',     icon: FiActivity    },
        { name: 'Passport Approvals',   href: '/dashboard/admin/passport-approvals',  icon: FiFileText    },
        { name: 'Controls',             href: '/dashboard/admin/controls',            icon: FiSettings    }
    ];

    // SAMAM Control used to be one link to a page with 6 client-side tabs —
    // refreshing on any tab but Overview reset back to it, since the tab
    // was just useState, not a route. Each is its own page now, grouped here
    // instead of as a flat sidebar link.
    const samamNavigation = [
        { name: 'Overview',      href: '/dashboard/admin/samam/overview',      icon: FiBarChart2 },
        { name: 'Students',      href: '/dashboard/admin/samam/students',      icon: FiUsers     },
        { name: 'Activities',    href: '/dashboard/admin/samam/activities',    icon: FiActivity  },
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

    return (
        <div className="h-dvh flex flex-col" style={{ backgroundColor: '#1a1a1a' }}>
            {/* Top Navbar - Fixed */}
            <nav className="text-white shadow-lg relative z-30 flex-shrink-0" style={{ backgroundColor: 'rgb(151, 0, 3)' }}>
                <div className="px-4 sm:px-6 lg:px-8">
                    <div className="flex justify-between items-center h-14">
                        {/* Left side */}
                        <div className="flex items-center">
                            <button
                                onClick={() => setSidebarOpen(!sidebarOpen)} aria-label={sidebarOpen ? "Close menu" : "Open menu"} aria-expanded={sidebarOpen}
                                className="lg:hidden p-2 rounded-md transition-colors"
                                onMouseEnter={(e) => (e.target as HTMLElement).style.backgroundColor = 'rgba(255, 255, 255, 0.1)'}
                                onMouseLeave={(e) => (e.target as HTMLElement).style.backgroundColor = 'transparent'}
                            >
                                {sidebarOpen ? <FiX size={20} /> : <FiMenu size={20} />}
                            </button>
                            <Link href="/dashboard/admin" className="flex items-center gap-2.5 min-w-0 ml-3 lg:ml-0 group">
                                <SamamLogo className="h-9 w-9 sm:h-10 sm:w-10 group-hover:scale-105 transition-transform" />
                                <div className="flex items-baseline">
                                    <span className="text-xl sm:text-2xl font-extrabold tracking-tight text-white">SAMAM</span>
                                    <span className="text-xs font-semibold text-red-200 pl-2 ml-2 border-l border-red-400/40 hidden sm:inline">Admin</span>
                                    {isProxySession && (
                                        <span className="ml-2 text-xs font-normal text-orange-300">
                                            (Proxy Mode)
                                        </span>
                                    )}
                                </div>
                            </Link>
                        </div>

                        {/* Right side */}
                        <div className="flex items-center space-x-4">
                            <div className="hidden sm:block text-sm">
                                    <span>ID: {userData.username}</span>
                            </div>
                            {/* <span className="hidden sm:block text-sm font-medium">{userData.name}</span> */}
                            <button
                                onClick={handleLogout}
                                className="flex items-center space-x-2 px-3 py-2 rounded-md transition-colors text-sm"
                                style={{ backgroundColor: 'rgba(255, 255, 255, 0.2)' }}
                                onMouseEnter={(e) => (e.target as HTMLElement).style.backgroundColor = 'rgba(255, 255, 255, 0.3)'}
                                onMouseLeave={(e) => (e.target as HTMLElement).style.backgroundColor = 'rgba(255, 255, 255, 0.2)'}
                            >
                                <FiLogOut size={16} />
                                <span>{isProxySession ? 'Exit Proxy' : 'Logout'}</span>
                            </button>
                        </div>
                    </div>
                </div>
            </nav>

            <div className="flex flex-1 overflow-hidden">
                {/* Sidebar - Fixed */}
                <div 
                    className={`
                        fixed lg:static inset-y-0 left-0 z-20 mt-14 lg:mt-0
                        w-64 text-white transform transition-transform duration-300 ease-in-out flex-shrink-0
                        ${sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
                    `}
                    style={{ backgroundColor: '#1a1a1a' }}
                >
                    <div className="flex flex-col h-full">
                        <div className="flex-1 px-0 py-1 overflow-y-auto">
                            <nav className="space-y-1">
                                {userData.role === 'transport' ? (
                                    <Link
                                        href="/dashboard/admin/transport"
                                        className={`flex items-center px-3 m-0 py-3 text-sm font-medium transition-all duration-200 group border-b border-gray-600 ${
                                            isNavActive(pathname, '/dashboard/admin/transport')
                                                ? 'bg-red-700 text-white shadow-lg'
                                                : 'text-gray-300 hover:bg-gray-800 hover:text-white'
                                        }`}
                                        onClick={() => setSidebarOpen(false)}
                                    >
                                        <FiMap className={`mr-3 h-5 w-5 ${
                                            isNavActive(pathname, '/dashboard/admin/transport') ? 'text-white' : 'text-gray-400 group-hover:text-white'
                                        }`} />
                                        Transport Details
                                    </Link>
                                ) : userData.role === 'analytics' ? (
                                    <>
                                        {analyticsNavigation.map((item) => {
                                            const isActive = isNavActive(pathname, item.href);
                                            return (
                                                <Link
                                                    key={item.name}
                                                    href={item.href}
                                                    className={`flex items-center px-3 m-0 py-3 text-sm font-medium transition-all duration-200 group border-b border-gray-600 ${
                                                        isActive
                                                            ? 'bg-red-700 text-white shadow-lg'
                                                            : 'text-gray-300 hover:bg-gray-800 hover:text-white'
                                                    }`}
                                                    onClick={() => setSidebarOpen(false)}
                                                >
                                                    <item.icon className={`mr-3 h-5 w-5 ${
                                                        isActive ? 'text-white' : 'text-gray-400 group-hover:text-white'
                                                    }`} />
                                                    {item.name}
                                                </Link>
                                            );
                                        })}
                                    </>
                                ) : userData.username === 'iqac' ? (
                                    <>
                                        {iqacNavigation.map((item) => {
                                            const isActive = isNavActive(pathname, item.href);
                                            return (
                                                <Link
                                                    key={item.name}
                                                    href={item.href}
                                                    className={`flex items-center px-3 m-0 py-3 text-sm font-medium transition-all duration-200 group border-b border-gray-600 ${
                                                        isActive
                                                            ? 'bg-red-700 text-white shadow-lg'
                                                            : 'text-gray-300 hover:bg-gray-800 hover:text-white'
                                                    }`}
                                                    onClick={() => setSidebarOpen(false)}
                                                >
                                                    <item.icon className={`mr-3 h-5 w-5 ${
                                                        isActive ? 'text-white' : 'text-gray-400 group-hover:text-white'
                                                    }`} />
                                                    {item.name}
                                                </Link>
                                            );
                                        })}
                                    </>
                                ) : (
                                    <>
                                        {navigation.slice(0, 4).map((item) => {
                                            const isActive = isNavActive(pathname, item.href);
                                            return (
                                                <Link
                                                    key={item.name}
                                                    href={item.href}
                                                    className={`flex items-center px-3 m-0 py-3 text-sm font-medium transition-all duration-200 group border-b border-gray-600 ${
                                                        isActive
                                                            ? 'bg-red-700 text-white shadow-lg'
                                                            : 'text-gray-300 hover:bg-gray-800 hover:text-white'
                                                    }`}
                                                    onClick={() => setSidebarOpen(false)}
                                                >
                                                    <item.icon className={`mr-3 h-5 w-5 ${
                                                        isActive ? 'text-white' : 'text-gray-400 group-hover:text-white'
                                                    }`} />
                                                    {item.name}
                                                </Link>
                                            );
                                        })}

                                        {/* SAMAM Control group */}
                                        {(() => {
                                            const inSamam = samamNavigation.some((item) => isNavActive(pathname, item.href));
                                            const isOpen = samamDropdownOpen || inSamam;
                                            return (
                                                <div className="border-b border-gray-600">
                                                    <button
                                                        onClick={() => setSamamDropdownOpen(!samamDropdownOpen)}
                                                        className={`flex items-center justify-between w-full px-3 py-3 text-sm font-medium transition-all duration-200 group ${
                                                            inSamam ? 'text-white' : 'text-gray-300 hover:bg-gray-800 hover:text-white'
                                                        }`}
                                                    >
                                                        <div className="flex items-center">
                                                            <FiAward className={`mr-3 h-5 w-5 ${inSamam ? 'text-white' : 'text-gray-400 group-hover:text-white'}`} />
                                                            SAMAM Control
                                                        </div>
                                                        {isOpen ? <FiChevronUp className="h-4 w-4" /> : <FiChevronDown className="h-4 w-4" />}
                                                    </button>
                                                    {isOpen && (
                                                        <div className="pb-2 ml-6 space-y-1">
                                                            {samamNavigation.map((item) => {
                                                                const isActive = isNavActive(pathname, item.href);
                                                                return (
                                                                    <Link
                                                                        key={item.name}
                                                                        href={item.href}
                                                                        className={`flex items-center px-3 py-2 rounded-lg text-sm transition-all duration-200 group ${
                                                                            isActive ? 'bg-red-700 text-white shadow-lg' : 'text-gray-400 hover:bg-gray-800 hover:text-white'
                                                                        }`}
                                                                        onClick={() => setSidebarOpen(false)}
                                                                    >
                                                                        <item.icon className={`mr-3 h-4 w-4 ${isActive ? 'text-white' : 'text-gray-500 group-hover:text-white'}`} />
                                                                        {item.name}
                                                                    </Link>
                                                                );
                                                            })}
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })()}

                                        {/* IQAC (read-only view of the IQAC workspace) */}
                                        {(() => {
                                            const isActive = isNavActive(pathname, '/dashboard/admin/iqac-reports');
                                            return (
                                                <Link
                                                    href="/dashboard/admin/iqac-reports"
                                                    className={`flex items-center px-3 m-0 py-3 text-sm font-medium transition-all duration-200 group border-b border-gray-600 ${
                                                        isActive
                                                            ? 'bg-red-700 text-white shadow-lg'
                                                            : 'text-gray-300 hover:bg-gray-800 hover:text-white'
                                                    }`}
                                                    onClick={() => setSidebarOpen(false)}
                                                >
                                                    <FiFileText className={`mr-3 h-5 w-5 ${
                                                        isActive ? 'text-white' : 'text-gray-400 group-hover:text-white'
                                                    }`} />
                                                    IQAC
                                                </Link>
                                            );
                                        })()}

                                        {navigation.slice(4).map((item) => {
                                            const isActive = isNavActive(pathname, item.href);
                                            return (
                                                <Link
                                                    key={item.name}
                                                    href={item.href}
                                                    className={`flex items-center px-3 m-0 py-3 text-sm font-medium transition-all duration-200 group border-b border-gray-600 ${
                                                        isActive
                                                            ? 'bg-red-700 text-white shadow-lg'
                                                            : 'text-gray-300 hover:bg-gray-800 hover:text-white'
                                                    }`}
                                                    onClick={() => setSidebarOpen(false)}
                                                >
                                                    <item.icon className={`mr-3 h-5 w-5 ${
                                                        isActive ? 'text-white' : 'text-gray-400 group-hover:text-white'
                                                    }`} />
                                                    {item.name}
                                                </Link>
                                            );
                                        })}

                                        {/* Dev Dropdown */}
                                        {hasDevAccess && (
                                            <div className="pt-4">
                                                <button
                                                    onClick={() => setDevDropdownOpen(!devDropdownOpen)}
                                                    className="flex items-center justify-between w-full px-3 py-3 rounded-lg text-sm font-medium transition-all duration-200 text-gray-300 hover:bg-gray-800 hover:text-white group"
                                                >
                                                    <div className="flex items-center">
                                                        <FiTool className="mr-3 h-5 w-5 text-gray-400 group-hover:text-white" />
                                                        Dev
                                                    </div>
                                                    {(devDropdownOpen || pathname?.startsWith("/dashboard/admin/dev/")) ? (
                                                        <FiChevronUp className="h-4 w-4" />
                                                    ) : (
                                                        <FiChevronDown className="h-4 w-4" />
                                                    )}
                                                </button>
                                                
                                                {(devDropdownOpen || pathname?.startsWith("/dashboard/admin/dev/")) && (
                                                    <div className="mt-2 ml-6 space-y-1">
                                                    {devNavigation.map((item) => {
                                                        const isActive = isNavActive(pathname, item.href);
                                                        return (
                                                            <Link
                                                                key={item.name}
                                                                href={item.href}
                                                                className={`flex items-center px-3 py-2 rounded-lg text-sm transition-all duration-200 group ${
                                                                    isActive 
                                                                        ? 'bg-red-700 text-white shadow-lg' 
                                                                        : 'text-gray-400 hover:bg-gray-800 hover:text-white'
                                                                }`}
                                                                onClick={() => setSidebarOpen(false)}
                                                            >
                                                                <item.icon className={`mr-3 h-4 w-4 ${
                                                                    isActive ? 'text-white' : 'text-gray-500 group-hover:text-white'
                                                                }`} />
                                                                {item.name}
                                                            </Link>
                                                        );
                                                    })}
                                                </div>
                                            )}
                                        </div>
                                        )}
                                    </>
                                )}
                            </nav>
                        </div>
                        
                        {/* Change Password Button at Bottom of Sidebar */}
                        <div className="px-4 py-4 border-t border-gray-700">
                            <button
                                onClick={() => setChangePasswordOpen(true)}
                                className="flex items-center w-full px-3 py-3 rounded-lg text-sm font-medium transition-all duration-200 text-gray-300 hover:bg-gray-800 hover:text-white group"
                            >
                                <FiLock className="mr-3 h-5 w-5 text-gray-400 group-hover:text-white" />
                                Change Password
                            </button>
                        </div>
                    </div>
                </div>

                {/* Main Content - Scrollable */}
                <div className="flex-1 flex flex-col overflow-hidden">
                    <main className="flex-1 bg-white overflow-y-auto">
                        <div className="px-4 py-6 sm:px-6 lg:px-8 text-black">
                            {children}
                        </div>
                    </main>
                </div>
            </div>

            {/* Footer - Fixed */}
            <footer className="text-white py-2 px-4 text-center text-xs sm:text-sm flex-shrink-0" style={{ backgroundColor: 'rgb(151, 0, 3)' }}>
                <div className="flex flex-col sm:flex-row justify-between items-center gap-1 sm:gap-0">
                    <span>© {new Date().getFullYear()} KL University SAC Activities. All Rights Reserved.</span>
                    <span className="mt-1 sm:mt-0 flex flex-wrap items-center justify-center gap-1">
                        <span>Designed and Developed by</span>
                        <a href="https://sac.kluniversity.in/" target="_blank" rel="noopener noreferrer" className="text-white hover:text-red-200 transition-colors duration-200 font-semibold underline-offset-2 hover:underline">Student Activity Center (SAC)</a>
                    </span>
                </div>
            </footer>

            {/* Mobile sidebar overlay */}
            {sidebarOpen && (
                <button 
                    className="fixed inset-0 bg-black/50 z-10 lg:hidden"
                    onClick={() => setSidebarOpen(false)}
                    aria-label="Close sidebar"
                ></button>
            )}

            {/* Change Password Modal */}
            <ChangePassword 
                isOpen={changePasswordOpen}
                onClose={() => setChangePasswordOpen(false)}
            />
        </div>
    );
}
