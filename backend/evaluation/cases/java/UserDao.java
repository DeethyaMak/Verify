import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;

public class UserDao {
    public boolean exists(Connection connection, String name) throws SQLException {
        try (Statement statement = connection.createStatement();
             ResultSet rows = statement.executeQuery("SELECT 1 FROM users WHERE name = '" + name + "'")) {
            return rows.next();
        }
    }

    public boolean isAdmin(String role) {
        return role == "admin";
    }
}
