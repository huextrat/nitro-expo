// Used by Legacy/EXUtilities.m, EXModuleRegistry.m, EXModuleRegistryProvider.m, EXPermissionsService.m.
// Like React Native's macros, the first argument is usually a format string but can be any object.
#import <Foundation/Foundation.h>
FOUNDATION_EXPORT void NitroExpoRCTLog(NSString *level, id first, ...);
#define RCTLogInfo(...) NitroExpoRCTLog(@"info", __VA_ARGS__)
#define RCTLogWarn(...) NitroExpoRCTLog(@"warn", __VA_ARGS__)
#define RCTLogError(...) NitroExpoRCTLog(@"error", __VA_ARGS__)
