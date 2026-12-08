#import <Foundation/Foundation.h>
#import <UIKit/UIKit.h>
#import <UserNotifications/UserNotifications.h>
#import <React/RCTBridgeModule.h>

@interface FaleynaDevice : NSObject <RCTBridgeModule>
@end

@implementation FaleynaDevice

RCT_EXPORT_MODULE(FaleynaDevice)

+ (BOOL)requiresMainQueueSetup {
  return NO;
}

- (NSString *)stableDeviceId {
  NSUserDefaults *defaults = [NSUserDefaults standardUserDefaults];
  NSString *existing = [defaults stringForKey:@"faleyna.device.id"];
  if (existing.length > 0) {
    return existing;
  }
  NSString *created = [NSUUID UUID].UUIDString.lowercaseString;
  [defaults setObject:created forKey:@"faleyna.device.id"];
  return created;
}

RCT_EXPORT_METHOD(getDeviceInfo:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject) {
  NSString *pushToken = [[NSUserDefaults standardUserDefaults] stringForKey:@"faleyna.apns.token"];
  NSString *bundleVersion = [[NSBundle mainBundle] objectForInfoDictionaryKey:@"CFBundleVersion"] ?: @"1";
  NSString *shortVersion = [[NSBundle mainBundle] objectForInfoDictionaryKey:@"CFBundleShortVersionString"] ?: @"2.0.0";
  resolve(@{
    @"deviceId": [self stableDeviceId],
    @"platform": @"ios",
    @"osVersion": [[UIDevice currentDevice] systemVersion] ?: @"15",
    @"pushToken": pushToken ?: [NSNull null],
    @"appVersionCode": @([bundleVersion integerValue]),
    @"appVersionName": shortVersion,
  });
}

RCT_EXPORT_METHOD(getNotificationStatus:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject) {
  [[UNUserNotificationCenter currentNotificationCenter] getNotificationSettingsWithCompletionHandler:^(UNNotificationSettings *settings) {
    BOOL granted = settings.authorizationStatus == UNAuthorizationStatusAuthorized ||
                   settings.authorizationStatus == UNAuthorizationStatusProvisional;
    resolve(granted ? @"granted" : @"denied");
  }];
}

RCT_EXPORT_METHOD(requestNotificationPermission:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject) {
  UNAuthorizationOptions options = UNAuthorizationOptionAlert | UNAuthorizationOptionSound | UNAuthorizationOptionBadge;
  [[UNUserNotificationCenter currentNotificationCenter] requestAuthorizationWithOptions:options completionHandler:^(BOOL granted, NSError *error) {
    if (granted) {
      dispatch_async(dispatch_get_main_queue(), ^{
        [[UIApplication sharedApplication] registerForRemoteNotifications];
      });
    }
    resolve(granted ? @"granted" : @"denied");
  }];
}

RCT_EXPORT_METHOD(notifyReadingReady:(NSString *)readingId
                  title:(NSString *)title
                  body:(NSString *)body
                  resolver:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject) {
  UNMutableNotificationContent *content = [[UNMutableNotificationContent alloc] init];
  content.title = title ?: @"Faleyna";
  content.body = body ?: @"Yorumun hazır.";
  content.sound = [UNNotificationSound defaultSound];
  if (readingId.length > 0) {
    content.userInfo = @{@"readingId": readingId};
  }
  UNTimeIntervalNotificationTrigger *trigger = [UNTimeIntervalNotificationTrigger triggerWithTimeInterval:1.0 repeats:NO];
  NSString *identifier = readingId.length > 0 ? readingId : [NSUUID UUID].UUIDString;
  UNNotificationRequest *request = [UNNotificationRequest requestWithIdentifier:identifier content:content trigger:trigger];
  [[UNUserNotificationCenter currentNotificationCenter] addNotificationRequest:request withCompletionHandler:^(NSError *error) {
    resolve(@(error == nil));
  }];
}

@end
