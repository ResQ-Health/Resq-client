import { render, screen } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import { ProtectedRoute } from '../ProtectedRoute';
import { BrowserRouter } from 'react-router-dom';

const { mockUseLocation } = vi.hoisted(() => ({ mockUseLocation: vi.fn() }));

vi.mock('../../contexts/AuthContext', () => ({
  useAuth: vi.fn(),
}));

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useLocation: mockUseLocation,
    Navigate: ({ to }: { to: string }) => <div data-testid="navigate" data-to={to}>Navigate to {to}</div>,
  };
});

import { useAuth } from '../../contexts/AuthContext';

describe('ProtectedRoute phone verification', () => {
  const mockUseAuth = useAuth as any;

  beforeEach(() => {
    vi.clearAllMocks();
    mockUseLocation.mockReturnValue({ pathname: '/booking-history' });
  });

  it('redirects authenticated users without a verified phone', () => {
    mockUseAuth.mockReturnValue({
      isAuthenticated: true,
      loading: false,
      user: { phone_number: '+2348012345678', phone_verified: false },
    });

    render(
      <BrowserRouter>
        <ProtectedRoute>
          <div>Protected content</div>
        </ProtectedRoute>
      </BrowserRouter>
    );

    expect(screen.getByTestId('navigate')).toHaveAttribute('data-to', '/verify-phone');
  });

  it('allows unverified users to access the verification route', () => {
    mockUseLocation.mockReturnValue({ pathname: '/verify-phone' });
    mockUseAuth.mockReturnValue({
      isAuthenticated: true,
      loading: false,
      user: { phone_number: '+2348012345678', phone_verified: false },
    });

    render(
      <BrowserRouter>
        <ProtectedRoute>
          <div>Verification form</div>
        </ProtectedRoute>
      </BrowserRouter>
    );

    expect(screen.getByText('Verification form')).toBeInTheDocument();
  });
});
