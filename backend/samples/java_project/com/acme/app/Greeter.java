package com.acme.app;

import com.acme.util.Strings;

public class Greeter {
    public String greet(String name) {
        // BUG: Strings.clean returns null for blank input, so this can throw.
        return "Hello, " + Strings.clean(name).toUpperCase();
    }
}
