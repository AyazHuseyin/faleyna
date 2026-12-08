import {Platform} from 'react-native';

export const apiBase = __DEV__
  ? Platform.select({android:'http://10.0.2.2:5080', ios:'http://localhost:5080'})
  : 'https://api.faleyna.com';
export const simulateNoFill = false;

export const providers = {
  revenueCatAndroidKey: 'goog_YEXomWGcMHiRxnQFVrQBOWrkPby',
  revenueCatIosKey: 'appl_GpwSIgLzJAzviVwWJWPIWUhRMbD',
  googleWebClientId: '840865810261-sv09ra3k8fpatftap8r3gv6g0ta39bf8.apps.googleusercontent.com',
  googleIosClientId: '',
  admobInterstitialUnitId: Platform.select({android: 'ca-app-pub-9439925710580612/4100726566', ios: ''}),
  admobRewardedUnitId: Platform.select({android: 'ca-app-pub-9439925710580612/4787122277', ios: ''}),
};
