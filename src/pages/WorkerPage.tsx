import React from 'react';
import type { ActorHeaders, DemoOverviewResponse } from '../api/demoClient.ts';
import { WorkerPortal } from '../components/WorkerPortal.tsx';

export const WorkerPage: React.FC<{
  data: DemoOverviewResponse;
  actor: ActorHeaders;
  onRefresh: () => void;
}> = (props) => {
  return <WorkerPortal {...props} />;
};
