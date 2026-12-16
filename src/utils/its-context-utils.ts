import { Commit } from '~/types';
import { IntegrationTestScenarioKind } from '~/types/coreBuildService';

/**
 * Determines whether an IntegrationTestScenario is applicable to a given
 * commit based on the ITS's configured `spec.contexts` and the commit's
 * event type.
 *
 * The Integration Service omits context-filtered scenarios from a Snapshot's
 * status annotation (`InitStatuses` only creates entries for matching
 * scenarios). When no matching PipelineRun or status entry exists, the UI
 * should show "Skipped" rather than "Pending" if the ITS was filtered out
 * by context, so users understand the test will never run for that event.
 *
 * Context semantics (from the Integration Service):
 * - `application` — run for all events (the default when no contexts are set)
 * - `push` — run for Snapshots created by a push event
 * - `pull_request` — run for Snapshots created by a pull_request event
 * - `group` / `component` / `override` — run for Snapshots of that type
 *   (these are created by push events, not pull requests)
 * - `disabled` — do not run if it is the only context
 */
export const isITSApplicableToCommit = (
  integrationTest: IntegrationTestScenarioKind,
  commit: Commit,
): boolean => {
  const contexts = integrationTest.spec.contexts;

  // No contexts configured = equivalent to 'application' = runs for everything
  if (!contexts || contexts.length === 0) {
    return true;
  }

  const contextNames = contexts.map((c) => c.name);

  // 'application' context = runs for all events
  if (contextNames.includes('application')) {
    return true;
  }

  // 'disabled' as the only context means the test is intentionally disabled
  if (contextNames.length === 1 && contextNames[0] === 'disabled') {
    return false;
  }

  // For pull-request commits: applicable only if 'pull_request' context is set
  if (commit.isPullRequest) {
    return contextNames.includes('pull_request');
  }

  // For push commits: applicable if any push-related context is set
  // (push, group, component, override all apply to push-event Snapshots)
  return (
    contextNames.includes('push') ||
    contextNames.includes('group') ||
    contextNames.includes('component') ||
    contextNames.includes('override')
  );
};
