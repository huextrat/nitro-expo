#import <UIKit/UIKit.h>
NS_ASSUME_NONNULL_BEGIN
typedef void (^RCTImageLoaderCompletionBlock)(NSError *_Nullable error, UIImage *_Nullable image);
@interface RCTImageLoader : NSObject
- (nullable id)loadImageWithURLRequest:(NSURLRequest *)imageURLRequest callback:(RCTImageLoaderCompletionBlock)callback;
@end
NS_ASSUME_NONNULL_END
