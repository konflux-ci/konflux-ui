import { hacAPIEndpoints } from '../../../utils/APIEndpoints';
import { APIHelper } from '../../../utils/APIHelper';
import { LogViewerHelper } from '../../../utils/LogViewerHelper';
import { UIhelper } from '../../../utils/UIhelper';
import { pipelinerunsTabPO } from '../../pageObjects/pages-po';

type taskRunDetailsRow = {
  name: string | RegExp;
  task: string;
  status: string;
};

type ecSecurityRulesRow = {
  rule: string | RegExp;
  status: string | RegExp;
  message: string | RegExp;
};

// Pipelineruns List view page
export class PipelinerunsTabPage {
  static clickOnRunningPipelinerun(pipelinerun: string) {
    UIhelper.clickRowCellInTable('Pipeline run List', 'Running', `${pipelinerun}-`);
  }

  static verifyRelatedPipelines(pipelineName: string) {
    cy.contains(pipelinerunsTabPO.relatedPipelinePopup, 'Related pipelines').within(() => {
      cy.contains(pipelineName).scrollIntoView().should('be.visible');
      cy.get(pipelinerunsTabPO.relatedPipelineCloseBtn).click().should('not.exist');
    });
  }

  static getPipelineRunNameByLabel(
    applicationName: string,
    label: string,
    annotations?: { key: string; value: string },
    retries = 4,
  ) {
    return APIHelper.requestHACAPI({
      url: hacAPIEndpoints.pipelinerunsFilter(applicationName, label),
    })
      .its('body.items')
      .then((items) => {
        if (items.length < 1 && retries > 0) {
          cy.wait(5000);
          return PipelinerunsTabPage.getPipelineRunNameByLabel(
            applicationName,
            label,
            annotations,
            retries--,
          );
        }
        if (!annotations) {
          return items[0].metadata.name;
        }
        for (const i in items) {
          if (items[i].metadata.annotations[annotations.key] === annotations.value) {
            return items[i].metadata.name;
          }
        }
      });
  }

  static verifyECSecurityRulesResultSummary(summary: RegExp) {
    cy.contains(pipelinerunsTabPO.ecResultSummary, summary).should('be.visible');
  }

  static verifyECSecurityRules(UniqueTextInRow: string | RegExp, rowValues: ecSecurityRulesRow) {
    cy.contains(pipelinerunsTabPO.ecSecurityRulesTableRow, UniqueTextInRow).within(() => {
      cy.contains(rowValues.rule).scrollIntoView().should('be.visible');
      cy.contains(rowValues.status).scrollIntoView().should('be.visible');
      cy.contains(rowValues.message).scrollIntoView().should('be.visible');
    });
  }

  static verifyVulnerabilityColumn() {
    cy.get(pipelinerunsTabPO.ariaLabelPipelineRunsListTable).within(() => {
      cy.contains('th', 'Fixable vulnerabilities').should('be.visible');
    });
  }

  static verifyVulnerabilityCellVisibility(componentName: string) {
    UIhelper.getTableRow(pipelinerunsTabPO.pipelineRunsListTable, componentName).within(() => {
      cy.get(pipelinerunsTabPO.vulnerabilityColumn).should('be.visible');
    });
  }

  static verifyVulnerabilityIndicators(componentName: string, expectedPattern: RegExp) {
    UIhelper.getTableRow(pipelinerunsTabPO.pipelineRunsListTable, componentName).within(() => {
      cy.get(pipelinerunsTabPO.vulnerabilityColumn)
        .should('be.visible')
        .invoke('text')
        .should('match', expectedPattern);
    });
  }

  static verifyVulnerabilityScanDetails(componentName: string) {
    UIhelper.getTableRow(pipelinerunsTabPO.pipelineRunsListTable, componentName).within(() => {
      cy.get(pipelinerunsTabPO.vulnerabilityScanStatus).should('have.length.at.least', 1);
    });
  }
}

// Pipelineruns Details view page
export class DetailsTab {
  static goToDetailsTab() {
    UIhelper.clickTab('Details');
  }

  // Maximum consecutive Pending checks before failing fast.
  // A PipelineRun stuck in Pending with no progressing TaskRuns (e.g.,
  // FailedMount due to a missing secret) will never recover on its own.
  static readonly MAX_CONSECUTIVE_PENDING = 5;

