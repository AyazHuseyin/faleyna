#import <AVFoundation/AVFoundation.h>
#import <Foundation/Foundation.h>
#import <Photos/Photos.h>
#import <PhotosUI/PhotosUI.h>
#import <UIKit/UIKit.h>
#import <React/RCTBridgeModule.h>
#import <React/RCTUtils.h>

@interface FaleynaMedia : NSObject <RCTBridgeModule, PHPickerViewControllerDelegate, UIImagePickerControllerDelegate, UINavigationControllerDelegate, UIAdaptivePresentationControllerDelegate>
@property (nonatomic, copy) RCTPromiseResolveBlock pendingResolve;
@property (nonatomic, copy) RCTPromiseRejectBlock pendingReject;
@end

@implementation FaleynaMedia

RCT_EXPORT_MODULE(FaleynaMedia)

+ (BOOL)requiresMainQueueSetup {
  return YES;
}

- (UIImage *)normalizedImage:(UIImage *)image {
  if (image.imageOrientation == UIImageOrientationUp) {
    return image;
  }
  UIGraphicsImageRendererFormat *format = [UIGraphicsImageRendererFormat defaultFormat];
  format.scale = 1.0;
  UIGraphicsImageRenderer *renderer = [[UIGraphicsImageRenderer alloc] initWithSize:image.size format:format];
  return [renderer imageWithActions:^(UIGraphicsImageRendererContext * _Nonnull context) {
    [image drawInRect:CGRectMake(0, 0, image.size.width, image.size.height)];
  }];
}

- (UIImage *)scaleDownImage:(UIImage *)image maxDimension:(CGFloat)maxDim {
  UIImage *normalized = [self normalizedImage:image];
  CGSize size = normalized.size;
  CGFloat longest = MAX(size.width, size.height);
  if (longest <= maxDim || longest <= 0) {
    return normalized;
  }
  CGFloat scale = maxDim / longest;
  CGSize target = CGSizeMake(MAX(1.0, floor(size.width * scale)), MAX(1.0, floor(size.height * scale)));
  UIGraphicsImageRendererFormat *format = [UIGraphicsImageRendererFormat defaultFormat];
  format.scale = 1.0;
  UIGraphicsImageRenderer *renderer = [[UIGraphicsImageRenderer alloc] initWithSize:target format:format];
  return [renderer imageWithActions:^(UIGraphicsImageRendererContext * _Nonnull context) {
    [normalized drawInRect:CGRectMake(0, 0, target.width, target.height)];
  }];
}

