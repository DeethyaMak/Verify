#include "util/strings.h"

#include <cstring>

namespace util {

std::string trim(const std::string& text) {
    size_t start = text.find_first_not_of(' ');
    if (start == std::string::npos) {
        return "";
    }
    size_t end = text.find_last_not_of(' ');
    return text.substr(start, end - start + 1);
}

const char* firstWord(const std::string& text) {
    // BUG: returns a pointer into a temporary that is destroyed when the function returns.
    std::string trimmed = trim(text);
    return trimmed.substr(0, trimmed.find(' ')).c_str();
}

}  // namespace util
