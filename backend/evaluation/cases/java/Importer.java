import java.io.FileInputStream;
import java.io.IOException;

public class Importer {
    public int firstByte(String path) throws IOException {
        FileInputStream input = new FileInputStream(path);
        return input.read();
    }

    public void pause(long millis) {
        try {
            Thread.sleep(millis);
        } catch (InterruptedException e) {
        }
    }
}