- (void)finishWithImage:(UIImage *)image resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject {
  UIImage *resized = [self scaleDownImage:image maxDimension:1280.0];
  NSData *jpegData = UIImageJPEGRepresentation(resized, 0.88);
  if (jpegData.length > 2000000) {
    jpegData = UIImageJPEGRepresentation(resized, 0.78);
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

RCT_EXPORT_METHOD(captureJpeg:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject) {
  dispatch_async(dispatch_get_main_queue(), ^{
    if (![UIImagePickerController isSourceTypeAvailable:UIImagePickerControllerSourceTypeCamera]) {
      reject(@"CAMERA_UNAVAILABLE", @"Bu cihazda kamera kullanılamıyor.", nil);
      return;
    }
    if (self.pendingResolve != nil) {
      reject(@"PICKER_BUSY", @"Kamera veya seçici zaten açık.", nil);
      return;
    }

    AVAuthorizationStatus status = [AVCaptureDevice authorizationStatusForMediaType:AVMediaTypeVideo];
    if (status == AVAuthorizationStatusDenied || status == AVAuthorizationStatusRestricted) {
      reject(@"PERMISSION_DENIED", @"Kamera izni verilmedi.", nil);
      return;
    }

    void (^presentCamera)(void) = ^{
      dispatch_async(dispatch_get_main_queue(), ^{
        UIViewController *presenter = RCTPresentedViewController();
        if (presenter == nil) {
          reject(@"NO_ACTIVITY", @"Aktif ekran bulunamadı.", nil);
          return;
        }
        self.pendingResolve = resolve;
        self.pendingReject = reject;
        UIImagePickerController *camera = [[UIImagePickerController alloc] init];
        camera.sourceType = UIImagePickerControllerSourceTypeCamera;
        camera.cameraCaptureMode = UIImagePickerControllerCameraCaptureModePhoto;
        camera.delegate = self;
        camera.presentationController.delegate = self;
        [presenter presentViewController:camera animated:YES completion:nil];
      });
    };

    if (status == AVAuthorizationStatusNotDetermined) {
      [AVCaptureDevice requestAccessForMediaType:AVMediaTypeVideo completionHandler:^(BOOL granted) {
        if (granted) {
          presentCamera();
        } else {
          reject(@"PERMISSION_DENIED", @"Kamera izni verilmedi.", nil);
        }
      }];
      return;
    }

    presentCamera();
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

- (void)imagePickerControllerDidCancel:(UIImagePickerController *)picker {
  [picker dismissViewControllerAnimated:YES completion:nil];
  RCTPromiseRejectBlock reject = self.pendingReject;
  self.pendingResolve = nil;
  self.pendingReject = nil;
  if (reject != nil) {
    reject(@"PICK_CANCELLED", @"Fotoğraf çekimi iptal edildi.", nil);
  }
}

- (void)imagePickerController:(UIImagePickerController *)picker didFinishPickingMediaWithInfo:(NSDictionary<UIImagePickerControllerInfoKey, id> *)info {
  [picker dismissViewControllerAnimated:YES completion:nil];
  RCTPromiseResolveBlock resolve = self.pendingResolve;
  RCTPromiseRejectBlock reject = self.pendingReject;
  self.pendingResolve = nil;
  self.pendingReject = nil;

  UIImage *image = info[UIImagePickerControllerOriginalImage];
  if (image == nil) {
    if (reject != nil) reject(@"DECODE_FAILED", @"Çekilen fotoğraf okunamadı.", nil);
    return;
  }
  dispatch_async(dispatch_get_global_queue(QOS_CLASS_USER_INITIATED, 0), ^{
    [self finishWithImage:image resolve:resolve reject:reject];
  });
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
    [self finishWithImage:(UIImage *)object resolve:resolve reject:reject];
  }];
}

RCT_EXPORT_METHOD(saveImageToGallery:(NSString *)uriString
                  resolver:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject) {
  if (uriString.length == 0) {
    reject(@"INVALID_URI", @"Görsel yolu boş.", nil);
    return;
  }
  NSURL *fileUrl = [uriString hasPrefix:@"file://"] ? [NSURL URLWithString:uriString] : [NSURL fileURLWithPath:uriString];
  NSData *imgData = fileUrl ? [NSData dataWithContentsOfURL:fileUrl] : nil;
  UIImage *image = imgData ? [UIImage imageWithData:imgData] : nil;
  if (image == nil) {
    reject(@"READ_FAILED", @"Görsel dosyası okunamadı.", nil);
    return;
  }

  void (^saveBlock)(void) = ^{
    [[PHPhotoLibrary sharedPhotoLibrary] performChanges:^{
      [PHAssetChangeRequest creationRequestForAssetFromImage:image];
    } completionHandler:^(BOOL success, NSError * _Nullable error) {
      if (success) {
        resolve(@(YES));
      } else {
        reject(@"SAVE_FAILED", error.localizedDescription ?: @"Görsel galeriye kaydedilemedi.", error);
      }
    }];
  };

  if (@available(iOS 14, *)) {
    [PHPhotoLibrary requestAuthorizationForAccessLevel:PHAccessLevelAddOnly handler:^(PHAuthorizationStatus status) {
      if (status == PHAuthorizationStatusAuthorized || status == PHAuthorizationStatusLimited) {
        saveBlock();
      } else {
        reject(@"PERMISSION_DENIED", @"Galeriye kaydetme izni verilmedi.", nil);
      }
    }];
  } else {
    [PHPhotoLibrary requestAuthorization:^(PHAuthorizationStatus status) {
      if (status == PHAuthorizationStatusAuthorized) {
        saveBlock();
      } else {
        reject(@"PERMISSION_DENIED", @"Galeriye kaydetme izni verilmedi.", nil);
      }
    }];
  }
}

@end
