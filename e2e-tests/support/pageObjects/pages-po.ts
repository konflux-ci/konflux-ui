import { logViewerPO } from './logViewer-po';

export const applicationsPagePO = {
  filterInput: '[aria-label="name filter"]',
  appStatus: '[data-test="details__status"]',
  formGroup: 'div[class="pf-v6-c-form__group"]',
  secretKey: 'input[label="Key"]',
  secretValue: 'textarea[id="value"]',
};

export const overviewTabPO = {
  clickTab: '[data-test="app-details__tabItem overview"]',
  goToComponents: '[data-test="go-to-components-tab"]',
  addComponent: '[data-test="add-component"] > a',
};

export const activityTabPO = {
  clickTab: '[data-test="app-details__tabItem activity"]',
};

export const componentsTabPO = {
  clickTab: '[data-test="app-details__tabItem components"]',
  addComponent: '[data-test="add-component-button"]',
  componentListItem: (param: string) => `[data-test="${param}-component-list-item"]`,
};

export const latestCommitsTabPO = {
  clickTab: '[data-test="activity__tabItem latest-commits"]',
};

export const compActivityCommitsTabPO = {
  clickTab: '[data-test="comp__activity__tabItem commits"]',
};

export const compActivityPipelinerunsTabPO = {
  clickTab: '[data-test="comp__activity__tabItem pipelineruns"]',
};

export const pipelinerunsTabPO = {
  clickTab: '[data-test="activity__tabItem pipelineruns"]',

  statusPO: '[data-test="pipelinerun-details status"]',

  clickTaskRunsTab: '[data-test="details__tabItem taskruns"]',
  taskRunStatus: '[data-test="taskrun-status"]',

  downloadAllTaskLogsButton: 'Download all task logs',
  relatedPipelinePopup: 'div[class="pf-v6-c-popover__content"]',
  relatedPipelineCloseBtn: 'button[aria-label="Close"]',

  node: (nodeId) => `g[data-id="${nodeId}"]`,
  logText: logViewerPO.logText,
  logViewerSearchInput: logViewerPO.searchInput,
  drawerPanel: 'div[class*="drawer__panel-main"]',
  drawerClose: 'div[class="pf-v6-c-drawer__close"]',
  listGroup: 'div[class$="list__group"]',
  PF6TableRow: '[data-ouia-component-type="PF6/TableRow"]',

  ecResultSummary: 'div[data-test="result-summary"]',
  ecSecurityRulesTableRow: 'tr[data-ouia-component-type="PF6/TableRow"]:not([hidden])',

  pipelineRunsListTable: 'Pipeline run List',
  ariaLabelPipelineRunsListTable: '[aria-label="Pipeline run List"]',
  pipelineRunRow: (runNamePrefix: string) =>
    `[aria-label="Pipeline run List"] [data-test^="${runNamePrefix}"]`,
  vulnerabilityColumn: '[data-test="vulnerabilities"]',
  vulnerabilityScanStatus: '[data-test*="scan-status"]',
};

export const integrationTestsTabPO = {
  clickTab: '[data-test="app-details__tabItem integrationtests"]',
  filterInputField: '[data-test="name-input-filter"]',
  saveChangesButton: '[data-test="submit-button"]',
};

export const actionsDropdown = {
  dropdown: '[data-test="details__actions"]',
  itemAddComponent: '[data-test="add-component"]',
  itemAddEnvironment: '[data-test="add-environment"]',
  itemAddIntegrationTest: '[data-test="add-integration-tests"]',
  itemDeleteApplication: '[data-test="delete-application"]',
  itemLearningResources: '[data-test="learning-resources"]',
};

export const createBuildStepPO = {
  mergePRButton: '[data-test="merge-button"]',
  next: 'button[type=submit]',
};

export const addIntegrationTestStepPO = {
  displayNameInput: '[data-test="display-name-input"]',
  optionalreleaseCheckbox: '[data-test="optional-release-checkbox"]',
  accessValidationMsg: 'div[class="pf-v6-c-form__helper-text"]',
};

