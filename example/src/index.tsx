// Must come first: installs Expo's AppContext and `globalThis.expo` before any expo-* package loads.
import 'nitro-expo/install'
import { registerApp } from 'nitro-ui-renderer'
import { App } from './App'

registerApp(App)
