#include <cstdio>
#include <cstring>
#include <string>

/** Parses and totals simple order lines. Seeded with bugs for testing the reviewer. */
class OrderParser {
public:
    /** Copies a customer name out of a request line. */
    void readCustomer(const char* line) {
        char name[16];
        // BUG: unbounded copy into a fixed-size buffer.
        strcpy(name, line);
        std::printf("customer: %s\n", name);
    }

    int* makeCounts(int n) {
        int counts[8];
        for (int i = 0; i < n; i++) {
            // BUG: writes past the end of counts when n > 8.
            counts[i] = i;
        }
        // BUG: returns a pointer to a local array.
        return counts;
    }

    void process(int size) {
        int* data = new int[size];
        for (int i = 0; i < size; i++) {
            data[i] = i * 2;
        }
        // BUG: allocated with new[] but released with delete, and leaked on the early return below.
        if (size > 100) {
            return;
        }
        delete data;
    }

    int discount(int total, bool member, bool coupon, int years) {
        int rate = 0;
        if (member) {
            if (coupon) {
                if (years > 5) {
                    rate = 20;
                } else if (years > 2) {
                    rate = 15;
                } else {
                    rate = 10;
                }
            } else {
                rate = years > 5 ? 10 : 5;
            }
        }
        return total - total * rate / 100;
    }
};

class Shape {
public:
    // BUG: virtual functions but a non-virtual destructor.
    virtual double area() const { return 0; }
    ~Shape() {}
};
