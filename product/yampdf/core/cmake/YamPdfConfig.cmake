if(NOT CMAKE_SYSTEM_NAME STREQUAL "Linux"
    OR NOT CMAKE_SYSTEM_PROCESSOR MATCHES "^(x86_64|amd64|AMD64)$"
    OR NOT CMAKE_SIZEOF_VOID_P EQUAL 8)
  set(YamPdf_FOUND FALSE)
  set(YamPdf_NOT_FOUND_MESSAGE "This YamPdf archive targets Linux x86-64 glibc.")
  return()
endif()

if(TARGET YamPdf::YamPdf)
  return()
endif()

if(CMAKE_C_COMPILER_LOADED)
  include(CheckSymbolExists)
  check_symbol_exists(__GLIBC__ features.h YamPdf_HAS_GLIBC)
else()
  include(CheckCXXSymbolExists)
  check_cxx_symbol_exists(__GLIBC__ features.h YamPdf_HAS_GLIBC)
endif()
if(NOT YamPdf_HAS_GLIBC)
  set(YamPdf_FOUND FALSE)
  set(YamPdf_NOT_FOUND_MESSAGE "The selected compiler does not target glibc.")
  return()
endif()

get_filename_component(_YamPdf_prefix "${CMAKE_CURRENT_LIST_DIR}/../../.." ABSOLUTE)
if(NOT EXISTS "${_YamPdf_prefix}/libyampdf.so"
    OR NOT EXISTS "${_YamPdf_prefix}/include/yampdf.h")
  set(YamPdf_FOUND FALSE)
  set(YamPdf_NOT_FOUND_MESSAGE "The YamPdf shared library or C header is missing from the archive.")
  unset(_YamPdf_prefix)
  return()
endif()

add_library(YamPdf::YamPdf SHARED IMPORTED)
set_target_properties(YamPdf::YamPdf PROPERTIES
  IMPORTED_LOCATION "${_YamPdf_prefix}/libyampdf.so"
  IMPORTED_NO_SONAME TRUE
  INTERFACE_INCLUDE_DIRECTORIES "${_YamPdf_prefix}/include")
unset(_YamPdf_prefix)
