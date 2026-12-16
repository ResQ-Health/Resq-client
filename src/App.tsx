import { lazy, Suspense } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import Layout from './components/Layout'
import PatientLayout from './components/PatientLayout'
import { ProtectedRoute } from './components/ProtectedRoute'
import { PublicRoute } from './components/PublicRoute'
import { SignInEntry } from './components/SignInEntry'
import { OnboardingRoute } from './components/OnboardingRoute'
import ProviderLayout from './components/ProviderLayout'
import { ProviderSearchProvider } from './contexts/ProviderSearchContext'
import { LoadingSpinner } from './components/LoadingSpinner'

const CalendarPage = lazy(() => import('./pages/CalendarPage'))
const OnboardingPage = lazy(() => import('./pages/onboarding patients/OnboardingPage'))
const VerificationPage = lazy(() => import('./pages/onboarding patients/VerificationPage'))
const ForgotPasswordPage = lazy(() => import('./pages/onboarding patients/ForgotPasswordPage'))
const ResetPasswordPage = lazy(() => import('./pages/onboarding patients/ResetPasswordPage'))
const Myaccount = lazy(() => import('./pages/patientSetup/Myaccount'))
const OnboardingProviderPage = lazy(() => import('./pages/onboarding provider/OnboardingProviderPage'))
const VerificationProviderPage = lazy(() => import('./pages/onboarding provider/VerificationProviderPage'))
const WelcomeProviderPage = lazy(() => import('./pages/onboarding provider/WelcomeProviderPage'))
const AccountDetailsPage = lazy(() => import('./pages/patientSetup/AccountDetailsPage'))
const BookingHistoryPage = lazy(() => import('./pages/patientSetup/BookingHistoryPage'))
const FavouritesPage = lazy(() => import('./pages/patientSetup/FavouritesPage'))
const SettingsPage = lazy(() => import('./pages/patientSetup/SettingsPage'))
const SearchPage = lazy(() => import('./pages/Patient/SearchPage'))
const ProviderPage = lazy(() => import('./pages/Patient/ProviderPage'))
const BookingPage = lazy(() => import('./pages/Patient/BookingPage'))
const BookingSuccessPage = lazy(() => import('./pages/Patient/BookingSuccessPage'))
const BookingRequestSuccessPage = lazy(() => import('./pages/Patient/BookingRequestSuccessPage'))
const PaymentCallback = lazy(() => import('./components/PaymentCallback'))
const TermsAndPolicyPage = lazy(() => import('./pages/TermsAndPolicyPage'))
const SupportPage = lazy(() => import('./pages/SupportPage'))
const DashboardPage = lazy(() => import('./pages/provider/DashboardPage'))
const ProviderCalendarPage = lazy(() => import('./pages/provider/ProviderCalendarPage'))
const ServiceDeliveryPage = lazy(() => import('./pages/provider/ServiceDeliveryPage'))
const ProviderPatientsPage = lazy(() => import('./pages/provider/ProviderPatientsPage'))
const ProviderServicesPage = lazy(() => import('./pages/provider/ProviderServicesPage'))
const ProviderPaymentsPage = lazy(() => import('./pages/provider/ProviderPaymentsPage'))
const ProviderSettingsPage = lazy(() => import('./pages/provider/ProviderSettingsPage'))
const ProviderReportsPage = lazy(() => import('./pages/provider/ProviderReportsPage'))
const ProviderReviewsPage = lazy(() => import('./pages/provider/ProviderReviewsPage'))
const ProviderSupportPage = lazy(() => import('./pages/provider/ProviderSupportPage'))
const PendingAppointmentsPage = lazy(() => import('./pages/provider/PendingAppointmentsPage'))
const LoginPage = lazy(() => import('./pages/LoginPage'))
const PhoneVerificationPage = lazy(() => import('./pages/PhoneVerificationPage'))

