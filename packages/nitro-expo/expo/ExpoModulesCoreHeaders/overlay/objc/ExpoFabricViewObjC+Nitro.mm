// Replaces expo-modules-core/ios/Fabric/ExpoFabricViewObjC.mm (a React Native Fabric component view).
// Expo views are out of scope for nitro-expo: this keeps ExpoView/ExpoFabricView compiling as plain
// UIViews so the rest of expo-modules-core links. Registering a view module is a no-op, so a module
// that declares a View still loads, but its view can't be rendered by NitroUI.
#import <ExpoModulesCore/ExpoFabricViewObjC.h>

@implementation ExpoFabricViewObjC

- (void)mountChildComponentView:(UIView *)childComponentView index:(NSInteger)index
{
  [self insertSubview:childComponentView atIndex:index];
}

- (void)unmountChildComponentView:(UIView *)childComponentView index:(NSInteger)index
{
  [childComponentView removeFromSuperview];
}

- (void)dispatchEvent:(NSString *)eventName payload:(id)payload {}
- (void)updateProps:(NSDictionary<NSString *, id> *)props {}
- (void)viewDidUpdateProps {}
- (void)setShadowNodeSize:(float)width height:(float)height {}
- (void)setStyleSize:(NSNumber *)width height:(NSNumber *)height {}
- (BOOL)supportsPropWithName:(NSString *)name
{
  return NO;
}
- (void)prepareForRecycle {}

+ (void)registerComponent:(id)viewModule appContext:(id<EXAppContextProtocol>)appContext
{
  NSLog(@"[nitro-expo] Expo native views are not supported on NitroUI; ignoring %@", viewModule);
}

@end
