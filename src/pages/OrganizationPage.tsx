import React from 'react';
import type { ActorHeaders, DemoOverviewResponse } from '../api/demoClient.ts';
import { OrganizationPortal } from '../components/OrganizationPortal.tsx';
import type { ProdGrievance, ProdOrganization, ProdUserProfile } from '../lib/firestoreWorkspace.ts';

interface OrganizationPageProps {
  data: DemoOverviewResponse;
  actor: ActorHeaders;
  onRefresh: () => void;
  prodState: {
    isAuthenticated: boolean;
    userProfile: ProdUserProfile | null;
    prodOrgs: ProdOrganization[];
    prodGrievances: ProdGrievance[];
    onSubmitProdGrievance: (summary: string) => Promise<void>;
    onGoogleSignIn: () => Promise<void>;
    onSignOut: () => Promise<void>;
  };
}

export const OrganizationPage: React.FC<OrganizationPageProps> = (props) => {
  return <OrganizationPortal {...props} />;
};
