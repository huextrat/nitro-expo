// SwiftUIHostingView.swift calls React Native's `UIView.reactViewController` category.
#import <UIKit/UIKit.h>
@interface UIView (React)
/// Same contract as React Native's: the nearest view controller in the responder chain.
- (nullable UIViewController *)reactViewController;
@end
