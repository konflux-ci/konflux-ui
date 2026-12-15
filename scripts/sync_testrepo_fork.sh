#!/bin/bash
set -euo pipefail
# Sync the hac-test/testrepo E2E template fork with upstream konflux-ci/testrepo.
#
# Requires GH_TOKEN with write access to hac-test/testrepo (merge-upstream API).

FORK_OWNER="${TESTREPO_FORK_OWNER:-hac-test}"
FORK_REPO="${TESTREPO_FORK_NAME:-testrepo}"
BRANCH="${TESTREPO_SYNC_BRANCH:-main}"

if [ -z "${GH_TOKEN:-}" ]; then
  echo "Error: Required environment variable GH_TOKEN is not set"
  exit 1
fi

fork="${FORK_OWNER}/${FORK_REPO}"
echo "Syncing ${fork} with upstream (branch: ${BRANCH}) via merge-upstream..."

if ! response=$(gh api -X POST "repos/${fork}/merge-upstream" -f "branch=${BRANCH}"); then
  echo "Error: merge-upstream request failed for ${fork}"
  exit 1
fi

echo "${response}" | jq .

merge_type=$(echo "${response}" | jq -r '.merge_type // empty')
base_branch=$(echo "${response}" | jq -r '.base_branch // empty')

if [ -n "${merge_type}" ]; then
  echo "Synced ${fork}: merge_type=${merge_type}, base_branch=${base_branch}"
elif [ -n "${base_branch}" ]; then
  echo "${fork} is already up to date with upstream (base_branch=${base_branch})"
else
  echo "Error: Unexpected merge-upstream response for ${fork}"
  exit 1
fi