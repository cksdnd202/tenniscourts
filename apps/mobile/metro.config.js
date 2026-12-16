const fs = require('node:fs');
const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');
const config = getDefaultConfig(__dirname);
const workspaceRoot = path.resolve(__dirname, '../..');
// Shared reminder dates are used by both Next and native. Include real dependency
// paths so an isolated Git worktree can reuse the installed dependencies.
const dependencyRoots = [path.join(__dirname, 'node_modules'), path.join(workspaceRoot, 'node_modules')]
  .filter((directory) => fs.existsSync(directory)).map((directory) => fs.realpathSync(directory));
config.watchFolders = [...new Set([...(config.watchFolders || []), workspaceRoot, ...dependencyRoots])];
module.exports = config;
