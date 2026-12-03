type IdentityTargets = {
  setGoogleUserId: (userId: string | null) => void;
  getPostHogUserId: () => unknown;
  identifyPostHog: (userId: string) => void;
  resetPostHog: () => void;
};

/** No personal profile fields are sent. Each analytics SDK can fail independently. */
export function createAnalyticsIdentitySync(targets: IdentityTargets) {
  let googleUserId: string | null | undefined;

  return (userId: string | null) => {
    if (googleUserId !== userId) {
      try {
        targets.setGoogleUserId(userId);
        googleUserId = userId;
      } catch { /* Retry on the next auth event; authentication must keep working. */ }
    }

    try {
      const previousUserId = targets.getPostHogUserId();
      if (previousUserId === userId) return;
      // A persisted account must be cleared before logout or a direct account switch.
      // Otherwise identify could merge two different members into the same person.
      if (previousUserId) targets.resetPostHog();
      if (userId) targets.identifyPostHog(userId);
    } catch { /* Analytics must never interrupt authentication. */ }
  };
}
