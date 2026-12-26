import React from 'react';
import type { ActorHeaders, DemoOverviewResponse } from '../api/demoClient.ts';
import { AuditorPortal } from '../components/AuditorPortal.tsx';

export const AuditorPage: React.FC<{
  data: DemoOverviewResponse;
  actor: ActorHeaders;
  onRefresh: () => void;
}> = (props) => {
  return <AuditorPortal {...props} />;
};
