#pragma once

#include <string>

namespace util {

/** Returns the text without surrounding spaces, or an empty string when there is no text. */
std::string trim(const std::string& text);

/** Returns the first word of the text. Returns a pointer into `text`, so it must outlive the result. */
const char* firstWord(const std::string& text);

}  // namespace util
