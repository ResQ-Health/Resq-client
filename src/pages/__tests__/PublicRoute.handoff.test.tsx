import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.unmock('@tanstack/react-query');
vi.unmock('react-router-dom');

import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../../contexts/AuthContext';
import { PublicRoute } from '../../components/PublicRoute';
import LoginPage from '../LoginPage';
import { apiClient } from '../../config/api';
import { useGetUserProfile } from '../../services/authService';

vi.mock('../../config/firebase', () => ({
  auth: {},
  googleProvider: {},
}));

vi.mock('../../components/SignupChooser', () => ({
  default: () => <span>Sign up</span>,
}));

vi.mock('react-hot-toast', () => ({
  default: Object.assign(vi.fn(), {
    success: vi.fn(),
    error: vi.fn(),
  }),
}));

describe('PublicRoute + LoginPage handoff integration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    const store: Record<string, string> = {};
    Object.defineProperty(window, 'localStorage', {
      value: {
        getItem: (k: string) => (k in store ? store[k] : null),
        setItem: (k: string, v: string) => {
          store[k] = String(v);
        },
        removeItem: (k: string) => {
          delete store[k];
        },
        clear: () => {
          for (const k of Object.keys(store)) delete store[k];
        },
        key: (i: number) => Object.keys(store)[i] ?? null,
        get length() {
          return Object.keys(store).length;
        },
      },
      writable: true,
      configurable: true,
    });
  });

  it('redeems a patient handoff code under StrictMode + BrowserRouter and navigates to /patient/my-account', async () => {
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValueOnce({
      data: {
        status: true,
        message: 'Handoff token exchanged successfully',
        data: {
          id: 'patient-1',
          full_name: 'ubaka glory',
          email: 'unhv4zlxss@ripelane.com',
          phone_number: '08012345678',
          user_type: 'Patient',
          email_verified: true,
          phone_verified: true,
          is_onboarding_complete: false,
          token: 'jwt-patient-1',
        },
      },
    } as any);

    const queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: 1 },
      },
    });

    window.history.pushState({}, '', '/sign-in?handoff=handoff-patient-1');

    render(
      <React.StrictMode>
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <BrowserRouter>
              <Routes>
                <Route
                  path="/sign-in"
                  element={
                    <PublicRoute>
                      <LoginPage expectedRole="patient" />
                    </PublicRoute>
                  }
                />
                <Route path="/patient/my-account" element={<div>Patient Account Page</div>} />
                <Route path="/booking-history" element={<div>Booking History Page</div>} />
                <Route path="/verify-phone" element={<div>Verify Phone Page</div>} />
              </Routes>
            </BrowserRouter>
          </AuthProvider>
        </QueryClientProvider>
      </React.StrictMode>
    );

    await waitFor(() => {
      expect(screen.getByText('Patient Account Page')).toBeInTheDocument();
    });

    expect(postSpy).toHaveBeenCalledWith('/api/v1/auth/handoff/exchange', {
      code: 'handoff-patient-1',
    });
    expect(postSpy).toHaveBeenCalledTimes(1);
    expect(window.location.pathname).toBe('/patient/my-account');
  });

  it('navigates cleanly even when MemoryRouter holds initial ?handoff search params during StrictMode', async () => {
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValueOnce({
      data: {
        status: true,
        message: 'Handoff token exchanged successfully',
        data: {
          id: 'patient-2',
          full_name: 'ubaka glory',
          email: 'unhv4zlxss@ripelane.com',
          phone_number: '08012345678',
          user_type: 'Patient',
          email_verified: true,
          phone_verified: true,
          is_onboarding_complete: true,
          token: 'jwt-patient-2',
        },
      },
    } as any);

    const queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });

    render(
      <React.StrictMode>
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <MemoryRouter initialEntries={['/sign-in?handoff=handoff-patient-2']}>
              <Routes>
                <Route
                  path="/sign-in"
                  element={
                    <PublicRoute>
                      <LoginPage expectedRole="patient" />
                    </PublicRoute>
                  }
                />
                <Route path="/patient/my-account" element={<div>Patient Account Page</div>} />
                <Route path="/booking-history" element={<div>Booking History Page</div>} />
              </Routes>
            </MemoryRouter>
          </AuthProvider>
        </QueryClientProvider>
      </React.StrictMode>
    );

    await waitFor(() => {
      expect(screen.getByText('Booking History Page')).toBeInTheDocument();
    });
    expect(postSpy).toHaveBeenCalledTimes(1);
  });

  it('deduplicates handoff exchange and still navigates if LoginPage remounts mid-flight', async () => {
    let resolveExchange!: (value: any) => void;
    const exchangePromise = new Promise((resolve) => {
      resolveExchange = resolve;
    });
    const postSpy = vi.spyOn(apiClient, 'post').mockReturnValueOnce(exchangePromise as any);

    const queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });

    const Tree = ({ mountKey }: { mountKey: number }) => (
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <MemoryRouter initialEntries={['/sign-in?handoff=handoff-remount-1']}>
            <Routes>
              <Route
                path="/sign-in"
                element={
                  <PublicRoute>
                    <LoginPage key={mountKey} expectedRole="patient" />
                  </PublicRoute>
                }
              />
              <Route path="/patient/my-account" element={<div>Patient Account Page</div>} />
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </QueryClientProvider>
    );

    const { rerender } = render(<Tree mountKey={1} />);

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledTimes(1);
    });

    // Remount LoginPage while the handoff exchange request is still in flight
    rerender(<Tree mountKey={2} />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Signing in...' })).toBeDisabled();
    });

    resolveExchange({
      data: {
        status: true,
        message: 'Handoff token exchanged successfully',
        data: {
          id: 'patient-3',
          full_name: 'ubaka glory',
          email: 'unhv4zlxss@ripelane.com',
          phone_number: '08012345678',
          user_type: 'Patient',
          email_verified: true,
          phone_verified: true,
          is_onboarding_complete: false,
          token: 'jwt-patient-3',
        },
      },
    });

    await waitFor(() => {
      expect(screen.getByText('Patient Account Page')).toBeInTheDocument();
    });
    expect(postSpy).toHaveBeenCalledTimes(1);
  });

  it('does not fetch /api/v1/auth/me in useGetUserProfile before phone verification', async () => {
    const getSpy = vi.spyOn(apiClient, 'get');
    localStorage.setItem('authToken', 'jwt-unverified');
    localStorage.setItem(
      'user',
      JSON.stringify({
        id: 'u-1',
        email: 'unverified@example.com',
        phone_verified: false,
      })
    );

    const Probe = () => {
      useGetUserProfile();
      return <div>Probe</div>;
    };

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <Probe />
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getByText('Probe')).toBeInTheDocument();
    });
    expect(getSpy).not.toHaveBeenCalled();
  });
});
