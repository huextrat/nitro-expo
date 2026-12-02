#import <React/ReactStub.h>
#import <React/RCTViewComponentView.h>

NSString *const RCTBridgeWillReloadNotification = @"RCTBridgeWillReloadNotification";

NSError *RCTErrorWithMessage(NSString *message)
{
  return [NSError errorWithDomain:@"RCTErrorDomain" code:0 userInfo:@{NSLocalizedDescriptionKey: message}];
}

void RCTFatal(NSError *error)
{
  [NSException raise:@"RCTFatalException" format:@"%@", error.localizedDescription];
}

@implementation RCTUIManager
- (UIView *)viewForReactTag:(NSNumber *)reactTag
{
  return nil;
}
@end
@implementation RCTBridge
- (RCTUIManager *)uiManager
{
  return nil;
}
- (id)moduleForName:(NSString *)moduleName lazilyLoadIfNecessary:(BOOL)lazilyLoad
{
  return nil;
}
@end
@implementation RCTRootView
@end
@implementation RCTViewComponentView
- (void)mountChildComponentView:(UIView *)childComponentView index:(NSInteger)index
{
  [self insertSubview:childComponentView atIndex:index];
}
- (void)unmountChildComponentView:(UIView *)childComponentView index:(NSInteger)index
{
  [childComponentView removeFromSuperview];
}
@end
@implementation RCTHost
@end
@implementation RCTStatusBarAppearance
+ (UIStatusBarStyle)style
{
  return UIStatusBarStyleDefault;
}
+ (BOOL)hidden
{
  return NO;
}
+ (UIStatusBarAnimation)updateAnimation
{
  return UIStatusBarAnimationFade;
}
@end
@implementation RCTBundleManager
@end
@implementation RCTImageLoader
- (id)loadImageWithURLRequest:(NSURLRequest *)imageURLRequest callback:(RCTImageLoaderCompletionBlock)callback
{
  callback([NSError errorWithDomain:@"nitro-expo" code:1 userInfo:@{NSLocalizedDescriptionKey: @"React Native's image loader is not available in NitroUI"}], nil);
  return nil;
}
@end
@implementation RCTComponentViewFactory
@end

void RCTTriggerReloadCommandListeners(NSString *reason)
{
  NSLog(@"[nitro-expo] reload requested (%@): not supported outside React Native", reason);
}

// Same behavior as React Native's RCTNormalizeInputEventName (React/Base/RCTEventDispatcher.m):
// "onFoo" -> "topFoo", "foo" -> "topFoo".
NSString *RCTNormalizeInputEventName(NSString *eventName)
{
  if (eventName == nil) {
    return nil;
  }
  if ([eventName hasPrefix:@"on"]) {
    return [eventName stringByReplacingCharactersInRange:(NSRange){0, 2} withString:@"top"];
  }
  if (![eventName hasPrefix:@"top"]) {
    return [[@"top" stringByAppendingString:[eventName substringToIndex:1].uppercaseString]
        stringByAppendingString:[eventName substringFromIndex:1]];
  }
  return eventName;
}

void NitroExpoRCTLog(NSString *level, id first, ...)
{
  NSString *message;
  if ([first isKindOfClass:[NSString class]]) {
    va_list args;
    va_start(args, first);
    message = [[NSString alloc] initWithFormat:first arguments:args];
    va_end(args);
  } else {
    message = [first description];
  }
  NSLog(@"[expo][%@] %@", level, message);
}

@implementation UIView (React)
- (UIViewController *)reactViewController
{
  UIResponder *responder = [self nextResponder];
  while (responder != nil) {
    if ([responder isKindOfClass:[UIViewController class]]) {
      return (UIViewController *)responder;
    }
    responder = [responder nextResponder];
  }
  return nil;
}
@end
