const {getDefaultConfig, mergeConfig} = require('@react-native/metro-config');

const config = {
  resolver: {
    blockList: [
      /[\\/]android[\\/](?:app[\\/])?(?:build|\.cxx|\.gradle)[\\/].*/,
      /[\\/]ios[\\/](?:build|Pods)[\\/].*/,
      /[\\/]backend[\\/](?:bin|obj)[\\/].*/,
      /[\\/]\.artifacts[\\/].*/,
    ],
  },
};

module.exports = mergeConfig(getDefaultConfig(__dirname), config);
