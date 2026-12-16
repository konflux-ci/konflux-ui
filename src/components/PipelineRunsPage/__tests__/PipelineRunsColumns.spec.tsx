import { MemoryRouter } from 'react-router-dom';
import { render } from '@testing-library/react';
import { PipelineRunKind } from '~/types';
import {
  konfluxPlrComponentColumn,
  konfluxPlrTypeColumn,
  plrComponentColumn,
  plrTypeColumn,
} from '../PipelineRunsColumns';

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

const cellInfo = (column: typeof plrComponentColumn) =>
  ({
    row: { original: dualKeyedRun },
    getValue: () => column.accessorFn?.(dualKeyedRun),
  }) as never;

const typeCellText = (column: typeof plrTypeColumn): string => {
  const fragment = column.cell?.(cellInfo(column)) as unknown as {
    props: { children: unknown };
  };
  return String(fragment.props.children);
};

describe('PipelineRunsColumns style-scoped reads', () => {
  it('sorts on the legacy bindings', () => {
    expect(plrComponentColumn.accessorFn?.(dualKeyedRun)).toBe('legacy-component');
    expect(plrTypeColumn.accessorFn?.(dualKeyedRun)).toBe('build');
  });

  it('sorts on the konflux bindings via the twins', () => {
    expect(konfluxPlrComponentColumn.accessorFn?.(dualKeyedRun)).toBe('konflux-component');
    expect(konfluxPlrTypeColumn.accessorFn?.(dualKeyedRun)).toBe('test');
  });

  it('renders the legacy bindings for a dual-keyed run', () => {
    const { getByText, queryByText } = render(
      <MemoryRouter>{plrComponentColumn.cell?.(cellInfo(plrComponentColumn))}</MemoryRouter>,
    );
    expect(getByText('legacy-component')).toBeInTheDocument();
    expect(getByText('legacy-component').closest('a')).toHaveAttribute(
      'href',
      expect.stringContaining('legacy-component'),
    );
    expect(queryByText('konflux-component')).toBeNull();
    expect(typeCellText(plrTypeColumn)).toBe('build');
  });

  it('renders the konflux bindings for a dual-keyed run via the twins', () => {
    const { getByText, queryByText } = render(
      <MemoryRouter>
        {konfluxPlrComponentColumn.cell?.(cellInfo(konfluxPlrComponentColumn))}
      </MemoryRouter>,
    );
    expect(getByText('konflux-component')).toBeInTheDocument();
    // the konflux twin links to the V2 component route — no applicationName
    expect(getByText('konflux-component').closest('a')).toHaveAttribute(
      'href',
      '/ns/test-ns/components/konflux-component',
    );
    expect(queryByText('legacy-component')).toBeNull();
    expect(typeCellText(konfluxPlrTypeColumn)).toBe('test');
  });
});
