package com.acme.billing;

import java.io.BufferedReader;
import java.io.FileReader;
import java.io.IOException;
import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;

/** Looks up and totals invoices. Seeded with bugs for testing the reviewer. */
public class InvoiceService {
    private final Connection connection;

    public InvoiceService(Connection connection) {
        this.connection = connection;
    }

    /** Finds invoices for a customer. */
    public ResultSet findByCustomer(String customer) throws SQLException {
        Statement statement = connection.createStatement();
        // BUG: SQL built by concatenating user input.
        return statement.executeQuery("SELECT * FROM invoices WHERE customer = '" + customer + "'");
    }

    public boolean isPaid(String status) {
        // BUG: strings compared with ==.
        return status == "PAID";
    }

    public String firstLine(String path) throws IOException {
        // BUG: the reader is never closed.
        BufferedReader reader = new BufferedReader(new FileReader(path));
        return reader.readLine();
    }

    public int discount(int total, boolean member, boolean coupon, int years) {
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
        try {
            return total - total * rate / 100;
        } catch (Exception e) {
            // BUG: error swallowed.
        }
        return total;
    }
}
