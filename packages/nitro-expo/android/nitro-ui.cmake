# nitro-expo: builds Expo Modules v2's native runtime (libexpo-modules-v2.so) inside NitroUI's CMake
# project. NitroUI includes this file from its generated modules.cmake, right after the NitroExpo
# static library is declared.
#
# Expo ships the C++ as sources (io.github.expo:expo-modules-v2-react:<v>:cpp@zip); nitro-ui.gradle
# unpacks them to NITRO_EXPO_V2_CPP_DIR. This mirrors the zip's own top-level CMakeLists.txt with one
# difference: that file does `find_package(ReactAndroid)` + `add_library(jsi ALIAS ReactAndroid::jsi)`,
# while here `jsi` already exists — it is the shared libjsi.so of NitroUI's Hermes
# (HERMES_BUILD_SHARED_JSI), which is exactly the runtime Expo must link against.
# Keep the rest in sync with the zip's CMakeLists.txt when bumping the v2 version.

if(NOT NITRO_EXPO_V2_CPP_DIR)
  message(FATAL_ERROR "nitro-expo: NITRO_EXPO_V2_CPP_DIR is not set (see android/nitro-ui.gradle)")
endif()

find_package(kolibri-android REQUIRED CONFIG)

set(EXPO_MODULES_V2_WARNINGS -Wall -Wextra -Wpedantic)
add_subdirectory("${NITRO_EXPO_V2_CPP_DIR}/expo-jsi" expo-jsi-build)

file(GLOB_RECURSE NITRO_EXPO_V2_SOURCES CONFIGURE_DEPENDS "${NITRO_EXPO_V2_CPP_DIR}/expo-modules-v2/*.cpp")
# The zip's own CMakeLists drops this one too: the Android library's JNI_OnLoad lives in
# expo-modules-v2-react/OnLoad.cpp and also registers ReactRuntime's natives.
list(REMOVE_ITEM NITRO_EXPO_V2_SOURCES "${NITRO_EXPO_V2_CPP_DIR}/expo-modules-v2/OnLoad.cpp")
file(GLOB_RECURSE NITRO_EXPO_V2_REACT_SOURCES CONFIGURE_DEPENDS "${NITRO_EXPO_V2_CPP_DIR}/expo-modules-v2-react/*.cpp")

add_library(expo-modules-v2 SHARED ${NITRO_EXPO_V2_SOURCES} ${NITRO_EXPO_V2_REACT_SOURCES})
set_target_properties(expo-modules-v2 PROPERTIES
  CXX_STANDARD 20
  CXX_STANDARD_REQUIRED ON
  CXX_VISIBILITY_PRESET hidden
  VISIBILITY_INLINES_HIDDEN ON
)
target_include_directories(expo-modules-v2 PRIVATE "${NITRO_EXPO_V2_CPP_DIR}")
target_compile_options(expo-modules-v2 PRIVATE ${EXPO_MODULES_V2_WARNINGS})

set(NITRO_EXPO_V2_VERSION_SCRIPT "${CMAKE_CURRENT_BINARY_DIR}/expo-modules-v2.map")
file(WRITE "${NITRO_EXPO_V2_VERSION_SCRIPT}" "{\n  global: *;\n  local: _ZTA*;\n};\n")
target_link_options(expo-modules-v2 PRIVATE
  -Wl,--exclude-libs,ALL
  "-Wl,--version-script=${NITRO_EXPO_V2_VERSION_SCRIPT}"
  -Wl,--pack-dyn-relocs=android
)
target_link_libraries(expo-modules-v2 PRIVATE kolibri-android::kolibri expo-jsi log)

# Not a code dependency: NitroExpo only talks to it through Kotlin. Linking makes CMake build it as
# part of NitroUIRuntime (the only target Gradle asks for) and Gradle package it in the APK.
target_link_libraries(NitroExpo expo-modules-v2)
