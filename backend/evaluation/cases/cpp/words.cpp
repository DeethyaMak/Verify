#include <sstream>
#include <string>
#include <unordered_map>

std::unordered_map<std::string, int> word_counts(const std::string& text) {
    std::unordered_map<std::string, int> counts;
    std::istringstream stream(text);
    std::string word;
    while (stream >> word) {
        ++counts[word];
    }
    return counts;
}
