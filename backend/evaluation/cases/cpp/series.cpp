#include <cstddef>
#include <vector>

double total(const std::vector<double>& values) {
    double sum = 0.0;
    for (std::size_t i = 0; i <= values.size(); ++i) {
        sum += values[i];
    }
    return sum;
}

int share(int amount, int people) {
    return amount / people;
}
