import { MemoryRouter } from 'react-router-dom';
import { render } from '@testing-library/react';
import { PipelineRunKind } from '~/types';
import { plrComponentColumn, plrTypeColumn } from '../PipelineRunsColumns';

// A split-key transition run (ADR 0001): legacy and konflux bindings
// disagree on both component and type.
const dualKeyedRun = {
  metadata: {
    name: 'dual-keyed-run',
    namespace: 'test-ns',
    labels: {
      'appstudio.openshift.io/application': 'test-app',
      'appstudio.openshift.io/component': 'legacy-component',
      'pipelines.appstudio.openshift.io/type': 'build',
      'build.konflux-ci.dev/component': 'konflux-component',
      'pipelines.konflux-ci.dev/type': 'test',
    },
  },
} as unknown as PipelineRunKind;

const cellInfo = (meta?: Record<string, unknown>) =>
  ({
    row: { original: dualKeyedRun },
    table: { options: { meta } },
  }) as never;

const typeCellText = (meta?: Record<string, unknown>): string => {
  const fragment = plrTypeColumn.cell?.(cellInfo(meta)) as unknown as {
    props: { children: unknown };
  };
  return String(fragment.props.children);
};

describe('PipelineRunsColumns style-scoped reads', () => {
  it('sorts on the transition read (konflux-preferred) for both columns', () => {
    expect(plrComponentColumn.accessorFn?.(dualKeyedRun)).toBe('konflux-component');
    expect(plrTypeColumn.accessorFn?.(dualKeyedRun)).toBe('test');
  });

  it('renders the legacy bindings for a dual-keyed run without table meta', () => {
    const { getByText, queryByText } = render(
      <MemoryRouter>{plrComponentColumn.cell?.(cellInfo())}</MemoryRouter>,
    );
    expect(getByText('legacy-component')).toBeInTheDocument();
    expect(getByText('legacy-component').closest('a')).toHaveAttribute(
      'href',
      expect.stringContaining('legacy-component'),
    );
    expect(queryByText('konflux-component')).toBeNull();
    expect(typeCellText()).toBe('build');
  });

  it('renders the konflux bindings for a dual-keyed run with konflux table meta', () => {
    const { getByText, queryByText } = render(
      <MemoryRouter>
        {plrComponentColumn.cell?.(cellInfo({ pipelineRunMetadataStyle: 'konflux' }))}
      </MemoryRouter>,
    );
    expect(getByText('konflux-component')).toBeInTheDocument();
    expect(queryByText('legacy-component')).toBeNull();
    expect(typeCellText({ pipelineRunMetadataStyle: 'konflux' })).toBe('test');
  });
});
