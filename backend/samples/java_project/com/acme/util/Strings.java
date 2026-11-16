package com.acme.util;

public final class Strings {
    private Strings() {}

    /** Returns the text without surrounding whitespace, or null when there is no text. */
    public static String clean(String text) {
        if (text == null) {
            return null;
        }
        String trimmed = text.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
