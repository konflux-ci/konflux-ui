import React from 'react';
import { Spinner } from '@patternfly/react-core';
import { ModelKind, Node } from '@patternfly/react-topology';
import { scrollNodeIntoView } from '~/components/PipelineRun/PipelineRunDetailsView/visualization/utils/pipelinerun-graph-utils';
import {
  layoutFactory,
  PipelineLayout,
  VisualizationFactory,
} from '~/components/topology/factories';
import GraphErrorState from '~/components/topology/factories/GraphErrorState';
import CommitDetailsSidePanel from '../CommitDetailsSidePanel';
import { CommitWorkflowNodeModel } from './commit-visualization-types';
import { getTopologyNodesEdges } from './commit-visualization-utils';
import { commitComponentFactory } from './CommitComponentFactory';

import './CommitVisualization.scss';

/** Shared topology rendering for the commit workflow graph (both contexts). */
export const CommitWorkflowGraph: React.FC<{
  workflowNodes: CommitWorkflowNodeModel[];
  loaded: boolean;
  errors: unknown[];
}> = ({ workflowNodes, loaded, errors }) => {
  const nodeRef = React.useRef<HTMLDivElement>();
  const { nodes, edges } = getTopologyNodesEdges(workflowNodes);

  const model = React.useMemo(
    () => ({
      graph: {
        x: 50,
        y: 15,
        id: 'commit-overview-graph',
        type: ModelKind.graph,
        layout: PipelineLayout.COMMIT_VISUALIZATION,
      },
      nodes,
      edges,
    }),
    [edges, nodes],
  );

  const scrollIntoView = React.useCallback(
    (node: Node) => {
      if (nodeRef.current) {
        scrollNodeIntoView(node, nodeRef.current);
      }
    },
    [nodeRef],
  );

  if (!model || !loaded) {
    return (
      <div className="pf-v6-u-m-lg">
        <Spinner />
      </div>
    );
  }
  if (loaded && errors?.length > 0) {
    return <GraphErrorState errors={errors} fullHeight />;
  }
  return (
    <div ref={nodeRef} className="commit-graph" data-test="commit-graph">
      <VisualizationFactory
        componentFactory={commitComponentFactory}
        layoutFactory={layoutFactory}
        model={model}
      >
        <CommitDetailsSidePanel scrollIntoView={scrollIntoView} />
      </VisualizationFactory>
    </div>
  );
};
