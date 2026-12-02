// Replaces expo-modules-core/ios/Core/Views/SwiftUI/SwiftUIVirtualViewObjC.mm (Fabric host of SwiftUI
// views). Views are out of scope for nitro-expo; see ExpoFabricViewObjC+Nitro.m.
#import <ExpoModulesCore/SwiftUIVirtualViewObjC.h>

@implementation SwiftUIVirtualViewObjC
- (void)dispatchEvent:(NSString *)eventName payload:(id)payload {}
- (void)updateProps:(NSDictionary<NSString *, id> *)props {}
- (void)viewDidUpdateProps {}
- (void)setShadowNodeSize:(float)width height:(float)height {}
- (void)setStyleSize:(NSNumber *)width height:(NSNumber *)height {}
- (void)setContentOrigin:(CGPoint)contentOrigin {}
- (void)clearContentOrigin {}
- (BOOL)supportsPropWithName:(NSString *)name
{
  return NO;
}
- (void)mountChildComponentView:(UIView *)childComponentView index:(NSInteger)index {}
- (void)unmountChildComponentView:(UIView *)childComponentView index:(NSInteger)index {}
- (void)removeFromSuperview {}
@end
