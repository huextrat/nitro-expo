// Subset of the public JS API of `expo` / `expo-modules-core` (SDK 58) used by supported modules.
// Upstream reference: expo-modules-core/src/requireNativeModule.ts, errors/CodedError.ts,
// errors/UnavailabilityError.ts, PermissionsInterface.ts. Keep names and semantics identical.
import { Platform as NitroPlatform } from 'nitro-ui-core'

type ExpoGlobal = {
  modules?: Record<string, unknown>
  EventEmitter?: new (...args: unknown[]) => unknown
  NativeModule?: new (...args: unknown[]) => unknown
  SharedObject?: new (...args: unknown[]) => unknown
  SharedRef?: new (...args: unknown[]) => unknown
}

function expoGlobal(): ExpoGlobal | undefined {
  return (globalThis as { expo?: ExpoGlobal }).expo
}

export function requireOptionalNativeModule<ModuleType = any>(moduleName: string): ModuleType | null {
  return (expoGlobal()?.modules?.[moduleName] as ModuleType | undefined) ?? null
}

export function requireNativeModule<ModuleType = any>(moduleName: string): ModuleType {
  const nativeModule = requireOptionalNativeModule<ModuleType>(moduleName)
  if (!nativeModule) {
    throw new Error(
      `Cannot find native module '${moduleName}'. nitro-expo did not build it for ${NitroPlatform.OS}: check the output of ` +
        '`nitro-expo link` and the compatibility table (https://github.com/huextrat/nitro-expo#compatibility). ' +
        'Import modules that only support some platforms conditionally.'
    )
  }
  return nativeModule
}

export class CodedError extends Error {
  code: string
  info?: any
  constructor(code: string, message: string) {
    super(message)
    this.code = code
  }
}

export class UnavailabilityError extends CodedError {
  constructor(moduleName: string, propertyName: string) {
    super(
      'ERR_UNAVAILABLE',
      `The method or property ${moduleName}.${propertyName} is not available on ${NitroPlatform.OS}, are you sure you've linked all the native dependencies properly?`
    )
  }
}

export const Platform = {
  get OS(): 'ios' | 'android' {
    return NitroPlatform.OS as 'ios' | 'android'
  },
  select<T>(specifics: { ios?: T; android?: T; native?: T; default?: T }): T | undefined {
    const os = NitroPlatform.OS as 'ios' | 'android'
    return specifics[os] ?? specifics.native ?? specifics.default
  },
}

export enum PermissionStatus {
  GRANTED = 'granted',
  UNDETERMINED = 'undetermined',
  DENIED = 'denied',
}

// Same shapes as expo-modules-core's PermissionsInterface.ts.
export type PermissionExpiration = 'never' | number

export type PermissionResponse = {
  status: PermissionStatus
  expires: PermissionExpiration
  granted: boolean
  canAskAgain: boolean
}

// Used by: expo-brightness, expo-cellular, expo-screen-capture (`usePermissions` hooks).
export { createPermissionHook, type PermissionHookOptions } from './PermissionsHook'

// Classes defined natively by expo-modules-core's CoreModule on `globalThis.expo`.
export const EventEmitter = expoGlobal()?.EventEmitter as any
export const NativeModule = expoGlobal()?.NativeModule as any
export const SharedObject = expoGlobal()?.SharedObject as any
export const SharedRef = expoGlobal()?.SharedRef as any

// Native views are out of scope for nitro-expo: module packages that declare one still load, and
// rendering the component warns instead of crashing.
export function requireNativeView<P = any>(viewName: string): (props: P) => null {
  return function UnsupportedExpoView() {
    console.warn(`[nitro-expo] Expo native view '${viewName}' is not supported on NitroUI.`)
    return null
  }
}

export type EventSubscription = { remove(): void }
