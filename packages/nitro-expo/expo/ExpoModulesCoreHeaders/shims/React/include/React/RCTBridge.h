// RCTBridge is only stored as a weak, always-nil reference by AppContext (AppContext.swift:56).
#import <UIKit/UIKit.h>
NS_ASSUME_NONNULL_BEGIN
@interface RCTUIManager : NSObject
- (nullable UIView *)viewForReactTag:(NSNumber *)reactTag;
@end
@interface RCTBridge : NSObject
@property (nonatomic, readonly, nullable) RCTUIManager *uiManager;
- (nullable id)moduleForName:(NSString *)moduleName lazilyLoadIfNecessary:(BOOL)lazilyLoad;
@end
FOUNDATION_EXPORT NSString *const RCTBridgeWillReloadNotification;
NS_ASSUME_NONNULL_END
