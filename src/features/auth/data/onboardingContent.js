export const OWNER_BASE = '/merchant/setup'
export const ownerSteps = [
  { path: `${OWNER_BASE}/plan`, labelKey: 'auth.onboarding.steps.plan' },
  { path: `${OWNER_BASE}/channels`, labelKey: 'auth.onboarding.steps.channels' },
  { path: `${OWNER_BASE}/import`, labelKey: 'auth.onboarding.steps.import' },
  { path: `${OWNER_BASE}/welcome`, labelKey: 'auth.onboarding.steps.welcome' },
]

export const marketplaces = [
  { key: 'shopee', name: 'Shopee', descriptionKey: 'auth.onboarding.marketplaces.shopee' },
  { key: 'tiktok', name: 'TikTok Shop', descriptionKey: 'auth.onboarding.marketplaces.tiktok' },
]

export const importStates = {
  NOT_STARTED: { labelKey: 'auth.onboarding.importStates.NOT_STARTED.label', descriptionKey: 'auth.onboarding.importStates.NOT_STARTED.description' },
  IN_PROGRESS: { labelKey: 'auth.onboarding.importStates.IN_PROGRESS.label', descriptionKey: 'auth.onboarding.importStates.IN_PROGRESS.description' },
  COMPLETED: { labelKey: 'auth.onboarding.importStates.COMPLETED.label', descriptionKey: 'auth.onboarding.importStates.COMPLETED.description' },
  PARTIAL: { labelKey: 'auth.onboarding.importStates.PARTIAL.label', descriptionKey: 'auth.onboarding.importStates.PARTIAL.description' },
  FAILED: { labelKey: 'auth.onboarding.importStates.FAILED.label', descriptionKey: 'auth.onboarding.importStates.FAILED.description' },
}
