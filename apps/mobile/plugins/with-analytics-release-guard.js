/* eslint-disable @typescript-eslint/no-require-imports */
const { withAppBuildGradle } = require('expo/config-plugins');
const MARKER = '// Courts Korea analytics release guard';
const GUARD = `
${MARKER}
gradle.taskGraph.whenReady { graph ->
    def bundlesRelease = graph.allTasks.any { it.name.startsWith("createBundle") && it.name.endsWith("ReleaseJsAndAssets") }
    if (bundlesRelease) {
        def profile = System.getenv("EAS_BUILD_PROFILE") ?: ""
        def environment = System.getenv("EXPO_PUBLIC_ANALYTICS_ENV") ?: ""
        def enabled = System.getenv("EXPO_PUBLIC_FIREBASE_ANALYTICS_ENABLED") ?: ""
        def internalPreview = profile == "preview" && environment == "preview" && enabled == "false"
        if (!internalPreview && (environment != "production" || enabled != "true")) {
            throw new GradleException("Courts Korea: production analytics must be enabled. Run npm run android:production from apps/mobile. Preview is permitted only with the EAS preview profile.")
        }
    }
}
`;
module.exports = function withAnalyticsReleaseGuard(config) {
  return withAppBuildGradle(config, (mod) => {
    if (mod.modResults.language !== 'groovy') throw new Error('Analytics guard requires Groovy app/build.gradle');
    if (!mod.modResults.contents.includes(MARKER)) mod.modResults.contents += GUARD;
    return mod;
  });
};
module.exports.guard = GUARD;
