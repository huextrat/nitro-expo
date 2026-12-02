// C++ branch of expo-modules-core/ios/Fabric/ExpoFabricViewObjC.h (Fabric's base component view).
// A plain UIView with the two RCTComponentViewProtocol methods Expo's Swift views override.
// Expo views are not rendered by NitroUI.
#import <UIKit/UIKit.h>
NS_ASSUME_NONNULL_BEGIN
@interface RCTViewComponentView : UIView
- (void)mountChildComponentView:(UIView *)childComponentView index:(NSInteger)index;
- (void)unmountChildComponentView:(UIView *)childComponentView index:(NSInteger)index;
@end
NS_ASSUME_NONNULL_END
