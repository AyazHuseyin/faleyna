import {appleAuth} from '@invertase/react-native-apple-authentication';
import {GoogleSignin, statusCodes} from '@react-native-google-signin/google-signin';
import {Platform} from 'react-native';
import {providers} from './environment';

let googleConfigured = false;

export function isAppleSignInSupported() {
  return Platform.OS === 'ios' && appleAuth.isSupported;
}

export function isGoogleConfigured() {
  return Boolean(providers.googleWebClientId);
}

export async function requestGoogleIdToken() {
  if (!providers.googleWebClientId) {
    return {ok: false, reason: 'not_configured'};
  }
  if (!googleConfigured) {
    GoogleSignin.configure({
      webClientId: providers.googleWebClientId,
      iosClientId: providers.googleIosClientId || undefined,
    });
    googleConfigured = true;
  }
  try {
    await GoogleSignin.hasPlayServices({showPlayServicesUpdateDialog: true});
    const result = await GoogleSignin.signIn();
    const idToken = result?.data?.idToken || result?.idToken;
    const displayName = result?.data?.user?.name || result?.user?.name || null;
    if (!idToken) {
      return {ok: false, reason: 'missing_token'};
    }
    return {ok: true, provider: 'google', idToken, displayName};
  } catch (e) {
    if (e?.code === statusCodes.SIGN_IN_CANCELLED) {
      return {ok: false, reason: 'cancelled'};
    }
    return {ok: false, reason: 'failed', message: e?.message};
  }
}

export async function requestAppleIdToken() {
  if (!isAppleSignInSupported()) {
    return {ok: false, reason: 'unsupported'};
  }
  try {
    const response = await appleAuth.performRequest({
      requestedOperation: appleAuth.Operation.LOGIN,
      requestedScopes: [appleAuth.Scope.FULL_NAME, appleAuth.Scope.EMAIL],
    });
    if (!response?.identityToken) {
      return {ok: false, reason: 'missing_token'};
    }
    const given = response.fullName?.givenName;
    const family = response.fullName?.familyName;
    const displayName = [given, family].filter(Boolean).join(' ') || null;
    return {ok: true, provider: 'apple', idToken: response.identityToken, displayName};
  } catch (e) {
    if (e?.code === appleAuth.Error.CANCELED) {
      return {ok: false, reason: 'cancelled'};
    }
    return {ok: false, reason: 'failed', message: e?.message};
  }
}
