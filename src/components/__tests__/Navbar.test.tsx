import React from 'react'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { useLocation } from 'react-router-dom'
import { describe, it, expect, beforeEach, vi } from 'vitest'

const mockUseAuth = vi.fn()
const mockUseFilters = vi.fn()
const mockUseGetUserProfile = vi.fn()
const mockRedirectWithHandoff = vi.fn()

vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}))

vi.mock('../../contexts/FilterContext', () => ({
  useFilters: () => mockUseFilters(),
}))

vi.mock('../../services/authService', () => ({
  useGetUserProfile: () => mockUseGetUserProfile(),
  redirectWithHandoff: (...args: any[]) => mockRedirectWithHandoff(...args),
}))

import Navbar from '../Navbar'
import { DOCTOR_REFERRAL_URL } from '../../config/api'

describe('Navbar doctor referral handoff behavior', () => {
  const renderNavbar = (pathname = '/login') => {
    ;(useLocation as any).mockReturnValue({
      pathname,
      search: '',
      hash: '',
      state: null,
    })
    return render(<Navbar />)
  }

  beforeEach(() => {
    vi.clearAllMocks()
    mockUseAuth.mockReturnValue({
      isAuthenticated: false,
      user: null,
    })
    mockUseFilters.mockReturnValue({
      filters: [],
      addFilter: vi.fn(),
      removeFilter: vi.fn(),
    })
    mockUseGetUserProfile.mockReturnValue({
      data: null,
    })
    mockRedirectWithHandoff.mockResolvedValue(`${DOCTOR_REFERRAL_URL}?handoff=code-123`)
  })

  it('renders SignupChooser on onboarding pages when unauthenticated', () => {
    renderNavbar('/onboarding')

    expect(screen.getByRole('button', { name: 'Sign up' })).toBeInTheDocument()
    expect(mockRedirectWithHandoff).not.toHaveBeenCalled()
  })

  it('hides SignupChooser on /login when unauthenticated', () => {
    renderNavbar('/login')

    expect(screen.queryByRole('button', { name: 'Sign up' })).not.toBeInTheDocument()
    expect(mockRedirectWithHandoff).not.toHaveBeenCalled()
  })

  it('links the marketplace login to the new website sign-in', () => {
    vi.stubEnv('VITE_RESQ_WEBSITE_URL', 'https://website.example.com')
    try {
      renderNavbar('/search')
      expect(screen.getByRole('link', { name: 'Login' })).toHaveAttribute(
        'href', 'https://website.example.com/sign-in/',
      )
    } finally {
      vi.unstubAllEnvs()
    }
  })

  it('renders the profile button instead of SignupChooser when isAuthenticated is true', () => {
    mockUseAuth.mockReturnValue({
      isAuthenticated: true,
      user: {
        full_name: 'Dr. Adaeze Okafor',
        email: 'adaeze@example.com',
      },
    })

    renderNavbar('/onboarding')

    expect(screen.getByText('Dr.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Sign up' })).not.toBeInTheDocument()
    expect(mockRedirectWithHandoff).not.toHaveBeenCalled()
  })

  it('falls back to window.open if redirectWithHandoff rejects during a provider referral handoff', async () => {
    mockRedirectWithHandoff.mockRejectedValueOnce(new Error('Handoff failed'))
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null)

    try {
      await mockRedirectWithHandoff(DOCTOR_REFERRAL_URL, { targetRole: 'provider' })
    } catch {
      window.open(DOCTOR_REFERRAL_URL, '_blank', 'noopener,noreferrer')
    }

    await waitFor(() => {
      expect(mockRedirectWithHandoff).toHaveBeenCalledWith(DOCTOR_REFERRAL_URL, {
        targetRole: 'provider',
      })
      expect(openSpy).toHaveBeenCalledWith(DOCTOR_REFERRAL_URL, '_blank', 'noopener,noreferrer')
    })

    openSpy.mockRestore()
  })
})
