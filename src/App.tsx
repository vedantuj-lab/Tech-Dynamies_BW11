import React, { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { authClient } from './api/authClient.ts';
import { demoApi } from './api/demoClient.ts';
import { AuthProvider, useAuth } from './auth/AuthContext.tsx';
import { ProtectedRoute } from './auth/ProtectedRoute.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { PublicSite } from './components/PublicSite.tsx';
import { AccessControlPage } from './pages/AccessControlPage.tsx';
import { AdminDashboardPage } from './pages/AdminDashboardPage.tsx';
import { ApiDocsPage } from './pages/ApiDocsPage.tsx';
import { AuditorPage } from './pages/AuditorPage.tsx';
import { AuthPage } from './pages/AuthPage.tsx';
import { OrganizationDashboardPage } from './pages/OrganizationDashboardPage.tsx';
import { OrganizationPage } from './pages/OrganizationPage.tsx';
import { PortalLayout } from './pages/PortalLayout.tsx';
import { ProviderDashboardPage } from './pages/ProviderDashboardPage.tsx';
import { TrainingProviderPage } from './pages/TrainingProviderPage.tsx';
import { WorkerDashboardPage } from './pages/WorkerDashboardPage.tsx';
import { WorkerPage } from './pages/WorkerPage.tsx';
import { auth, logOut, signInWithGoogle, testConnection } from './lib/firebase.ts';
import {
  ensureProdUserProfile,
  listMyGrievances,
  listMyOrganizations,
  registerProdOrganization,
  submitProdGrievance,
  type ProdGrievance,
  type ProdOrganization,
  type ProdUserProfile,
} from './lib/firestoreWorkspace.ts';
import type { OrganizationCategory } from './shared/types.ts';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

function NiyamsetuRouterShell() {
  const navigate = useNavigate();
  const { isAuthenticated, user, applySessionResponse, signOutSession } = useAuth();
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [prodProfile, setProdProfile] = useState<ProdUserProfile | null>(null);
  const [prodOrgs, setProdOrgs] = useState<ProdOrganization[]>([]);
  const [prodGrievances, setProdGrievances] = useState<ProdGrievance[]>([]);

  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, async (u) => {
      setFirebaseUser(u);
      if (u && u.emailVerified) {
        try {
          const prof = await ensureProdUserProfile(u);
          setProdProfile(prof);
          const [orgs, grvs] = await Promise.all([
            listMyOrganizations(u.uid),
            listMyGrievances(u.uid),
          ]);
          setProdOrgs(orgs);
          setProdGrievances(grvs);
          if (!isAuthenticated) {
            const idToken = await u.getIdToken();
            const sessionRes = await authClient.firebaseExchange(idToken);
            await applySessionResponse(sessionRes);
          }
        } catch (err) {
          console.error('Failed to load production Firestore profile:', err);
        }
      } else {
        setProdProfile(null);
        setProdOrgs([]);
        setProdGrievances([]);
      }
    });
    return unsub;
  }, [isAuthenticated, applySessionResponse]);

  const overviewQuery = useQuery({
    queryKey: ['demo-overview', user?.id, user?.role, user?.orgId],
    queryFn: demoApi.getOverview,
    enabled: isAuthenticated && Boolean(user),
  });

  const actorContext = {
    role: user?.role ?? 'worker',
    orgId: user?.orgId ?? 'org-sub-01',
  };

  const handleEnterPortal = (portal: 'organization' | 'worker' | 'training_provider' | 'auditor') => {
    const routeMap = {
      organization: '/organization/dashboard',
      worker: '/worker/dashboard',
      training_provider: '/provider/dashboard',
      auditor: '/admin/dashboard',
    };
    if (!isAuthenticated) {
      navigate('/auth', { state: { from: routeMap[portal] } });
      return;
    }
    navigate(routeMap[portal]);
  };

  const handleRegisterOrgDemo = async (payload: {
    name: string;
    category: OrganizationCategory;
    gstinOrCin: string;
    state: string;
  }) => {
    if (!isAuthenticated) {
      navigate('/auth', { state: { from: '/organization/dashboard' } });
      throw new Error('Please sign in or register an account before submitting organization onboarding.');
    }
    await demoApi.registerOrg(payload, actorContext);
    await overviewQuery.refetch();
  };

  const handleRegisterOrgProd = async (payload: {
    name: string;
    category: OrganizationCategory;
    gstinOrCin: string;
    state: string;
  }) => {
    if (firebaseUser) {
      await registerProdOrganization({ uid: firebaseUser.uid, ...payload });
      const orgs = await listMyOrganizations(firebaseUser.uid);
      setProdOrgs(orgs);
      return;
    }
    if (isAuthenticated) {
      await demoApi.registerOrg(payload, actorContext);
      await overviewQuery.refetch();
      return;
    }
    throw new Error('Must be signed in.');
  };

  const handleSubmitProdGrievance = async (summary: string) => {
    if (!firebaseUser) return;
    const targetOrg = prodOrgs[0]?.orgId ?? 'org_general';
    await submitProdGrievance({
      uid: firebaseUser.uid,
      orgId: targetOrg,
      type: 'correction_request',
      summary,
    });
    const grvs = await listMyGrievances(firebaseUser.uid);
    setProdGrievances(grvs);
  };

  const handleSignOutAll = async () => {
    await signOutSession();
    if (firebaseUser) {
      await logOut();
    }
  };

  const wrapWithPortal = (element: React.ReactNode, skipOverviewGate = false) => (
    <PortalLayout
      onResetSandbox={() => demoApi.resetSandbox().then(() => overviewQuery.refetch())}
    >
      {!skipOverviewGate && overviewQuery.isLoading && (
        <div className="glass-panel border border-slate-800 rounded-2xl p-12 text-center text-xs text-slate-400">
          Loading NIYAMSETU cryptographic & governance state...
        </div>
      )}
      {!skipOverviewGate && overviewQuery.isError && (
        <div className="bg-rose-950/60 border border-rose-500/40 rounded-2xl p-6 text-xs text-rose-200">
          Failed to load backend governance API: {(overviewQuery.error as Error).message}
        </div>
      )}
      {(skipOverviewGate || overviewQuery.data) && element}
    </PortalLayout>
  );

  return (
    <Routes>
      <Route
        path="/"
        element={
          <PublicSite
            isAuthenticated={isAuthenticated || Boolean(firebaseUser)}
            userEmail={user?.email ?? firebaseUser?.email}
            onGoogleSignIn={() => signInWithGoogle().then(() => undefined)}
            onEnterDemoPortal={handleEnterPortal}
            onEnterProductionWorkspace={() =>
              isAuthenticated
                ? navigate('/organization/dashboard')
                : navigate('/auth', { state: { from: '/organization/dashboard' } })
            }
            onRegisterOrgDemo={handleRegisterOrgDemo}
            onRegisterOrgProd={handleRegisterOrgProd}
          />
        }
      />
      <Route path="/auth" element={<AuthPage />} />

      {/* 4 Dedicated Persona Dashboard Routes */}
      <Route
        path="/admin/dashboard"
        element={
          <ProtectedRoute>
            {wrapWithPortal(
              overviewQuery.data ? (
                <AdminDashboardPage
                  data={overviewQuery.data}
                  actor={actorContext}
                  onRefresh={() => overviewQuery.refetch()}
                />
              ) : null
            )}
          </ProtectedRoute>
        }
      />

      <Route
        path="/organization/dashboard"
        element={
          <ProtectedRoute requiredPortal="organization">
            {wrapWithPortal(
              overviewQuery.data ? (
                <OrganizationDashboardPage
                  data={overviewQuery.data}
                  actor={actorContext}
                  onRefresh={() => overviewQuery.refetch()}
                />
              ) : null
            )}
          </ProtectedRoute>
        }
      />

      <Route
        path="/provider/dashboard"
        element={
          <ProtectedRoute requiredPortal="training_provider">
            {wrapWithPortal(
              overviewQuery.data ? (
                <ProviderDashboardPage
                  data={overviewQuery.data}
                  actor={actorContext}
                  onRefresh={() => overviewQuery.refetch()}
                />
              ) : null
            )}
          </ProtectedRoute>
        }
      />

      <Route
        path="/worker/dashboard"
        element={
          <ProtectedRoute requiredPortal="worker">
            {wrapWithPortal(
              overviewQuery.data ? (
                <WorkerDashboardPage
                  data={overviewQuery.data}
                  actor={actorContext}
                  onRefresh={() => overviewQuery.refetch()}
                />
              ) : null
            )}
          </ProtectedRoute>
        }
      />

      {/* Backward Compatibility Aliased Portal Routes */}
      <Route
        path="/portal/organization"
        element={
          <ProtectedRoute requiredPortal="organization">
            {wrapWithPortal(
              overviewQuery.data ? (
                <OrganizationPage
                  data={overviewQuery.data}
                  actor={actorContext}
                  onRefresh={() => overviewQuery.refetch()}
                  prodState={{
                    isAuthenticated: Boolean(firebaseUser),
                    userProfile: prodProfile,
                    prodOrgs,
                    prodGrievances,
                    onSubmitProdGrievance: handleSubmitProdGrievance,
                    onGoogleSignIn: () => signInWithGoogle().then(() => undefined),
                    onSignOut: handleSignOutAll,
                  }}
                />
              ) : null
            )}
          </ProtectedRoute>
        }
      />
      <Route
        path="/portal/worker"
        element={
          <ProtectedRoute requiredPortal="worker">
            {wrapWithPortal(
              overviewQuery.data ? (
                <WorkerPage
                  data={overviewQuery.data}
                  actor={actorContext}
                  onRefresh={() => overviewQuery.refetch()}
                />
              ) : null
            )}
          </ProtectedRoute>
        }
      />
      <Route
        path="/portal/training-provider"
        element={
          <ProtectedRoute requiredPortal="training_provider">
            {wrapWithPortal(
              overviewQuery.data ? (
                <TrainingProviderPage
                  data={overviewQuery.data}
                  actor={actorContext}
                  onRefresh={() => overviewQuery.refetch()}
                />
              ) : null
            )}
          </ProtectedRoute>
        }
      />
      <Route
        path="/portal/auditor"
        element={
          <ProtectedRoute requiredPortal="auditor">
            {wrapWithPortal(
              overviewQuery.data ? (
                <AuditorPage
                  data={overviewQuery.data}
                  actor={actorContext}
                  onRefresh={() => overviewQuery.refetch()}
                />
              ) : null
            )}
          </ProtectedRoute>
        }
      />
      <Route
        path="/portal/access-control"
        element={
          <ProtectedRoute>
            {wrapWithPortal(<AccessControlPage />, true)}
          </ProtectedRoute>
        }
      />
      <Route
        path="/api-docs"
        element={
          <ProtectedRoute>
            {wrapWithPortal(<ApiDocsPage />, true)}
          </ProtectedRoute>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <BrowserRouter>
            <NiyamsetuRouterShell />
          </BrowserRouter>
        </AuthProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
