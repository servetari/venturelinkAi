import { describe, it, expect, beforeEach } from 'vitest';
import { Route, Routes } from 'react-router-dom';
import { screen } from '@testing-library/react';
import { ProtectedRoute } from './ProtectedRoute';
import { useAuthStore } from '@/store/auth';
import { renderWithProviders } from '@/test/utils';

beforeEach(() => {
  useAuthStore.getState().clear();
  // Mark hydrated so ProtectedRoute doesn't return null.
  useAuthStore.setState({ isHydrated: true });
});

function App() {
  return (
    <Routes>
      <Route path="/login" element={<div>LoginPage</div>} />
      <Route
        path="/founder/onboarding"
        element={
          <ProtectedRoute allow="STARTUP">
            <div>OnboardingPage</div>
          </ProtectedRoute>
        }
      />
      <Route
        path="/investor/browse"
        element={
          <ProtectedRoute allow="INVESTOR">
            <div>BrowsePage</div>
          </ProtectedRoute>
        }
      />
    </Routes>
  );
}

describe('<ProtectedRoute />', () => {
  it('redirects unauthenticated visitors to /login', () => {
    renderWithProviders(<App />, { route: '/founder/onboarding' });
    expect(screen.getByText('LoginPage')).toBeInTheDocument();
  });

  it('renders children for users with the matching role', () => {
    useAuthStore.getState().setSession({
      user: { id: 'u1', role: 'STARTUP' },
      tokens: { accessToken: 'at', refreshToken: 'rt' },
    });
    renderWithProviders(<App />, { route: '/founder/onboarding' });
    expect(screen.getByText('OnboardingPage')).toBeInTheDocument();
  });

  it('redirects mismatched roles to their own home (not 404)', () => {
    useAuthStore.getState().setSession({
      user: { id: 'u1', role: 'INVESTOR' },
      tokens: { accessToken: 'at', refreshToken: 'rt' },
    });
    renderWithProviders(<App />, { route: '/founder/onboarding' });
    // Investor pushed to /investor/browse instead of seeing the founder page.
    expect(screen.getByText('BrowsePage')).toBeInTheDocument();
  });
});