function App() {
  return (
    <Suspense fallback={<LoadingSpinner />}><Routes>
      {/* Provider Dashboard Routes - Independent Layout */}
      <Route element={
        <ProtectedRoute allowedRoles={['DiagnosticProvider', 'Clinician', 'Provider']}>
          <ProviderSearchProvider>
            <ProviderLayout />
          </ProviderSearchProvider>
        </ProtectedRoute>
      }>
        <Route path="/provider/dashboard" element={<DashboardPage />} />
        <Route path="/provider/pending-appointments" element={<PendingAppointmentsPage />} />
        <Route path="/provider/calendar" element={<ProviderCalendarPage />} />
        <Route path="/provider/service-delivery" element={<ServiceDeliveryPage />} />
        <Route path="/provider/patients" element={<ProviderPatientsPage />} />
        <Route path="/provider/services" element={<ProviderServicesPage />} />
        <Route path="/provider/payments" element={<ProviderPaymentsPage />} />
        <Route path="/provider/reports" element={<ProviderReportsPage />} />
        <Route path="/provider/reviews" element={<ProviderReviewsPage />} />
        <Route path="/provider/support" element={<ProviderSupportPage />} />
        <Route path="/provider/settings" element={<ProviderSettingsPage />} />
      </Route>

      <Route path="/" element={
        <PublicRoute>
          <SignInEntry />
        </PublicRoute>
      } />

      <Route element={<Layout />}>
        {/* Public Onboarding */}
        <Route path="/onboardingPatient" element={
          <PublicRoute>
            <OnboardingPage />
          </PublicRoute>
        } />

        {/* Single Unified Login Route for both Patient and Provider */}
        <Route path="/login" element={
          <PublicRoute>
            <LoginPage />
          </PublicRoute>
        } />
        <Route path="/sign-in" element={
          <PublicRoute>
            <LoginPage expectedRole="patient" />
          </PublicRoute>
        } />
        <Route path="/sign-in/provider" element={
          <PublicRoute>
            <LoginPage expectedRole="provider" />
          </PublicRoute>
        } />
        <Route path="/verify-phone" element={
          <ProtectedRoute>
            <PhoneVerificationPage />
          </ProtectedRoute>
        } />
        <Route path="/signin" element={<Navigate to="/sign-in" replace />} />
        <Route path="/sign-in-patient" element={<Navigate to="/sign-in" replace />} />
        <Route path="/Sign-in-Patient" element={<Navigate to="/sign-in" replace />} />
        <Route path="/providers/signin" element={<Navigate to="/sign-in/provider" replace />} />

        <Route path="/calendar" element={
          <ProtectedRoute>
            <CalendarPage />
          </ProtectedRoute>
        } />
        <Route path="/verify" element={
          <PublicRoute>
            <VerificationPage />
          </PublicRoute>
        } />
        <Route path="/forgot-password" element={
          <PublicRoute>
            <ForgotPasswordPage />
          </PublicRoute>
        } />
        <Route path="/reset-password" element={
          <PublicRoute>
            <ResetPasswordPage />
          </PublicRoute>
        } />
        <Route path="/terms-and-policy" element={
          <PublicRoute>
            <TermsAndPolicyPage />
          </PublicRoute>
        } />
        <Route path="/support" element={
          <ProtectedRoute>
            <PatientLayout>
              <SupportPage />
            </PatientLayout>
          </ProtectedRoute>
        } />

        {/* <Route path="/patientSetup/Myaccount" element={<Myaccount />} /> */}
        <Route path="/search" element={<SearchPage />} />
        <Route path="/search/provider/:id" element={<ProviderPage />} />
        <Route path="/patient/booking/:id" element={<BookingPage />} />
        <Route path="/patient/booking/success" element={<BookingSuccessPage />} />
        <Route path="/patient/booking/request-success" element={<BookingRequestSuccessPage />} />
        <Route path="/payment/callback" element={<PaymentCallback />} />

        {/* Patient pages with PatientLayout */}
        <Route path="/patientSetup/Myaccount" element={
          <ProtectedRoute allowedRoles={['Patient']}>
            <PatientLayout>
              <Myaccount />
            </PatientLayout>
          </ProtectedRoute>
        } />
        <Route path="/patient/my-account" element={
          <ProtectedRoute allowedRoles={['Patient']}>
            <PatientLayout>
              <Myaccount />
            </PatientLayout>
          </ProtectedRoute>
        } />
        <Route path="/account" element={
          <ProtectedRoute allowedRoles={['Patient']}>
            <OnboardingRoute>
              <PatientLayout>
                <AccountDetailsPage />
              </PatientLayout>
            </OnboardingRoute>
          </ProtectedRoute>
        } />
        <Route path="/booking-history" element={
          <ProtectedRoute allowedRoles={['Patient']}>
            <OnboardingRoute>
              <PatientLayout>
                <BookingHistoryPage />
              </PatientLayout>
            </OnboardingRoute>
          </ProtectedRoute>
        } />
        <Route path="/patient/appointments" element={<Navigate to="/booking-history" replace />} />
        <Route path="/favourites" element={
          <ProtectedRoute allowedRoles={['Patient']}>
            <OnboardingRoute>
              <PatientLayout>
                <FavouritesPage />
              </PatientLayout>
            </OnboardingRoute>
          </ProtectedRoute>
        } />
        <Route path="/patient/settings" element={
          <ProtectedRoute allowedRoles={['Patient']}>
            <PatientLayout>
              <SettingsPage />
            </PatientLayout>
          </ProtectedRoute>
        } />

        {/* Provider routes */}
        <Route path="/providers/signup" element={
          <PublicRoute>
            <OnboardingProviderPage />
          </PublicRoute>
        } />
        <Route path="/providers/verify" element={
          <PublicRoute>
            <VerificationProviderPage />
          </PublicRoute>
        } />
        <Route path="/welcome-provider" element={
          <ProtectedRoute allowedRoles={['DiagnosticProvider', 'Clinician', 'Provider']}>
            <WelcomeProviderPage />
          </ProtectedRoute>
        } />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes></Suspense>
  )
}

export default App
