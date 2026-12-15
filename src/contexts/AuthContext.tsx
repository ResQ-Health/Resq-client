import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';

interface User {
    id: string;
    full_name: string;
    email: string;
    phone_number: string;
    user_type: string;
    is_admin: boolean;
    email_verified: boolean;
    phone_verified?: boolean;
    is_onboarding_complete?: boolean;
    onboarding_missing_sections?: string[];
    // Some backend responses use provider.profile_complete instead of is_onboarding_complete
    provider?: {
        id?: string;
        profile_complete?: boolean;
        [key: string]: unknown;
    };
    // Some responses may place profile_complete at root (legacy)
    profile_complete?: boolean;
    created_at: string;
    profile_picture?: {
        url: string;
    };
}

interface AuthContextType {
    user: User | null;
    token: string | null;
    login: (token: string, user: User) => void;
    logout: () => void;
    updateUser: (userData: Partial<User>) => void;
    isAuthenticated: boolean;
    loading: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = () => {
    const context = useContext(AuthContext);
    if (context === undefined) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
};

interface AuthProviderProps {
    children: ReactNode;
}

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
    const [user, setUser] = useState<User | null>(null);
    const [token, setToken] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const queryClient = useQueryClient();

    useEffect(() => {
        // Development helper for test authentication
        if (import.meta.env.DEV) {
            const urlParams = new URLSearchParams(window.location.search);
            const devLogin = urlParams.get('dev_login');
            if (devLogin === 'patient') {
                const devPatientToken = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6IjY4MTI1ZGE0M2E3MzIyNzliZDVkNDEzNiIsInVzZXJfdHlwZSI6IlBhdGllbnQiLCJpYXQiOjE3OTI2MDkyNzcsImV4cCI6MTc5MzIxNDA3N30.dRZXDj5wpA1SHhmcwa_ALH2ch-12cWL0e0CjSyE1oYc";
                const devPatientUser: User = {
                    id: "-2R9hQGZpp",
                    full_name: "abdurrahman yusuff",
                    email: "abdurrahmanyusuph@gmail.com",
                    phone_number: "08138966213",
                    user_type: "Patient",
                    is_admin: false,
                    email_verified: true,
                    is_onboarding_complete: true,
                    created_at: new Date().toISOString()
                };
                localStorage.setItem('authToken', devPatientToken);
                localStorage.setItem('user', JSON.stringify(devPatientUser));
                setToken(devPatientToken);
                setUser(devPatientUser);
                setLoading(false);
                return;
            } else if (devLogin === 'provider') {
                const devProviderToken = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6IjY4MTI2MDIzM2E3MzIyNzliZDVkNDE0NSIsInVzZXJfdHlwZSI6IkRpYWdub3N0aWNQcm92aWRlciIsImlhdCI6MTc5MjYwOTI3NywiZXhwIjoxNzkzMjE0MDc3fQ.mTBYJfqSc3wDf7BxBaBDx6HmWRmniPFBRZiZhNJNMUM";
                const devProviderUser: User = {
                    id: "sSgDBhat0H",
                    full_name: "Enaikele Omoh kelvin",
                    email: "enaikeleomoh@gmail.com",
                    phone_number: "9876543210",
                    user_type: "DiagnosticProvider",
                    is_admin: false,
                    email_verified: true,
                    is_onboarding_complete: true,
                    profile_complete: true,
                    created_at: new Date().toISOString()
                };
                localStorage.setItem('authToken', devProviderToken);
                localStorage.setItem('user', JSON.stringify(devProviderUser));
                setToken(devProviderToken);
                setUser(devProviderUser);
                setLoading(false);
                return;
            }
        }

        // Check for existing token on app load and keep tabs in sync
        const syncFromStorage = () => {
            const storedToken = localStorage.getItem('authToken');
            const storedUser = localStorage.getItem('user');

            if (storedToken && storedUser) {
                try {
                    const userData: User = JSON.parse(storedUser);
                    const normalizedUser: User = {
                        ...userData,
                        is_onboarding_complete:
                            userData.is_onboarding_complete ??
                            userData.provider?.profile_complete ??
                            userData.profile_complete,
                    };
                    setToken(storedToken);
                    setUser(normalizedUser);
                } catch {
                    localStorage.removeItem('authToken');
                    localStorage.removeItem('user');
                    setToken(null);
                    setUser(null);
                }
            } else {
                setToken(null);
                setUser(null);
            }
        };

        syncFromStorage();
        setLoading(false);

        const handleStorage = (event: StorageEvent) => {
            if (event.key === null || event.key === 'authToken' || event.key === 'user') {
                syncFromStorage();
                queryClient.invalidateQueries({ queryKey: ['userProfile'] });
            }
        };
        const handleFocusOrVisible = () => {
            if (document.visibilityState === 'visible') {
                syncFromStorage();
            }
        };

        window.addEventListener('storage', handleStorage);
        window.addEventListener('focus', syncFromStorage);
        document.addEventListener('visibilitychange', handleFocusOrVisible);

        return () => {
            window.removeEventListener('storage', handleStorage);
            window.removeEventListener('focus', syncFromStorage);
            document.removeEventListener('visibilitychange', handleFocusOrVisible);
        };
    }, [queryClient]);

    // Listen for user update events from profile updates
    useEffect(() => {
        const handleUserUpdate = (event: CustomEvent) => {
            const updatedUser = event.detail;
            setUser(updatedUser);
        };

        window.addEventListener('userUpdated', handleUserUpdate as EventListener);
        return () => {
            window.removeEventListener('userUpdated', handleUserUpdate as EventListener);
        };
    }, []);

    const login = (newToken: string, userData: User) => {
        // Normalize onboarding flag for providers (backend may return provider.profile_complete)
        const normalizedUser: User = {
            ...userData,
            is_onboarding_complete:
                userData.is_onboarding_complete ??
                userData.provider?.profile_complete ??
                userData.profile_complete,
        };
        setToken(newToken);
        setUser(normalizedUser);
        localStorage.setItem('authToken', newToken);
        localStorage.setItem('user', JSON.stringify(normalizedUser));
    };

    const logout = () => {
        // Clear React Query cache
        queryClient.clear();

        // Clear all user-specific localStorage items
        localStorage.removeItem('authToken');
        localStorage.removeItem('user');
        localStorage.removeItem('patientProfile');
        localStorage.removeItem('bookingDraft');
        localStorage.removeItem('justLoggedIn');
        localStorage.removeItem('onboarding_completed');

        // Clear all receipt sent flags (they follow pattern: receipt_sent_${appointmentId})
        Object.keys(localStorage).forEach(key => {
            if (key.startsWith('receipt_sent_')) {
                localStorage.removeItem(key);
            }
        });

        // Clear state
        setToken(null);
        setUser(null);
    };

    const updateUser = (userData: Partial<User>) => {
        if (user) {
            const updatedUser = { ...user, ...userData };
            setUser(updatedUser);
            localStorage.setItem('user', JSON.stringify(updatedUser));
        }
    };

    const value = {
        user,
        token,
        login,
        logout,
        updateUser,
        isAuthenticated: !!token && !!user,
        loading,
    };

    return (
        <AuthContext.Provider value={value}>
            {children}
        </AuthContext.Provider>
    );
}; 