  // Polls the pipeline run status until it's no longer "Pending" or "Running".
  // If the status doesn't change after repeated checks, reloads the page and
  // retries, since the UI may not update without a refresh. Uses recursion
  // instead of a loop because Cypress commands are asynchronous and don't
  // support try/catch for flow control.
  //
  // When LOCAL_CLUSTER is true (podman-based CI with --timeout=3600),
  // defaults are capped so the total wait budget stays well below the
  // 1-hour container timeout, ensuring Cypress shuts down normally and
  // produces junit XML and screenshots instead of a silent exit 255.
  static waitUntilStatusIsNotRunning(
    timeoutDuration?: number,
    interval: number = 60000, // 60 seconds
    retries?: number,
  ) {
    const isLocalCluster = Cypress.expose('LOCAL_CLUSTER') === true;

    // Apply local-cluster-safe defaults when running under podman.
    // 10 min timeout × 3 total rounds (1 initial + 2 retries) = ~30 min,
    // leaving ~30 min margin before podman's 1-hour kill.
    const resolvedTimeout = timeoutDuration ?? (isLocalCluster ? 600000 : 1800000);
    const resolvedRetries = retries ?? (isLocalCluster ? 2 : 7);

    if (resolvedRetries < 0) {
      assert.fail('Pipelinerun is still running after maximum retries');
    }

    const maxAttempts = Math.max(1, Math.floor(resolvedTimeout / interval));

    const checkStatus = (attempt: number, consecutivePending: number) => {
      cy.get(pipelinerunsTabPO.statusPO)
        .scrollIntoView()
        .invoke('text')
        .then((statusText) => {
          if (!statusText.includes('Pending') && !statusText.includes('Running')) {
            return;
          }

          // Detect stuck Pending — a pipeline that never starts any
          // TaskRun will stay Pending indefinitely. Fail fast with a
          // clear message so the test produces artifacts.
          const isPending = statusText.includes('Pending') && !statusText.includes('Running');
          const newConsecutivePending = isPending ? consecutivePending + 1 : 0;

          if (newConsecutivePending >= DetailsTab.MAX_CONSECUTIVE_PENDING) {
            assert.fail(
              `PipelineRun appears stuck in Pending state ` +
                `(${newConsecutivePending} consecutive checks over ` +
                `${(newConsecutivePending * interval) / 1000}s). ` +
                `This usually means a required resource (secret, PVC, etc.) is missing ` +
                `and the run will never progress.`,
            );
          }

          if (attempt >= maxAttempts) {
            cy.log(
              `Status is "${statusText}". Reloading page (${resolvedRetries - 1} ${resolvedRetries - 1 === 1 ? 'retry' : 'retries'} remaining).`,
            );
            cy.reload();
            this.waitUntilStatusIsNotRunning(resolvedTimeout, interval, resolvedRetries - 1);
            return;
          }
          cy.wait(interval);
          checkStatus(attempt + 1, newConsecutivePending);
        });
    };

    checkStatus(0, 0);
  }

  static clickOnNode(nodeId: string) {
    cy.get(pipelinerunsTabPO.node(nodeId)).click();
  }

  static checkNodeDrawerPanelResult(section: string, value: string) {
    cy.contains(pipelinerunsTabPO.PF6TableRow, section)
      .contains(value)
      .scrollIntoView()
      .should('be.visible');
  }

  static checkVulScanOnClairDrawer(vulnerabilities: RegExp) {
    cy.get(pipelinerunsTabPO.drawerPanel)
      .contains(pipelinerunsTabPO.listGroup, 'Fixable vulnerabilities scan')
      .contains(vulnerabilities)
      .scrollIntoView()
      .should('be.visible');
  }

  static checkVulScanOnPipelinerunDetails(vulnerabilities: RegExp) {
    cy.contains(pipelinerunsTabPO.listGroup, 'Fixable vulnerabilities scan')
      .contains(vulnerabilities)
      .scrollIntoView()
      .should('be.visible');
  }

  static clickOnVulScanViewLogs() {
    cy.contains(pipelinerunsTabPO.listGroup, 'Fixable vulnerabilities scan')
      .contains('View logs')
      .click();
  }

