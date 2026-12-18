-- Totali di controllo sulla stessa finestra: servono a verificare che il file esportato
-- coincida con il database (riconciliazione della fase 1).
SELECT MIN(t.business_date)          AS data_min,
       MAX(t.business_date)          AS data_max,
       COUNT(DISTINCT t.store_id)    AS negozi,
       COUNT(*)                      AS scontrini,
       SUM(t.units)                  AS pezzi,
       ROUND(SUM(t.total_amount), 2) AS vendite
FROM sales_transaction t
WHERE t.status = 'COMPLETED'
  AND t.business_date > CURDATE() - INTERVAL @giorni DAY
  AND t.business_date <= CURDATE();
