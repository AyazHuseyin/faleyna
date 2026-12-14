#import <AVFoundation/AVFoundation.h>
#import <UIKit/UIKit.h>
#import <React/RCTComponent.h>
#import <React/RCTViewManager.h>

@interface FaleynaSkyCameraView : UIView
@property (nonatomic, copy) RCTDirectEventBlock onCameraStatus;
@property (nonatomic, strong) AVCaptureSession *session;
@property (nonatomic, strong) AVCaptureVideoPreviewLayer *previewLayer;
@property (nonatomic, strong) dispatch_queue_t sessionQueue;
@property (nonatomic, assign) BOOL started;
@end

@implementation FaleynaSkyCameraView

- (instancetype)initWithFrame:(CGRect)frame {
  self = [super initWithFrame:frame];
  if (self) {
    self.backgroundColor = [UIColor blackColor];
    _sessionQueue = dispatch_queue_create("com.faleyna.skycamera", DISPATCH_QUEUE_SERIAL);
  }
  return self;
}

- (void)didMoveToWindow {
  [super didMoveToWindow];
  if (self.window != nil) {
    [self startCameraIfAuthorized];
  } else {
    [self stopCamera];
  }
}

- (void)layoutSubviews {
  [super layoutSubviews];
  self.previewLayer.frame = self.bounds;
}

- (void)startCameraIfAuthorized {
  if (self.started) return;
  AVAuthorizationStatus status = [AVCaptureDevice authorizationStatusForMediaType:AVMediaTypeVideo];
  if (status != AVAuthorizationStatusAuthorized) {
    return;
  }
  self.started = YES;
  __weak typeof(self) weakSelf = self;
  dispatch_async(self.sessionQueue, ^{
    __strong typeof(weakSelf) strongSelf = weakSelf;
    if (!strongSelf) return;

    AVCaptureDevice *device = [AVCaptureDevice defaultDeviceWithMediaType:AVMediaTypeVideo];
    if (device == nil) {
      [strongSelf reportError];
      return;
    }
    NSError *inputErr = nil;
    AVCaptureDeviceInput *input = [AVCaptureDeviceInput deviceInputWithDevice:device error:&inputErr];
    if (input == nil || inputErr != nil) {
      [strongSelf reportError];
      return;
    }
    AVCaptureSession *session = [[AVCaptureSession alloc] init];
    session.sessionPreset = AVCaptureSessionPresetHigh;
    if (![session canAddInput:input]) {
      [strongSelf reportError];
      return;
    }
    [session addInput:input];
    strongSelf.session = session;

    double fov = device.activeFormat.videoFieldOfView;
    if (!isfinite(fov) || fov < 35.0 || fov > 110.0) {
      fov = 65.0;
    }

    dispatch_async(dispatch_get_main_queue(), ^{
      AVCaptureVideoPreviewLayer *layer = [AVCaptureVideoPreviewLayer layerWithSession:session];
      layer.videoGravity = AVLayerVideoGravityResizeAspectFill;
      layer.frame = strongSelf.bounds;
      [strongSelf.previewLayer removeFromSuperlayer];
      strongSelf.previewLayer = layer;
      [strongSelf.layer insertSublayer:layer atIndex:0];
      if (strongSelf.onCameraStatus != nil) {
        strongSelf.onCameraStatus(@{@"horizontalFieldOfView": @(fov)});
      }
    });

    [session startRunning];
  });
}

- (void)stopCamera {
  self.started = NO;
  AVCaptureSession *session = self.session;
  self.session = nil;
  if (session != nil) {
    dispatch_async(self.sessionQueue, ^{
      if (session.isRunning) {
        [session stopRunning];
      }
    });
  }
}

- (void)reportError {
  self.started = NO;
  dispatch_async(dispatch_get_main_queue(), ^{
    if (self.onCameraStatus != nil) {
      self.onCameraStatus(@{@"error": @(YES)});
    }
  });
}

- (void)dealloc {
  [self stopCamera];
}

@end

@interface SkyCameraViewManager : RCTViewManager
@end

@implementation SkyCameraViewManager

RCT_EXPORT_MODULE(SkyCameraView)

- (UIView *)view {
  return [[FaleynaSkyCameraView alloc] init];
}

RCT_EXPORT_VIEW_PROPERTY(onCameraStatus, RCTDirectEventBlock)

@end
