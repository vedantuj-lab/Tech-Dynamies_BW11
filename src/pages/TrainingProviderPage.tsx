import React from 'react';
import type { ActorHeaders, DemoOverviewResponse } from '../api/demoClient.ts';
import { TrainingProviderPortal } from '../components/TrainingProviderPortal.tsx';

export const TrainingProviderPage: React.FC<{
  data: DemoOverviewResponse;
  actor: ActorHeaders;
  onRefresh: () => void;
}> = (props) => {
  return <TrainingProviderPortal {...props} />;
};
