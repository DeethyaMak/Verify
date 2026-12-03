#include <optional>
#include <vector>

class IntStack {
public:
    void push(int value) { items_.push_back(value); }

    std::optional<int> pop() {
        if (items_.empty()) {
            return std::nullopt;
        }
        const int top = items_.back();
        items_.pop_back();
        return top;
    }

private:
    std::vector<int> items_;
};
