import java.util.HashMap;
import java.util.Map;

public class Visits {
    private final Map<String, Integer> counts = new HashMap<>();

    public void recordFromAnyThread(String page) {
        counts.put(page, counts.getOrDefault(page, 0) + 1);
    }

    public static final class Page {
        private final String path;

        public Page(String path) {
            this.path = path;
        }

        @Override
        public boolean equals(Object other) {
            return other instanceof Page && ((Page) other).path.equals(path);
        }
    }
}
