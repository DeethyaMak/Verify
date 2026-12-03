#include <cstdio>

void log_message(const char* message) {
    std::printf(message);
}

int count_positive(const int* values, int size) {
    int count;
    for (int i = 0; i < size; ++i) {
        if (values[i] > 0) {
            ++count;
        }
    }
    return count;
}
