// Symbols that AppContext.swift / CoreModule.swift / SurfacePresenterObserver.swift name. NitroUI has no
// RCTHost, bundle manager or Fabric surface presenter, so these are never instantiated.
#import <UIKit/UIKit.h>
NS_ASSUME_NONNULL_BEGIN
@interface RCTHost : NSObject
@end
@interface RCTBundleManager : NSObject
@end
@interface RCTComponentViewFactory : NSObject
@end
/// ReactDelegates/ExpoReactDelegateHandler.swift names it in a signature only.
@interface RCTRootView : UIView
@end
@protocol RCTSurfacePresenterObserver <NSObject>
@optional
- (void)willMountComponentsWithRootTag:(NSInteger)rootTag;
- (void)didMountComponentsWithRootTag:(NSInteger)rootTag;
@end
@protocol RCTSurfacePresenterStub <NSObject>
- (void)addObserver:(id<RCTSurfacePresenterObserver>)observer;
- (void)removeObserver:(id<RCTSurfacePresenterObserver>)observer;
@end
/// expo-modules-core calls it for `reloadAppAsync`. NitroUI reload is driven by its dev server instead.
FOUNDATION_EXPORT void RCTTriggerReloadCommandListeners(NSString *reason);
/// RN normalizes `topFoo`/`onFoo` event names. Same rule, inlined.
FOUNDATION_EXPORT NSString *_Nullable RCTNormalizeInputEventName(NSString *_Nullable eventName);
/// ReactDelegates/ExpoRootViewController.swift reads the status bar state that RN's StatusBar module
/// sets. NitroUI apps manage the status bar themselves: system defaults.
@interface RCTStatusBarAppearance : NSObject
@property (class, nonatomic, readonly) UIStatusBarStyle style;
@property (class, nonatomic, readonly) BOOL hidden;
@property (class, nonatomic, readonly) UIStatusBarAnimation updateAnimation;
@end
NS_ASSUME_NONNULL_END
