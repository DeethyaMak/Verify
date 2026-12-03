SELECT id, email
FROM contacts
WHERE phone = NULL;

UPDATE contacts SET active = 0;
