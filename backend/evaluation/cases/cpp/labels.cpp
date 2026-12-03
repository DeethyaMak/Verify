#include <string>

struct Node {
    int value;
};

int take(Node* node) {
    delete node;
    return node->value;
}

const std::string& label(int id) {
    std::string text = "item-" + std::to_string(id);
    return text;
}
