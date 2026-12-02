// Replaces expo-modules-core/ios/Fabric/EXHostWrapper.mm, which wraps React Native's RCTHost.
// The interface (EXHostWrapper.h) is upstream and unchanged. NitroUI has no RCTHost: AppContext never
// receives a wrapper (`hostWrapper` stays nil), so these methods are only here to satisfy the linker.
#import <ExpoModulesCore/EXHostWrapper.h>
#import <React/RCTHostStub.h>

@implementation EXHostWrapper

- (nullable UIView *)findViewWithTag:(NSInteger)tag
{
  return nil;
}

- (nullable id)findModuleWithName:(nonnull NSString *)name lazilyLoadIfNecessary:(BOOL)lazilyLoadIfNecessary
{
  return nil;
}

- (nullable NSURL *)bundleURL
{
  return nil;
}

- (nullable id<RCTSurfacePresenterStub>)surfacePresenter
{
  return nil;
}

@end
