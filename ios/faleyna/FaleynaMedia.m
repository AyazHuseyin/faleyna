#import <Foundation/Foundation.h>
#import <PhotosUI/PhotosUI.h>
#import <UIKit/UIKit.h>
#import <React/RCTBridgeModule.h>
#import <React/RCTUtils.h>

@interface FaleynaMedia : NSObject <RCTBridgeModule, PHPickerViewControllerDelegate, UIAdaptivePresentationControllerDelegate>
@property (nonatomic, copy) RCTPromiseResolveBlock pendingResolve;
@property (nonatomic, copy) RCTPromiseRejectBlock pendingReject;
@end

@implementation FaleynaMedia

RCT_EXPORT_MODULE(FaleynaMedia)

+ (BOOL)requiresMainQueueSetup {
  return YES;
}

- (UIImage *)scaleDownImage:(UIImage *)image maxDimension:(CGFloat)maxDim {
  CGSize size = image.size;
  CGFloat longest = MAX(size.width, size.height);
  if (longest <= maxDim || longest <= 0) {
    return image;
  }
  CGFloat scale = maxDim / longest;
  CGSize target = CGSizeMake(MAX(1.0, floor(size.width * scale)), MAX(1.0, floor(size.height * scale)));
  UIGraphicsImageRendererFormat *format = [UIGraphicsImageRendererFormat defaultFormat];
  format.scale = 1.0;
  UIGraphicsImageRenderer *renderer = [[UIGraphicsImageRenderer alloc] initWithSize:target format:format];
  return [renderer imageWithActions:^(UIGraphicsImageRendererContext * _Nonnull context) {
    [image drawInRect:CGRectMake(0, 0, target.width, target.height)];
  }];
}

RCT_EXPORT_METHOD(pickJpeg:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject) {
  dispatch_async(dispatch_get_main_queue(), ^{
    if (self.pendingResolve != nil) {
      reject(@"PICKER_BUSY", @"Fotoğraf seçici zaten açık.", nil);
      return;
    }
    UIViewController *presenter = RCTPresentedViewController();
    if (presenter == nil) {
      reject(@"NO_ACTIVITY", @"Aktif ekran bulunamadı.", nil);
      return;
    }
    self.pendingResolve = resolve;
    self.pendingReject = reject;

    PHPickerConfiguration *config = [[PHPickerConfiguration alloc] init];
    config.filter = [PHPickerFilter imagesFilter];
    config.selectionLimit = 1;

    PHPickerViewController *picker = [[PHPickerViewController alloc] initWithConfiguration:config];
    picker.delegate = self;
    picker.presentationController.delegate = self;
    [presenter presentViewController:picker animated:YES completion:nil];
  });
}

- (void)presentationControllerDidDismiss:(UIPresentationController *)presentationController {
  RCTPromiseRejectBlock reject = self.pendingReject;
  self.pendingResolve = nil;
  self.pendingReject = nil;
  if (reject != nil) {
    reject(@"PICK_CANCELLED", @"Fotoğraf seçimi iptal edildi.", nil);
  }
}

- (void)picker:(PHPickerViewController *)picker didFinishPicking:(NSArray<PHPickerResult *> *)results {
  [picker dismissViewControllerAnimated:YES completion:nil];
  RCTPromiseResolveBlock resolve = self.pendingResolve;
  RCTPromiseRejectBlock reject = self.pendingReject;
  self.pendingResolve = nil;
  self.pendingReject = nil;

  if (results.count == 0) {
    if (reject != nil) reject(@"PICK_CANCELLED", @"Fotoğraf seçimi iptal edildi.", nil);
    return;
  }

  NSItemProvider *provider = results.firstObject.itemProvider;
  if (![provider canLoadObjectOfClass:[UIImage class]]) {
    if (reject != nil) reject(@"INVALID_IMAGE", @"Seçilen dosya geçerli bir görsel değil.", nil);
    return;
  }

  [provider loadObjectOfClass:[UIImage class] completionHandler:^(__kindof id<NSItemProviderReading> _Nullable object, NSError * _Nullable error) {
    if (error != nil || ![object isKindOfClass:[UIImage class]]) {
      if (reject != nil) reject(@"DECODE_FAILED", @"Fotoğraf açılamadı.", error);
      return;
    }
    UIImage *resized = [self scaleDownImage:(UIImage *)object maxDimension:1600.0];
    NSData *jpegData = UIImageJPEGRepresentation(resized, 0.85);
    if (jpegData.length > 2000000) {
      jpegData = UIImageJPEGRepresentation(resized, 0.70);
    }
    if (jpegData == nil || jpegData.length == 0) {
      if (reject != nil) reject(@"ENCODE_FAILED", @"JPEG dönüştürme başarısız.", nil);
      return;
    }

    NSString *fileName = [NSString stringWithFormat:@"%@.jpg", [NSUUID UUID].UUIDString];
    NSString *path = [NSTemporaryDirectory() stringByAppendingPathComponent:fileName];
    NSError *writeErr = nil;
    if (![jpegData writeToFile:path options:NSDataWritingAtomic error:&writeErr]) {
      if (reject != nil) reject(@"WRITE_FAILED", @"Geçici fotoğraf yazılamadı.", writeErr);
      return;
    }

    if (resolve != nil) {
      resolve(@{
        @"uri": [NSURL fileURLWithPath:path].absoluteString,
        @"fileName": fileName,
        @"type": @"image/jpeg",
        @"size": @(jpegData.length),
      });
    }
  }];
}

@end
