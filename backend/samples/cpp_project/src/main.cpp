#include <iostream>

#include "util/strings.h"

int main(int argc, char** argv) {
    std::string input = argc > 1 ? argv[1] : "";
    const char* word = util::firstWord(input);
    std::cout << "first word: " << word << std::endl;
    return 0;
}
