import { runStatus } from '~/consts/pipelinerun';
import { Commit } from '~/types';

export type CommitRow = Commit & {
  status: runStatus;
};
