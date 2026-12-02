// Used by expo-image-picker and expo-tracking-transparency, which call RCTFatal(RCTErrorWithMessage(...)) when
// the app's Info.plist lacks the usage description a permission needs. As in React Native (RCTUtils.h,
// RCTAssert.h), the error carries the message and RCTFatal raises it, so the app stops with that message.
#import <Foundation/Foundation.h>
FOUNDATION_EXPORT NSError *RCTErrorWithMessage(NSString *message);
FOUNDATION_EXPORT void RCTFatal(NSError *error);