export const environmentsPagePO = {
  kubconfigTextArea: 'textarea[id="text-file-kubeconfig"]',
  kubeconfigValidationMsg: 'div[class="pf-v6-c-form__helper-text"]',
  envCard: '[data-ouia-component-type="PF6/Card"]',
  label: 'div[class*="list__group"]',
  kebabButton: 'button[data-test="kebab-button"]',
  envDropdownDeleteBtn: 'li[data-test="Delete"]',
  envDeleteBtn: 'button[data-test="delete-resource"]',
  envCardConnectionLabel: 'div[class="pf-v6-c-card__title"] span[class="pf-v6-c-label__content"]',
};

export const getAppStartedPagePO = {
  createAppButton: 'a[class="pf-v6-c-button pf-m-primary"]',
};

export const getNamespacesPagePo = {
  goToNamespacesLink: '[data-test="view-my-applications"]',
};

export const goToApplicationsPagePo = (namespace: string) => ({
  goToApplicationsPagePo: `tr:has(td[data-test="app-row-test-id"]:contains("${namespace}")) a[title="Go to this namespace"]`,
});

export const componentDetailsPO = {
  buildImage: '[data-test="build-container-image-test"] input',
  route: '[data-test="environment-cell"] > div > a',
};

export const namespacesPagePO = {
  filterNamespaceInput: '[aria-label="name filter"]',
  title: 'h1:contains("Namespaces")',
};

export const issuesPagePO = {
  page: '[data-test="details"]',
  pageDescription: 'Summary of issues in your Konflux content at any given point in time',
  overviewTab: '[data-test="app-details__tabItem overview"]',
  issuesTab: '[data-test="app-details__tabItem issues"]',
  serviceUnavailableState: '[data-test="service-unavailable-state"]',
  serviceUnavailableTitle: 'Service unavailable',
  ecpPolicyWarningsCard: '[data-test="issues-policy-exception-card"]',
  latestIssuesCardTitle: 'Latest issues',
  issuesBySeverityCardTitle: 'Issues by severity',
  issuesByStatusCardTitle: 'Issues by status',
  conformaPolicyResultsCard: '[data-test="conforma-violations-card"]',
  issuesList: '[data-test="issues-list"]',
  issuesEmptyState: '.app-empty-state',
  issuesListToolbar: '[data-test="issues-list-toolbar"]',
  issueNameFilter: '[aria-label="issue name filter"]',
  statusFilterMenu: '[aria-label="Status filter menu"]',
  noIssuesFoundTitle: 'No issues found',
  filteredIssuesEmptyState: '[data-test="issues-list-view__all-filtered"]',
  issueRow: '[data-test="issues-list-item"]',
  resolvedIssueRow: 'tr:contains("Resolved")',
  rowKebabButton: '[data-test="kebab-button"]',
  resolveAction: '[data-test="Resolve"] button',
  clearAllFiltersButton: 'button:contains("Clear all filters")',
};

export const secretsPagePO = {
  page: 'main',
  pageDescription: 'Manage your secrets and their related configurations',
  secretsTab: '[aria-label="Secret List"], [data-test="secrets-empty-state"]',
  addSecretButtonLabel: 'Add secret',
  nameFilter: '[aria-label="Type to filter"]',
  keyInput: `[data-test="key-0"]`,
  valueInput: '#value',
  submitButton: '[data-test="submit-button"]',
  listNameInput: '[name="nameInput"]',
  secretRow: (secretName: string) => `[data-test="${secretName}"]`,
  rowKebabButton: (secretName: string) => `[data-test="${secretName}"] [data-test="kebab-button"]`,
  editButton: '[data-test="Edit"]',
  showValuesButton: 'Show values',
  keyInputByValue: (value: string) => `[value="${value}"]`,
  cancelButton: '[data-test="cancel-button"]',
  deleteButton: '[data-test="Delete"]',
  deleteConfirmInput: '[name="resourceName"]',
  deleteResourceButton: '[data-test="delete-resource"]',
};
