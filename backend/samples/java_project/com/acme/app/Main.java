package com.acme.app;

import com.acme.util.*;

public class Main {
    public static void main(String[] args) {
        Greeter greeter = new Greeter();
        System.out.println(greeter.greet(Strings.clean(args.length > 0 ? args[0] : "")));
    }
}
