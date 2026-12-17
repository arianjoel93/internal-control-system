// Reuse recent data and poll only while the application is visible.
// Mutation invalidation and the manual refresh button still update immediately.
export const shippingPollingOptions = {
  staleTime: 2 * 60 * 1000,
  refetchInterval: 2 * 60 * 1000,
  refetchIntervalInBackground: false,
  refetchOnWindowFocus: true,
} as const;
