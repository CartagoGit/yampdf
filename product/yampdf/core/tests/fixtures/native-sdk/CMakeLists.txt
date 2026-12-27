cmake_minimum_required(VERSION 3.19)
project(YamPdfNativeConsumer LANGUAGES ${YAMPDF_CONSUMER_LANGUAGE})

if(YAMPDF_EXPECTED_CORE_VERSION MATCHES "^[0-9]+\\.[0-9]+\\.[0-9]+$")
  find_package(YamPdf ${YAMPDF_EXPECTED_CORE_VERSION} EXACT CONFIG REQUIRED)
else()
  find_package(YamPdf CONFIG REQUIRED)
endif()

if(YAMPDF_CONSUMER_LANGUAGE STREQUAL "CXX")
  configure_file(render.c render.cpp COPYONLY)
  add_executable(render "${CMAKE_CURRENT_BINARY_DIR}/render.cpp")
  set_target_properties(render PROPERTIES CXX_STANDARD 11 CXX_STANDARD_REQUIRED YES CXX_EXTENSIONS NO)
else()
  add_executable(render render.c)
  set_target_properties(render PROPERTIES C_STANDARD 99 C_STANDARD_REQUIRED YES C_EXTENSIONS NO)
endif()

target_link_libraries(render PRIVATE YamPdf::YamPdf)
target_compile_options(render PRIVATE -Wall -Wextra -Werror)
set_target_properties(render PROPERTIES
  BUILD_WITH_INSTALL_RPATH YES
  INSTALL_RPATH "$ORIGIN/../sdk")
