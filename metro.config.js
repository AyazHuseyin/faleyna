const { getDefaultConfig, mergeConfig } = require('@react-native/metro-config');

const defaultConfig = getDefaultConfig(__dirname);
const { assetExts, sourceExts } = defaultConfig.resolver;

const config = {
  resolver: {
    assetExts: Array.from(new Set([...assetExts, 'webp'])),
    sourceExts: sourceExts.filter((ext) => ext !== 'webp'),
    blockList: [
      /[\\/]android[\\/](?:app[\\/])?(?:build|\.cxx|\.gradle)[\\/].*/,
      /[\\/]ios[\\/](?:build|Pods)[\\/].*/,
      /[\\/]backend[\\/](?:bin|obj)[\\/].*/,
      /[\\/]\.artifacts[\\/].*/,
    ],
  },
};

module.exports = mergeConfig(defaultConfig, config);
