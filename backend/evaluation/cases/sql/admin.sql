CREATE PROCEDURE find_report @title NVARCHAR(100) AS
BEGIN
    EXEC('SELECT id, body FROM reports WHERE title = ''' + @title + '''');
END;
GO

GRANT ALL PRIVILEGES ON reports TO PUBLIC;
