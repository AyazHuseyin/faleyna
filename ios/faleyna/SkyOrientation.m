#import <AVFoundation/AVFoundation.h>
#import <CoreLocation/CoreLocation.h>
#import <CoreMotion/CoreMotion.h>
#import <Foundation/Foundation.h>
#import <React/RCTBridgeModule.h>
#import <React/RCTEventEmitter.h>

@interface SkyOrientation : RCTEventEmitter <RCTBridgeModule, CLLocationManagerDelegate>
@property (nonatomic, strong) CMMotionManager *motionManager;
@property (nonatomic, strong) CLLocationManager *locationManager;
@property (nonatomic, strong) NSOperationQueue *motionQueue;
@property (nonatomic, assign) BOOL hasListeners;
@property (nonatomic, assign) BOOL listening;
@property (nonatomic, copy) RCTPromiseResolveBlock pendingLocationResolve;
@property (nonatomic, copy) RCTPromiseResolveBlock pendingPermissionResolve;
@property (nonatomic, assign) double lastDeclination;
@end

@implementation SkyOrientation

RCT_EXPORT_MODULE(SkyOrientation)

+ (BOOL)requiresMainQueueSetup {
  return YES;
}

- (instancetype)init {
  self = [super init];
  if (self) {
    _motionManager = [[CMMotionManager alloc] init];
    _motionQueue = [[NSOperationQueue alloc] init];
    _motionQueue.maxConcurrentOperationCount = 1;
    _lastDeclination = 0.0;
  }
  return self;
}

- (NSArray<NSString *> *)supportedEvents {
  return @[@"skyOrientation"];
}

- (void)startObserving {
  self.hasListeners = YES;
}

- (void)stopObserving {
  self.hasListeners = NO;
}

- (void)ensureLocationManager {
  if (self.locationManager == nil) {
    self.locationManager = [[CLLocationManager alloc] init];
    self.locationManager.delegate = self;
    self.locationManager.desiredAccuracy = kCLLocationAccuracyHundredMeters;
  }
}

- (BOOL)isLocationAuthorized {
  CLAuthorizationStatus status;
  if (@available(iOS 14.0, *)) {
    [self ensureLocationManager];
    status = self.locationManager.authorizationStatus;
  } else {
    status = [CLLocationManager authorizationStatus];
  }
  return status == kCLAuthorizationStatusAuthorizedWhenInUse ||
         status == kCLAuthorizationStatusAuthorizedAlways;
}

- (BOOL)isLocationDenied {
  CLAuthorizationStatus status;
  if (@available(iOS 14.0, *)) {
    [self ensureLocationManager];
    status = self.locationManager.authorizationStatus;
  } else {
    status = [CLLocationManager authorizationStatus];
  }
  return status == kCLAuthorizationStatusDenied ||
         status == kCLAuthorizationStatusRestricted;
}

RCT_EXPORT_METHOD(start:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject) {
  if (!self.motionManager.isDeviceMotionAvailable) {
    resolve(@(NO));
    return;
  }
  CMAttitudeReferenceFrame frame = CMAttitudeReferenceFrameXMagneticNorthZVertical;
  if (([CMMotionManager availableAttitudeReferenceFrames] & frame) == 0) {
    frame = CMAttitudeReferenceFrameXArbitraryCorrectedZVertical;
  }
  if (!self.listening) {
    self.listening = YES;
    self.motionManager.deviceMotionUpdateInterval = 0.08;
    __weak typeof(self) weakSelf = self;
    [self.motionManager startDeviceMotionUpdatesUsingReferenceFrame:frame
                                                            toQueue:self.motionQueue
                                                        withHandler:^(CMDeviceMotion * _Nullable motion, NSError * _Nullable error) {
      __strong typeof(weakSelf) strongSelf = weakSelf;
      if (!strongSelf || !strongSelf.listening || !strongSelf.hasListeners || motion == nil) return;
      CMRotationMatrix r = motion.attitude.rotationMatrix;
      // Remap iOS X=North, Y=West, Z=Up into Android X=East, Y=North, Z=Up (row-major 3x3).
      NSArray<NSNumber *> *matrix = @[
        @(-r.m21), @(-r.m22), @(-r.m23),
        @(r.m11),  @(r.m12),  @(r.m13),
        @(r.m31),  @(r.m32),  @(r.m33),
      ];
      int accuracy = 3;
      if (@available(iOS 11.0, *)) {
        CMMagneticFieldCalibrationAccuracy cal = motion.magneticField.accuracy;
        if (cal == CMMagneticFieldCalibrationAccuracyUncalibrated) accuracy = 0;
        else if (cal == CMMagneticFieldCalibrationAccuracyLow) accuracy = 1;
        else if (cal == CMMagneticFieldCalibrationAccuracyMedium) accuracy = 2;
        else accuracy = 3;
      }
      [strongSelf sendEventWithName:@"skyOrientation" body:@{
        @"matrix": matrix,
        @"accuracy": @(accuracy),
      }];
    }];
  }
  resolve(@(YES));
}

RCT_EXPORT_METHOD(stop) {
  self.listening = NO;
  [self.motionManager stopDeviceMotionUpdates];
  dispatch_async(dispatch_get_main_queue(), ^{
    [self.locationManager stopUpdatingHeading];
  });
}

