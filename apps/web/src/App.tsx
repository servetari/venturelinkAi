import { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';

import { ErrorBoundary } from '@/routes/shared/ErrorBoundary';
import { ToastProvider, Spinner } from '@/components/ui';
import { ProtectedRoute } from '@/routes/ProtectedRoute';

// Eager auth (small + critical path)
import Login from '@/routes/auth/Login';
import Register from '@/routes/auth/Register';
import RootRedirect from '@/routes/RootRedirect';
import NotFound from '@/routes/shared/NotFound';

// Lazy founder routes
const FounderLayout = lazy(() => import('@/routes/founder/FounderLayout'));
const FounderOnboarding = lazy(() => import('@/routes/founder/Onboarding'));
const FounderChat = lazy(() => import('@/routes/founder/Chat'));
const FounderLibrary = lazy(() => import('@/routes/founder/Library'));
const FounderProfile = lazy(() => import('@/routes/founder/Profile'));
const FounderAnalytics = lazy(() => import('@/routes/founder/Analytics'));

// Lazy investor routes
const InvestorLayout = lazy(() => import('@/routes/investor/InvestorLayout'));
const InvestorBrowse = lazy(() => import('@/routes/investor/Browse'));
const InvestorWidget = lazy(() => import('@/routes/investor/Widget'));

// Lazy shared DM routes (founder + investor)
const DMList = lazy(() => import('@/routes/dm/ThreadList'));
const DMThread = lazy(() => import('@/routes/dm/ThreadView'));

// Public embeddable widget intake form
const WidgetIntake = lazy(() => import('@/routes/WidgetIntake'));

function LazyFallback() {
  return (
    <div className="min-h-screen grid place-items-center">
      <Spinner size={20} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <BrowserRouter>
          <Suspense fallback={<LazyFallback />}>
            <Routes>
              <Route path="/" element={<RootRedirect />} />

              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />

              {/* Public embeddable widget intake (no auth) */}
              <Route path="/w/:keyId" element={<WidgetIntake />} />

              {/* STARTUP */}
              <Route
                path="/founder"
                element={
                  <ProtectedRoute allow="STARTUP">
                    <FounderLayout />
                  </ProtectedRoute>
                }
              >
                <Route index element={<Navigate to="onboarding" replace />} />
                <Route path="onboarding" element={<FounderOnboarding />} />
                <Route path="chat" element={<FounderChat />} />
                <Route path="chat/:sessionId" element={<FounderChat />} />
                <Route path="library" element={<FounderLibrary />} />
                <Route path="dm" element={<DMList role="founder" />} />
                <Route path="dm/:threadId" element={<DMThread role="founder" />} />
                <Route path="profile" element={<FounderProfile />} />
                <Route path="profile/:id" element={<FounderProfile />} />
                <Route path="analytics" element={<FounderAnalytics />} />
              </Route>

              {/* INVESTOR */}
              <Route
                path="/investor"
                element={
                  <ProtectedRoute allow="INVESTOR">
                    <InvestorLayout />
                  </ProtectedRoute>
                }
              >
                <Route index element={<Navigate to="browse" replace />} />
                <Route path="browse" element={<InvestorBrowse />} />
                <Route path="widget" element={<InvestorWidget />} />
                <Route path="dm" element={<DMList role="investor" />} />
                <Route path="dm/:threadId" element={<DMThread role="investor" />} />
              </Route>

              <Route path="/admin" element={<Navigate to="/" replace />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </ToastProvider>
    </ErrorBoundary>
  );
}
