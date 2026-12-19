-- The site's eight currencies, written the same way as src/money.ts. USD is the default.
INSERT INTO currencies (code, name, decimals, decimal_separator, group_separator, enabled, is_default) VALUES
  ('USD', 'US Dollar',          2, '.', ',', 1, 1),
  ('EUR', 'Euro',               2, ',', '.', 1, 0),
  ('GBP', 'British Pound',      2, '.', ',', 1, 0),
  ('ILS', 'Israeli New Shekel', 2, '.', ',', 1, 0),
  ('PLN', 'Polish Zloty',       2, ',', ' ', 1, 0),
  ('CZK', 'Czech Koruna',       2, ',', ' ', 1, 0),
  ('HUF', 'Hungarian Forint',   0, ',', ' ', 1, 0),
  ('CHF', 'Swiss Franc',        2, '.', '''', 1, 0);
