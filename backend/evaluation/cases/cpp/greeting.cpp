#include <cstring>
#include <iostream>

void greet(const char* name) {
    char buffer[16];
    std::strcpy(buffer, name);
    std::cout << "Hello " << buffer << std::endl;
}

int sum_of_squares(int n) {
    int* values = new int[n];
    int total = 0;
    for (int i = 0; i < n; ++i) {
        values[i] = i * i;
        total += values[i];
    }
    return total;
}
