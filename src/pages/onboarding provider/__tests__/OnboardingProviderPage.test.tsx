import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import OnboardingProviderPage from '../OnboardingProviderPage';

const { mockRegister } = vi.hoisted(() => ({ mockRegister: vi.fn() }));

vi.mock('../../../services/providerService', () => ({
  useRegisterProvider: () => ({ mutate: mockRegister, isPending: false }),
}));

describe('OnboardingProviderPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('normalizes the provider phone number using the selected country', () => {
    render(<OnboardingProviderPage />);

    fireEvent.change(screen.getByPlaceholderText('XYZ Diagnostics Center'), {
      target: { value: 'Example Diagnostics' },
    });
    fireEvent.change(screen.getByPlaceholderText('Hospital@outlook.com'), {
      target: { value: 'provider@example.com' },
    });
    fireEvent.change(screen.getByRole('combobox', { name: 'Primary phone number country' }), {
      target: { value: 'US' },
    });
    fireEvent.change(screen.getByLabelText('Primary phone number'), {
      target: { value: '(415) 555-2671' },
    });
    fireEvent.change(screen.getByPlaceholderText('Create password'), {
      target: { value: 'password123' },
    });
    const agreementText = screen.getByText(/Yes, I understand and agree/);
    fireEvent.click(agreementText.parentElement?.querySelector('svg') || agreementText);
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));

    expect(mockRegister).toHaveBeenCalledWith(
      expect.objectContaining({ work_phone: '+14155552671' }),
      expect.any(Object)
    );
  });
});
