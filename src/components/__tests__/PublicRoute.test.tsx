import { render, screen } from '@testing-library/react'
import { vi, describe, it, expect, beforeEach } from 'vitest'
import { PublicRoute } from '../PublicRoute'
import { BrowserRouter } from 'react-router-dom'

const { mockPathname, mockSearch } = vi.hoisted(() => ({
    mockPathname: { value: '/test' },
    mockSearch: { value: '' },
}))

// Mock the auth context
vi.mock('../../contexts/AuthContext', () => ({
    useAuth: vi.fn(),
}))

// Mock react-router-dom with all necessary components
vi.mock('react-router-dom', async () => {
    const actual = await vi.importActual('react-router-dom')
    return {
        ...actual,
        useLocation: () => ({ pathname: mockPathname.value, search: mockSearch.value }),
        Navigate: ({ to }: { to: string }) => <div data-testid="navigate" data-to={to}>Navigate to {to}</div>,
    }
})

import { useAuth } from '../../contexts/AuthContext'

describe('PublicRoute', () => {
    const mockUseAuth = useAuth as any

    const renderWithRouter = (component: React.ReactElement) => {
        return render(
            <BrowserRouter>
                {component}
            </BrowserRouter>
        )
    }

    beforeEach(() => {
        vi.clearAllMocks()
        mockPathname.value = '/test'
        mockSearch.value = ''
    })

    it('should show loading spinner when auth is loading', () => {
        mockUseAuth.mockReturnValue({
            isAuthenticated: false,
            loading: true,
        })

        renderWithRouter(
            <PublicRoute>
                <div>Test Content</div>
            </PublicRoute>
        )

        expect(screen.getByTestId('loading-spinner')).toBeInTheDocument() // Loading spinner should be visible
        expect(screen.queryByText('Test Content')).not.toBeInTheDocument() // Content should not be visible
    })

    it('should redirect authenticated users to default route', () => {
        mockUseAuth.mockReturnValue({
            isAuthenticated: true,
            loading: false,
            user: { phone_verified: true, phone_number: '+2348012345678' },
        })

        renderWithRouter(
            <PublicRoute>
                <div>Test Content</div>
            </PublicRoute>
        )

        expect(screen.getByTestId('navigate')).toBeInTheDocument()
        expect(screen.getByTestId('navigate')).toHaveAttribute('data-to', '/patient/my-account')
    })

    it('should redirect authenticated users to custom route', () => {
        mockUseAuth.mockReturnValue({
            isAuthenticated: true,
            loading: false,
            user: { phone_verified: true, phone_number: '+2348012345678' },
        })

        renderWithRouter(
            <PublicRoute redirectTo="/dashboard">
                <div>Test Content</div>
            </PublicRoute>
        )

        expect(screen.getByTestId('navigate')).toBeInTheDocument()
        expect(screen.getByTestId('navigate')).toHaveAttribute('data-to', '/dashboard')
    })

    it('sends authenticated users with unverified phones to phone verification', () => {
        mockUseAuth.mockReturnValue({
            isAuthenticated: true,
            loading: false,
            user: { phone_verified: false },
        })

        renderWithRouter(
            <PublicRoute>
                <div>Test Content</div>
            </PublicRoute>
        )

        expect(screen.getByTestId('navigate')).toHaveAttribute('data-to', '/verify-phone')
    })

    it('allows authenticated users with unverified email to complete email OTP verification', () => {
        mockPathname.value = '/verify'
        mockUseAuth.mockReturnValue({
            isAuthenticated: true,
            loading: false,
            user: { email_verified: false, phone_verified: false },
        })

        renderWithRouter(
            <PublicRoute>
                <div>Email OTP form</div>
            </PublicRoute>
        )

        expect(screen.getByText('Email OTP form')).toBeInTheDocument()
        expect(screen.queryByTestId('navigate')).not.toBeInTheDocument()
    })

    it('allows authenticated users with a non-empty ?handoff= parameter to reach children', () => {
        mockPathname.value = '/sign-in'
        mockSearch.value = '?handoff=handoff-token-456'
        mockUseAuth.mockReturnValue({
            isAuthenticated: true,
            loading: false,
            user: { phone_verified: true, phone_number: '+2348012345678' },
        })

        renderWithRouter(
            <PublicRoute>
                <div>Login Content</div>
            </PublicRoute>
        )

        expect(screen.getByText('Login Content')).toBeInTheDocument()
        expect(screen.queryByTestId('navigate')).not.toBeInTheDocument()
    })

    it('should allow unauthenticated users to access the route', () => {
        mockUseAuth.mockReturnValue({
            isAuthenticated: false,
            loading: false,
        })

        renderWithRouter(
            <PublicRoute>
                <div>Test Content</div>
            </PublicRoute>
        )

        expect(screen.getByText('Test Content')).toBeInTheDocument()
    })
}) 