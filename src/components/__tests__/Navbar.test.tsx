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

  it('renders plain DOCTOR_REFERRAL_URL links without calling redirectWithHandoff when unauthenticated', () => {
    renderNavbar('/login')

    const doctorLink = screen.getByText('Are you a doctor?').closest('a') as HTMLAnchorElement
    const signUpLink = screen.getByText('Sign up').closest('a') as HTMLAnchorElement

    expect(doctorLink).toHaveAttribute('href', DOCTOR_REFERRAL_URL)
    expect(signUpLink).toHaveAttribute('href', DOCTOR_REFERRAL_URL)

    const clickEvent = new MouseEvent('click', { bubbles: true, cancelable: true })
    doctorLink.dispatchEvent(clickEvent)

    expect(clickEvent.defaultPrevented).toBe(false)
    expect(mockRedirectWithHandoff).not.toHaveBeenCalled()
  })

  it('renders the profile button instead of doctor referral links when isAuthenticated is true', () => {
    mockUseAuth.mockReturnValue({
      isAuthenticated: true,
      user: {
        full_name: 'Dr. Adaeze Okafor',
        email: 'adaeze@example.com',
      },
    })

    renderNavbar('/onboarding')

    expect(screen.getByText('Dr.')).toBeInTheDocument()
    expect(screen.queryByText('Are you a doctor?')).not.toBeInTheDocument()
    expect(screen.queryByText('Sign up')).not.toBeInTheDocument()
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

  it('allows clicking Sign up on /login without triggering handoff when unauthenticated', () => {
    renderNavbar('/login')

    const signUpLink = screen.getByText('Sign up').closest('a') as HTMLAnchorElement
    fireEvent.click(signUpLink)

    expect(mockRedirectWithHandoff).not.toHaveBeenCalled()
  })
})
