/* Proposed OWN component build contract; never an original LO config_host.h. */
#pragma once
#include <yvals_core.h>
#if !defined(_WIN64) || !defined(_M_X64)
#error Expected Windows x64
#endif
#if _MSC_VER != 1944 || _MSC_FULL_VER != 194435229
#error Unqualified compiler version
#endif
#if !defined(_DLL) || !defined(_MT) || defined(_DEBUG)
#error Expected release multithreaded DLL CRT
#endif
#if _ITERATOR_DEBUG_LEVEL != 0 || !defined(NDEBUG)
#error Expected release STL policy
#endif
#if !defined(_CPPUNWIND) || !defined(_CPPRTTI) || _MSVC_LANG != 201703L
#error Expected reviewed exception RTTI and C++17 policy
#endif
#if !defined(BUILD_WPS) || !defined(DLL_EXPORT) || defined(LIBREVENGE_BUILD)
#error Expected wps exports and imports from unchanged revenge DLL
#endif
#if defined(HAVE_CONFIG_H) || defined(HAVE_LO_CONFIG_H)
#error No invented upstream configure header or PCH configuration is allowed
#endif
