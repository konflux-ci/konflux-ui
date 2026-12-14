import React from 'react';
import { CommitWorkflowGraph } from '~/components/Commits/CommitDetails/visualization/CommitWorkflowGraph';
import { Commit } from '~/types';
import { useComponentCommitWorkflowData } from './useComponentCommitWorkflowData';

/** Component-scoped commit workflow visualization (new Component model). */
const ComponentCommitVisualization: React.FC<{ commit: Commit; componentName: string }> = ({
  commit,
  componentName,
}) => {
  const [workflowNodes, loaded, errors] = useComponentCommitWorkflowData(componentName, commit);
  return <CommitWorkflowGraph workflowNodes={workflowNodes} loaded={loaded} errors={errors} />;
};
export default ComponentCommitVisualization;
