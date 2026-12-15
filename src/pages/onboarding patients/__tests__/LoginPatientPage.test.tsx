import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { vi, describe, it, expect, beforeEach } from 'vitest'
import { LoginPage } from '../../LoginPage'

const mockNavigate = vi.fn()
const mockMutate = vi.fn()

vi.mock('../../../contexts/AuthContext', () => ({
    useAuth: () => ({
        login: vi.fn(),
        logout: vi.fn(),
        isAuthenticated: false,
        loading: false,
        user: null,
        token: null,
        updateUser: vi.fn(),
    }),
}))

vi.mock('../../../config/firebase', () => ({
    auth: {},
    googleProvider: {},
}))

vi.mock('firebase/auth', () => ({
    getAuth: vi.fn(() => ({})),
    GoogleAuthProvider: vi.fn(),
    signInWithPopup: vi.fn(),
}))

vi.mock('react-hot-toast', () => ({
    default: {
        success: vi.fn(),
        error: vi.fn(),
    },
}))

vi.mock('../../../components/SEO', () => ({
    SEO: () => null,
}))

describe('LoginPatientPage / LoginPage sign-in form', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        ;(useNavigate as any).mockReturnValue(mockNavigate)
        ;(useLocation as any).mockReturnValue({
            pathname: '/sign-in',
            search: '',
            hash: '',
            state: null,
        })
        ;(useQueryClient as any).mockReturnValue({
            invalidateQueries: vi.fn(),
        })
        ;(useMutation as any).mockReturnValue({
            mutate: mockMutate,
            isPending: false,
        })
    })

    it('renders login form correctly', () => {
        render(<LoginPage expectedRole="patient" />)

        expect(screen.getByText('Sign in to your account')).toBeInTheDocument()
        expect(screen.getByLabelText(/Email address or phone number/i)).toBeInTheDocument()
        expect(screen.getByLabelText('Password')).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument()
    })

    it('validates email/identifier field', async () => {
        render(<LoginPage expectedRole="patient" />)

        const submitButton = screen.getByRole('button', { name: 'Sign in' })
        fireEvent.click(submitButton)

        expect(await screen.findByText('Email address or phone number is required')).toBeInTheDocument()
        expect(mockMutate).not.toHaveBeenCalled()
    })

    it('validates password field', async () => {
        render(<LoginPage expectedRole="patient" />)

        const identifierInput = screen.getByLabelText(/Email address or phone number/i)
        const submitButton = screen.getByRole('button', { name: 'Sign in' })

        fireEvent.change(identifierInput, { target: { value: 'test@example.com' } })
        fireEvent.click(submitButton)

        expect(await screen.findByText('Password is required')).toBeInTheDocument()
        expect(mockMutate).not.toHaveBeenCalled()
    })

    it('submits form with valid data', async () => {
        render(<LoginPage expectedRole="patient" />)

        const identifierInput = screen.getByLabelText(/Email address or phone number/i)
        const passwordInput = screen.getByLabelText('Password')
        const submitButton = screen.getByRole('button', { name: 'Sign in' })

        fireEvent.change(identifierInput, { target: { value: 'test@example.com' } })
        fireEvent.change(passwordInput, { target: { value: 'password123' } })
        fireEvent.click(submitButton)

        await waitFor(() => {
            expect(mockMutate).toHaveBeenCalledWith(
                expect.objectContaining({
                    email: 'test@example.com',
                    password: 'password123',
                }),
                expect.objectContaining({
                    onSuccess: expect.any(Function),
                    onError: expect.any(Function),
                })
            )
        })
    })

    it('clears validation errors when user starts typing', async () => {
        render(<LoginPage expectedRole="patient" />)

        const identifierInput = screen.getByLabelText(/Email address or phone number/i)
        const submitButton = screen.getByRole('button', { name: 'Sign in' })

        fireEvent.click(submitButton)
        expect(await screen.findByText('Email address or phone number is required')).toBeInTheDocument()

        fireEvent.change(identifierInput, { target: { value: 'user@example.com' } })
        expect(screen.queryByText('Email address or phone number is required')).not.toBeInTheDocument()
    })
})
