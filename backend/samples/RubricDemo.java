import java.io.BufferedReader;
import java.io.FileReader;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.Statement;

/**
 * A small student-records helper that deliberately breaks several rules in course_rubric.docx.
 */
public class RubricDemo {

    public String DB_PASSWORD = "hunter2-prod";
    int MAX_rows = 100;

    public Connection connect() throws Exception {
        return DriverManager.getConnection("jdbc:mysql://localhost/school", "admin", DB_PASSWORD);
    }

    public ResultSet findStudent(Connection c, String n) throws Exception {
        Statement s = c.createStatement();
        return s.executeQuery("SELECT * FROM students WHERE name = '" + n + "'");
    }

    public String readFirstLine(String path) {
        try {
            BufferedReader r = new BufferedReader(new FileReader(path));
            return r.readLine();
        } catch (Exception e) {
        }
        return null;
    }

    public boolean isAdmin(String role) {
        if (role == "admin") {
            return true;
        }
        return false;
    }

    @Override
    public boolean equals(Object other) {
        return other instanceof RubricDemo;
    }
}
