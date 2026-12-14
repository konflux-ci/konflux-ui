/** Route `lazy` loader that keeps the activity tab, and the commits list it renders, out of the main bundle. */
export const lazyActivityTabV2 = async () => {
  const { ActivityTabV2 } = await import(
    './ActivityTabV2' /* webpackChunkName: "component-activity" */
  );
  return { Component: ActivityTabV2 };
};
