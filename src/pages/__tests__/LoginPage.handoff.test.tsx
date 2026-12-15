import React from 'react';
import { render, waitFor } from '@testing-library/react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { describe, it, expect, beforeEach, vi } from 'vitest';

const mockNavigate = vi.fn();
const mockLogin = vi.fn();
const mockLogout = vi.fn();
const mockMutate = vi.fn();

vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({
    login: mockLogin,
    logout: mockLogout,
    isAuthenticated: false,
    loading: false,
    user: null,
    token: null,
  }),
}));

vi.mock('../../config/firebase', () => ({
  auth: {},
  googleProvider: {},
}));

vi.mock('firebase/auth', () => ({
  getAuth: vi.fn(() => ({})),
  GoogleAuthProvider: vi.fn(),
  signInWithPopup: vi.fn(),
}));

vi.mock('react-hot-toast', () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock('../../components/SEO', () => ({
  SEO: () => null,
}));

import { LoginPage } from '../../pages/LoginPage';
import { createHandoffToken, exchangeHandoffToken, redirectWithHandoff } from '../../services/authService';
import { API_ENDPOINTS, apiClient } from '../../config/api';

describe('Handoff service functions & LoginPage handoff redemption', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (useNavigate as any).mockReturnValue(mockNavigate);
    (useLocation as any).mockReturnValue({
      pathname: '/sign-in',
      search: '',
      hash: '',
      state: null,
    });
    (useQueryClient as any).mockReturnValue({
      invalidateQueries: vi.fn(),
    });
    (useMutation as any).mockImplementation((options: any) => ({
      mutate: (variables: any, callOptions?: any) => {
        mockMutate(variables, callOptions);
        if (options?.mutationFn) {
          Promise.resolve(options.mutationFn(variables))
            .then((data) => {
              options?.onSuccess?.(data, variables, undefined);
              callOptions?.onSuccess?.(data, variables, undefined);
            })
            .catch((err) => {
              options?.onError?.(err, variables, undefined);
              callOptions?.onError?.(err, variables, undefined);
            });
        }
      },
      mutateAsync: vi.fn(),
      isPending: false,
    }));
  });

  it('calls CREATE_HANDOFF and EXCHANGE_HANDOFF endpoints in authService', async () => {
    const postSpy = vi.spyOn(apiClient, 'post');

    postSpy.mockResolvedValueOnce({
      data: {
        success: true,
        data: {
          code: 'handoff-code-abc',
          target_role: 'patient',
          redirect_to: '/booking-history',
          expires_in: 120,
          expires_at: '2026-12-14T22:10:00.000Z',
        },
      },
    } as any);

    const created = await createHandoffToken({
      target_role: 'patient',
      redirect_to: '/booking-history',
    });

    expect(postSpy).toHaveBeenCalledWith(API_ENDPOINTS.COMMON.AUTH.CREATE_HANDOFF, {
      target_role: 'patient',
      redirect_to: '/booking-history',
    });
    expect(created.data.code).toBe('handoff-code-abc');

    postSpy.mockResolvedValueOnce({
      data: {
        success: true,
        data: {
          id: 'patient-1',
          email: 'patient@resqhealth.africa',
          phone_number: '+2348012345678',
          phone_verified: true,
          email_verified: true,
          user_type: 'Patient',
          is_onboarding_complete: true,
          token: 'session-jwt-123',
        },
      },
    } as any);

    const exchanged = await exchangeHandoffToken({ code: 'handoff-code-abc' });

    expect(postSpy).toHaveBeenCalledWith(API_ENDPOINTS.COMMON.AUTH.EXCHANGE_HANDOFF, {
      code: 'handoff-code-abc',
    });
    expect(exchanged.data.token).toBe('session-jwt-123');
    postSpy.mockRestore();
  });

  it('redeems ?handoff= on /sign-in, hydrates auth, strips query param, and navigates to redirect_to', async () => {
    const replaceStateSpy = vi.spyOn(window.history, 'replaceState');
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValueOnce({
      data: {
        success: true,
        data: {
          id: 'patient-1',
          full_name: 'Patient One',
          email: 'patient@resqhealth.africa',
          phone_number: '+2348012345678',
          phone_verified: true,
          email_verified: true,
          user_type: 'Patient',
          is_onboarding_complete: true,
          redirect_to: '/booking-history',
          token: 'jwt-patient-1',
        },
      },
    } as any);

    (useLocation as any).mockReturnValue({
      pathname: '/sign-in',
      search: '?handoff=single-use-token-1',
      hash: '',
      state: null,
    });

    render(<LoginPage expectedRole="patient" />);

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith(API_ENDPOINTS.COMMON.AUTH.EXCHANGE_HANDOFF, {
        code: 'single-use-token-1',
      });
    });

    await waitFor(() => {
      expect(mockLogin).toHaveBeenCalledWith(
        'jwt-patient-1',
        expect.objectContaining({
          id: 'patient-1',
          user_type: 'Patient',
          is_onboarding_complete: true,
        })
      );
      expect(mockNavigate).toHaveBeenCalledWith('/booking-history', { replace: true });
    });

    expect(replaceStateSpy).toHaveBeenCalled();
    postSpy.mockRestore();
  });

  it('rejects a provider account on /sign-in and redirects to /sign-in/provider', async () => {
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValueOnce({
      data: {
        success: true,
        data: {
          id: 'provider-1',
          full_name: 'Clinic Admin',
          email: 'clinic@resqhealth.africa',
          phone_number: '+2348022223333',
          phone_verified: true,
          email_verified: true,
          user_type: 'DiagnosticProvider',
          is_onboarding_complete: true,
          token: 'jwt-provider-1',
        },
      },
    } as any);

    (useLocation as any).mockReturnValue({
      pathname: '/sign-in',
      search: '?handoff=provider-handoff-1',
      hash: '',
      state: null,
    });

    render(<LoginPage expectedRole="patient" />);

    await waitFor(() => {
      expect(mockLogout).toHaveBeenCalled();
      expect(mockNavigate).toHaveBeenCalledWith('/sign-in/provider', { replace: true });
    });

    postSpy.mockRestore();
  });

  it('cleans ?handoff= from the URL without calling login or navigate when handoff exchange returns an error', async () => {
    const replaceStateSpy = vi.spyOn(window.history, 'replaceState');
    const postSpy = vi
      .spyOn(apiClient, 'post')
      .mockRejectedValueOnce(new Error('Invalid or expired handoff token'));

    (useLocation as any).mockReturnValue({
      pathname: '/sign-in',
      search: '?handoff=expired-or-invalid-code',
      hash: '',
      state: null,
    });

    render(<LoginPage expectedRole="patient" />);

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith(API_ENDPOINTS.COMMON.AUTH.EXCHANGE_HANDOFF, {
        code: 'expired-or-invalid-code',
      });
      expect(replaceStateSpy).toHaveBeenCalledWith({}, '', '/sign-in');
    });

    expect(mockLogin).not.toHaveBeenCalled();
    expect(mockLogout).not.toHaveBeenCalled();
    expect(mockNavigate).not.toHaveBeenCalled();

    replaceStateSpy.mockRestore();
    postSpy.mockRestore();
  });

  it('exchanges ?handoff= and cleans the URL query string when mounted for an already signed-in user', async () => {
    const replaceStateSpy = vi.spyOn(window.history, 'replaceState');
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValueOnce({
      data: {
        success: true,
        data: {
          id: 'provider-2',
          full_name: 'Dr. Chinedu Eze',
          email: 'doctor@resqhealth.africa',
          phone_number: '+2348033334444',
          phone_verified: true,
          email_verified: true,
          user_type: 'Provider',
          is_onboarding_complete: true,
          redirect_to: '/provider/dashboard',
          token: 'jwt-provider-2',
        },
      },
    } as any);

    (useLocation as any).mockReturnValue({
      pathname: '/sign-in/provider',
      search: '?handoff=signed-in-handoff-789&foo=bar',
      hash: '#section',
      state: null,
    });

    render(<LoginPage expectedRole="provider" />);

    await waitFor(() => {
      expect(replaceStateSpy).toHaveBeenCalledWith(
        {},
        '',
        '/sign-in/provider?foo=bar#section'
      );
      expect(postSpy).toHaveBeenCalledWith(API_ENDPOINTS.COMMON.AUTH.EXCHANGE_HANDOFF, {
        code: 'signed-in-handoff-789',
      });
      expect(mockLogin).toHaveBeenCalledWith(
        'jwt-provider-2',
        expect.objectContaining({
          id: 'provider-2',
          user_type: 'Provider',
        })
      );
      expect(mockNavigate).toHaveBeenCalledWith('/provider/dashboard', { replace: true });
    });

    replaceStateSpy.mockRestore();
    postSpy.mockRestore();
  });

  it('creates a handoff token and builds a ?handoff= redirect URL in redirectWithHandoff', async () => {
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValueOnce({
      data: {
        success: true,
        data: {
          code: 'handoff-redirect-999',
          target_role: 'provider',
          redirect_to: '/provider/dashboard',
          expires_in: 120,
          expires_at: '2026-12-14T22:20:00.000Z',
        },
      },
    } as any);

    const resolved = await redirectWithHandoff('https://ref.resqhealth.africa/sign-in', {
      targetRole: 'provider',
      redirectTo: '/provider/dashboard',
    });

    expect(postSpy).toHaveBeenCalledWith(API_ENDPOINTS.COMMON.AUTH.CREATE_HANDOFF, {
      target_role: 'provider',
      redirect_to: '/provider/dashboard',
    });
    expect(resolved).toBe('https://ref.resqhealth.africa/sign-in?handoff=handoff-redirect-999');

    postSpy.mockRestore();
  });
});
