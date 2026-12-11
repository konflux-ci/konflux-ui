import React from 'react';
import { Commit } from '../../../../types';
import { CommitWorkflowGraph } from './CommitWorkflowGraph';
import { useCommitWorkflowData } from './useCommitWorkflowData';

/** Legacy application-scoped commit workflow visualization. */
const CommitVisualization: React.FC<{ commit: Commit }> = ({ commit }) => {
  const [workflowNodes, loaded, errors] = useCommitWorkflowData(commit);
  return <CommitWorkflowGraph workflowNodes={workflowNodes} loaded={loaded} errors={errors} />;
};
export default CommitVisualization;