  static clickOnDrawerPanelLogsTab() {
    cy.get(pipelinerunsTabPO.drawerPanel).contains('button', 'Logs').click();
  }

  static verifyLogs(logText: string | RegExp) {
    LogViewerHelper.revealLogText(logText, { assertInitiallyFolded: true });
  }

  static closeDrawerPanel() {
    cy.get(pipelinerunsTabPO.drawerClose).click().should('not.exist');
  }

  static downloadSBOMAndCheckUsingCosign() {
    cy.contains(pipelinerunsTabPO.listGroup, 'Download SBOM')
      .find('input')
      .invoke('val')
      .then((value) => {
        cy.exec(`${value}`).then((obj) => {
          expect(obj.exitCode).to.equal(0);
          expect(JSON.parse(obj.stdout).components.length).to.greaterThan(0);
        });
      });
  }

  static waitForPLRAndDownloadAllLogs(
    timeoutDuration: number = 1800000, // 30 minutes
    allTaskLogs = true,
    expectedStatus = 'Succeeded',
  ) {
    DetailsTab.waitUntilStatusIsNotRunning(timeoutDuration);
    LogsTab.downloadAllTaskLogs(allTaskLogs);
    UIhelper.verifyLabelAndValue('Status', expectedStatus);
  }
}

export class TaskRunsTab {
  static goToTaskrunsTab() {
    UIhelper.clickTab('Task runs');
  }

  static getAdvancedTaskNamesList(pipelineName: string): taskRunDetailsRow[] {
    return [
      { name: `${pipelineName}-init`, task: 'init', status: 'Succeeded' },
      { name: `${pipelineName}-clone-repository`, task: 'clone-repository', status: 'Succeeded' },
      { name: `${pipelineName}-build-container`, task: 'build-container', status: 'Succeeded' },
      {
        name: `${pipelineName}-sast-snyk-check`,
        task: 'sast-snyk-check',
        status: 'Succeeded|Test Failures',
      },
      {
        name: `${pipelineName}-deprecated-base-image-check`,
        task: 'deprecated-base-image-check',
        status: 'Succeeded',
      },
      { name: `${pipelineName}-clair-scan`, task: 'clair-scan', status: 'Succeeded|Test Failures' }, // Adding Test Warnings as some packages might have medium vulnerabilities sometimes
      {
        name: `${pipelineName}-clamav-scan`,
        task: 'clamav-scan',
        status: 'Succeeded|Test Failures',
      },
      { name: `${pipelineName}-show-sbom`, task: 'show-sbom', status: 'Succeeded' },
      { name: `${pipelineName}-show-summary`, task: 'show-summary', status: 'Succeeded' },
    ];
  }
  static getbasicTaskNamesList(pipelineName: string): taskRunDetailsRow[] {
    return [
      { name: `${pipelineName}-init`, task: 'init', status: 'Succeeded' },
      { name: `${pipelineName}-clone-repository`, task: 'clone-repository', status: 'Succeeded' },
      { name: `${pipelineName}-build-container`, task: 'build-container', status: 'Succeeded' },
      { name: `${pipelineName}-push-dockerfile`, task: 'push-dockerfile', status: 'Succeeded' },
    ];
  }

  static assertTaskAndTaskRunStatus(taskNames: taskRunDetailsRow[]) {
    taskNames.forEach((taskNameRow) => {
      UIhelper.verifyRowInTable('TaskRun List', taskNameRow.task, [
        new RegExp(`${taskNameRow.status}`),
      ]);
    });
  }
}

export class LogsTab {
  static goToLogsTab() {
    UIhelper.clickTab('Logs');
  }

  static downloadAllTaskLogs(allTaskLogs = true) {
    LogsTab.goToLogsTab();
    // Open the download dropdown menu first
    cy.get('button[aria-label="Download logs"]').click();
    if (allTaskLogs) {
      cy.contains('[role="menuitem"]', pipelinerunsTabPO.downloadAllTaskLogsButton)
        .should('be.visible')
        .click();
    } else {
      cy.contains('[role="menuitem"]', /^Download$/)
        .should('be.visible')
        .click();
    }
    DetailsTab.goToDetailsTab();
  }
}
