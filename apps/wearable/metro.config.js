// Expo's default Metro config already understands npm workspaces (monorepo).
const { getDefaultConfig } = require('expo/metro-config');

module.exports = getDefaultConfig(__dirname);