RCT_EXPORT_METHOD(checkPermissions:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject) {
  dispatch_async(dispatch_get_main_queue(), ^{
    BOOL locOk = [self isLocationAuthorized];
    BOOL locDenied = [self isLocationDenied];
    AVAuthorizationStatus camStatus = [AVCaptureDevice authorizationStatusForMediaType:AVMediaTypeVideo];
    BOOL camOk = (camStatus == AVAuthorizationStatusAuthorized);
    BOOL camDenied = (camStatus == AVAuthorizationStatusDenied || camStatus == AVAuthorizationStatusRestricted);
    resolve(@{
      @"location": @(locOk),
      @"camera": @(camOk),
      @"blocked": @(locDenied || camDenied),
    });
  });
}

RCT_EXPORT_METHOD(requestPermissions:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject) {
  dispatch_async(dispatch_get_main_queue(), ^{
    [self ensureLocationManager];
    void (^checkCameraThenFinish)(BOOL) = ^(BOOL locGranted) {
      AVAuthorizationStatus camStatus = [AVCaptureDevice authorizationStatusForMediaType:AVMediaTypeVideo];
      if (camStatus == AVAuthorizationStatusNotDetermined) {
        [AVCaptureDevice requestAccessForMediaType:AVMediaTypeVideo completionHandler:^(BOOL camGranted) {
          resolve(@{
            @"location": @(locGranted),
            @"camera": @(camGranted),
            @"blocked": @(!locGranted || !camGranted),
          });
        }];
      } else {
        BOOL camGranted = (camStatus == AVAuthorizationStatusAuthorized);
        BOOL blocked = [self isLocationDenied] || camStatus == AVAuthorizationStatusDenied || camStatus == AVAuthorizationStatusRestricted;
        resolve(@{
          @"location": @(locGranted),
          @"camera": @(camGranted),
          @"blocked": @(blocked),
        });
      }
    };

    CLAuthorizationStatus status;
    if (@available(iOS 14.0, *)) {
      status = self.locationManager.authorizationStatus;
    } else {
      status = [CLLocationManager authorizationStatus];
    }

    if (status == kCLAuthorizationStatusNotDetermined) {
      self.pendingPermissionResolve = ^(id result) {
        checkCameraThenFinish([result boolValue]);
      };
      [self.locationManager requestWhenInUseAuthorization];
    } else {
      checkCameraThenFinish([self isLocationAuthorized]);
    }
  });
}

RCT_EXPORT_METHOD(currentLocation:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject) {
  dispatch_async(dispatch_get_main_queue(), ^{
    [self ensureLocationManager];
    if (![self isLocationAuthorized]) {
      resolve([NSNull null]);
      return;
    }
    if ([CLLocationManager headingAvailable]) {
      [self.locationManager startUpdatingHeading];
    }
    CLLocation *recent = self.locationManager.location;
    if (recent != nil && fabs([recent.timestamp timeIntervalSinceNow]) < 120.0) {
      resolve(@{
        @"latitude": @(recent.coordinate.latitude),
        @"longitude": @(recent.coordinate.longitude),
        @"declination": @(self.lastDeclination),
      });
      return;
    }
    self.pendingLocationResolve = resolve;
    [self.locationManager requestLocation];
    __weak typeof(self) weakSelf = self;
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(12 * NSEC_PER_SEC)), dispatch_get_main_queue(), ^{
      __strong typeof(weakSelf) strongSelf = weakSelf;
      if (strongSelf && strongSelf.pendingLocationResolve != nil) {
        RCTPromiseResolveBlock cb = strongSelf.pendingLocationResolve;
        strongSelf.pendingLocationResolve = nil;
        cb([NSNull null]);
      }
    });
  });
}

- (void)locationManagerDidChangeAuthorization:(CLLocationManager *)manager {
  if (self.pendingPermissionResolve != nil) {
    CLAuthorizationStatus status = kCLAuthorizationStatusNotDetermined;
    if (@available(iOS 14.0, *)) {
      status = manager.authorizationStatus;
    } else {
      status = [CLLocationManager authorizationStatus];
    }
    if (status != kCLAuthorizationStatusNotDetermined) {
      RCTPromiseResolveBlock cb = self.pendingPermissionResolve;
      self.pendingPermissionResolve = nil;
      cb(@([self isLocationAuthorized]));
    }
  }
}

- (void)locationManager:(CLLocationManager *)manager didUpdateHeading:(CLHeading *)newHeading {
  if (newHeading.trueHeading >= 0 && newHeading.magneticHeading >= 0) {
    double diff = newHeading.trueHeading - newHeading.magneticHeading;
    if (diff > 180.0) diff -= 360.0;
    if (diff < -180.0) diff += 360.0;
    self.lastDeclination = diff;
  }
}

- (void)locationManager:(CLLocationManager *)manager didUpdateLocations:(NSArray<CLLocation *> *)locations {
  CLLocation *loc = locations.lastObject;
  if (self.pendingLocationResolve != nil) {
    RCTPromiseResolveBlock cb = self.pendingLocationResolve;
    self.pendingLocationResolve = nil;
    if (loc != nil) {
      cb(@{
        @"latitude": @(loc.coordinate.latitude),
        @"longitude": @(loc.coordinate.longitude),
        @"declination": @(self.lastDeclination),
      });
    } else {
      cb([NSNull null]);
    }
  }
}

- (void)locationManager:(CLLocationManager *)manager didFailWithError:(NSError *)error {
  if (self.pendingLocationResolve != nil) {
    RCTPromiseResolveBlock cb = self.pendingLocationResolve;
    self.pendingLocationResolve = nil;
    cb([NSNull null]);
  }
}

- (void)invalidate {
  [self stop];
  [super invalidate];
}

@end
