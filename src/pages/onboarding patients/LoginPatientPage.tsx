import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import googleLogo from '/icons/googleicon.png';
import { AiOutlineEye, AiOutlineEyeInvisible } from 'react-icons/ai';
import { useLogin, useOAuthLogin } from '../../services/authService';
import { useAuth } from '../../contexts/AuthContext';
import { signInWithPopup } from 'firebase/auth';
import { auth, googleProvider } from '../../config/firebase';
import toast from 'react-hot-toast';

function LoginPatientPage() {
  const [showPassword, setShowPassword] = useState(false);
  const [formData, setFormData] = useState({
    email: '',
    password: '',
  });
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});

  const navigate = useNavigate();
  const { login } = useAuth();
  const loginMutation = useLogin();
  const oauthLoginMutation = useOAuthLogin();

  const isValidIdentifier = (value: string) => {
    const trimmed = value.trim();
    if (!trimmed) return false;
    if (trimmed.includes('@')) {
      return /\S+@\S+\.\S+/.test(trimmed);
    }
    const digitsOnly = trimmed.replace(/[\s\-()]/g, '');
    return /^\+?\d{7,15}$/.test(digitsOnly);
  };

  const validateForm = () => {
    const newErrors: { email?: string; password?: string } = {};

    if (!formData.email.trim()) {
      newErrors.email = 'Email address or phone number is required';
    } else if (!isValidIdentifier(formData.email)) {
      newErrors.email = 'Please enter a valid email address or phone number';
    }

    if (!formData.password) {
      newErrors.password = 'Password is required';
    } else if (formData.password.length < 6) {
      newErrors.password = 'Password must be at least 6 characters';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value,
    }));

    // Clear error when user starts typing
    if (errors[name as keyof typeof errors]) {
      setErrors(prev => ({
        ...prev,
        [name]: undefined,
      }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validateForm()) {
      return;
    }

    const trimmedIdentifier = formData.email.trim();
    const isEmailInput = trimmedIdentifier.includes('@');

    loginMutation.mutate(
      {
        identifier: isEmailInput ? trimmedIdentifier.toLowerCase() : trimmedIdentifier,
        ...(isEmailInput
          ? { email: trimmedIdentifier.toLowerCase() }
          : { phone_number: trimmedIdentifier }),
        password: formData.password,
      },
      {
      onSuccess: (data) => {
        // Update auth context
        login(data.data.token, data.data);

        // Navigate based on user role and verification status
        const userType = data.data.user_type?.toLowerCase();
        const isProvider = userType === 'diagnosticprovider' || userType === 'provider' || userType === 'clinician';

        if (data.data.email_verified) {
          if (isProvider) {
            const isProviderOnboardingComplete =
              data.data.is_onboarding_complete ??
              data.data.provider?.profile_complete ??
              data.data.profile_complete;

            navigate(isProviderOnboardingComplete ? '/provider/dashboard' : '/welcome-provider', { replace: true });
          } else {
            const hasCompletedOnboarding = !!data.data.is_onboarding_complete;
            if (hasCompletedOnboarding) {
              localStorage.setItem('justLoggedIn', 'false');
              navigate('/booking-history');
            } else {
              navigate('/patient/my-account');
            }
          }
        } else {
          navigate(isProvider ? '/providers/verify' : '/verify');
        }
      },
      onError: (error) => {
        // Error message is already handled by the useLogin hook
      },
    });
  };

  /**
   * Handle Google Sign-In with Firebase
   */
  const handleGoogleLogin = async () => {
    try {
      // Sign in with Google using Firebase
      const result = await signInWithPopup(auth, googleProvider);
      const user = result.user;

      // Get the Firebase ID token
      const idToken = await user.getIdToken();

      // Get user info from Firebase user object
      const email = user.email || '';
      const name = user.displayName || '';
      const photoURL = user.photoURL || '';
      const phoneNumber = user.phoneNumber || '';

      // Call OAuth login API with Firebase ID token
      oauthLoginMutation.mutate({
        idToken: idToken,
        provider: 'google',
        email: email,
        name: name,
        photoURL: photoURL,
        phoneNumber: phoneNumber,
      }, {
        onSuccess: (data) => {
          // Store into auth context if token is present (React Query hook stores localStorage, but context drives routing)
          if (data?.data?.token) {
            login(data.data.token, data.data as any);
          }

          // Navigate based on user role and verification status
          const userType = data?.data?.user_type?.toLowerCase();
          const isProvider = userType === 'diagnosticprovider' || userType === 'provider' || userType === 'clinician';

          if (data?.data?.email_verified === false) {
            navigate(isProvider ? '/providers/verify' : '/verify');
            return;
          }

          if (isProvider) {
            const isProviderOnboardingComplete =
              data?.data?.is_onboarding_complete ??
              data?.data?.provider?.profile_complete ??
              data?.data?.profile_complete;

            navigate(isProviderOnboardingComplete ? '/provider/dashboard' : '/welcome-provider', { replace: true });
          } else {
            const hasCompletedOnboarding = !!data?.data?.is_onboarding_complete;
            if (hasCompletedOnboarding) {
              localStorage.setItem('justLoggedIn', 'false');
              navigate('/booking-history');
            } else {
              localStorage.setItem('justLoggedIn', 'true');
              navigate('/patient/my-account');
            }
          }
        },
        onError: (error: any) => {
          console.error('OAuth login error:', error);
        }
      });
    } catch (error: any) {
      console.error('Error during Google sign-in:', error);

      // Handle specific Firebase errors
      if (error.code === 'auth/popup-closed-by-user') {
        toast.error('Sign-in was cancelled. Please try again.');
      } else if (error.code === 'auth/popup-blocked') {
        toast.error('Popup was blocked. Please allow popups and try again.');
      } else {
        toast.error('An error occurred during Google sign-in. Please try again.');
      }
    }
  };

  return (
    <div className="min-h-[calc(100vh-theme(spacing.16))] flex flex-col items-center justify-between">
      <div className="flex-1 w-full max-w-[480px] px-4 flex flex-col justify-center py-12">
        <h1
          className="font-semibold text-[32px] leading-[44.3px] tracking-normal text-center align-middle mb-8 text-primary"
        >
          Sign in to your account
        </h1>

        {/* Google login */}
        <div className="flex space-x-12 mb-4 w-full">
          <button
            type="button"
            onClick={handleGoogleLogin}
            className="flex items-center justify-center border w-full h-[40px] gap-2 rounded-[6px] border-gray-300 p-2 hover:bg-gray-50 transition-colors"
          >
            <img src={googleLogo} alt="google" className="w-5 h-5" />
            <span>Continue with Google</span>
          </button>
        </div>

        {/* Divider */}
        <div className="flex items-center w-full max-w-[480px] px-[69.5px] mx-auto mb-4">
          <hr className="flex-1 border-t border-gray-300" />
          <span className="px-2 text-gray-500 font-medium">or</span>
          <hr className="flex-1 border-t border-gray-300" />
        </div>

        {/* Email / Phone & Password fields */}
        <form onSubmit={handleSubmit} className="flex flex-col w-full gap-[24px]">
          <div className="flex flex-col">
            <label htmlFor="email" className="text-gray-700 mb-1">Email address or phone number</label>
            <input
              type="text"
              id="email"
              name="email"
              value={formData.email}
              onChange={handleInputChange}
              placeholder="name@example.com or +234 801 234 5678"
              autoComplete="username"
              className={`w-full h-[40px] border rounded-[6px] px-3 focus:outline-none focus:ring-2 focus:ring-primary/20 ${errors.email ? 'border-red-500' : 'border-gray-300'
                }`}
            />
            <div className="h-5">
              {errors.email && <span className="text-red-500 text-xs">{errors.email}</span>}
            </div>
          </div>

          <div className="flex flex-col relative">
            <label htmlFor="password" className="text-gray-700 mb-1">Password</label>
            <input
              type={showPassword ? 'text' : 'password'}
              id="password"
              name="password"
              value={formData.password}
              onChange={handleInputChange}
              placeholder="Password"
              className={`w-full h-[40px] border rounded-[6px] px-3 pr-10 focus:outline-none focus:ring-2 focus:ring-primary/20 ${errors.password ? 'border-red-500' : 'border-gray-300'
                }`}
            />
            <button
              type="button"
              className="absolute right-3 top-9 text-gray-500 hover:text-gray-700"
              onClick={() => setShowPassword(!showPassword)}
            >
              {showPassword ? <AiOutlineEyeInvisible size={20} /> : <AiOutlineEye size={20} />}
            </button>
            <div className="h-5">
              {errors.password && <span className="text-red-500 text-xs">{errors.password}</span>}
            </div>
          </div>

          <div className="text-right -mt-2">
            <Link to="/forgot-password" className="text-sm text-gray-600 underline hover:text-primary transition-colors">
              Forgot password?
            </Link>
          </div>

          {/* Sign in button */}
          <button
            type="submit"
            disabled={loginMutation.isPending}
            className={`w-full h-[40px] rounded-[6px] font-medium text-[14px] leading-[22.4px] tracking-normal align-middle transition-colors ${loginMutation.isPending
              ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
              : 'bg-primary text-white hover:bg-primary/90'
              }`}
          >
            {loginMutation.isPending ? 'Signing in...' : 'Sign in'}
          </button>
        </form>
      </div>

    </div>
  );
}

export default LoginPatientPage;