// Replaces expo-modules-core/ios/JS/EXOptimizedFunctionUtils.mm, which binds `@OptimizedFunction`
// members through React Native's TurboModule utilities (CallbackWrapper, createPromiseAsJSIValue,
// RuntimeSchedulerBinding). No allowlisted module uses `@OptimizedFunction`; a module that does fails
// loudly at registration instead of misbehaving.
#import <ExpoModulesCore/EXOptimizedFunctionUtils.h>

@implementation EXOptimizedFunctionUtils

+ (void)createSyncFunction:(NSString *)name
                intoObject:(void *)objectPointer
            runtimePointer:(void *)runtimePointer
              typeEncoding:(NSString *)typeEncoding
                 argsCount:(NSInteger)argsCount
                     block:(id)block
{
  [NSException raise:@"NitroExpoUnsupported" format:@"@OptimizedFunction '%@' is not supported by nitro-expo yet", name];
}

+ (void)createAsyncFunction:(NSString *)name
                 intoObject:(void *)objectPointer
             runtimePointer:(void *)runtimePointer
               typeEncoding:(NSString *)typeEncoding
                  argsCount:(NSInteger)argsCount
                      block:(id)block
{
  [NSException raise:@"NitroExpoUnsupported" format:@"@OptimizedFunction '%@' is not supported by nitro-expo yet", name];
}

@end
